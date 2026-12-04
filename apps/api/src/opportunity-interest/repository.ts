import { randomUUID } from 'node:crypto';

import type { Collection, Db } from 'mongodb';

export type InterestStatus = 'pending' | 'accepted' | 'declined';
export interface NewInterest {
  needId: string;
  ownerId: string;
  professionalId: string;
  note: string;
  proposedFeePaise?: number;
}
export interface InterestRecord extends NewInterest {
  id: string;
  status: InterestStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface InterestRepository {
  create(input: NewInterest): Promise<{ interest: InterestRecord; created: boolean }>;
  findById(id: string): Promise<InterestRecord | null>;
  findForNeed(needId: string, professionalId: string): Promise<InterestRecord | null>;
  listForUser(userId: string, role: 'owner' | 'professional'): Promise<InterestRecord[]>;
  respond(id: string, ownerId: string, status: Exclude<InterestStatus, 'pending'>): Promise<InterestRecord | null>;
  deleteForUser(userId: string): Promise<void>;
}

function pending(input: NewInterest): InterestRecord {
  const now = new Date();
  return { ...input, id: randomUUID(), status: 'pending', createdAt: now, updatedAt: now };
}

export class MongoInterestRepository implements InterestRepository {
  private readonly items: Collection<InterestRecord>;
  constructor(db: Db) { this.items = db.collection('opportunityInterests'); }

  async ensureIndexes() {
    await this.items.createIndex({ id: 1 }, { unique: true });
    await this.items.createIndex({ needId: 1, professionalId: 1 }, { unique: true });
    await this.items.createIndex({ ownerId: 1, createdAt: -1 });
    await this.items.createIndex({ professionalId: 1, createdAt: -1 });
  }

  async create(input: NewInterest) {
    const interest = pending(input);
    try {
      await this.items.insertOne({ ...interest });
      return { interest, created: true };
    } catch (error) {
      if ((error as { code?: number }).code !== 11000) throw error;
      const existing = await this.findForNeed(input.needId, input.professionalId);
      if (!existing) throw error;
      return { interest: existing, created: false };
    }
  }

  findById(id: string) { return this.items.findOne({ id }, { projection: { _id: 0 } }); }
  findForNeed(needId: string, professionalId: string) {
    return this.items.findOne({ needId, professionalId }, { projection: { _id: 0 } });
  }
  listForUser(userId: string, role: 'owner' | 'professional') {
    return this.items.find(role === 'owner' ? { ownerId: userId } : { professionalId: userId }, { projection: { _id: 0 } }).sort({ createdAt: -1 }).toArray();
  }
  respond(id: string, ownerId: string, status: 'accepted' | 'declined') {
    return this.items.findOneAndUpdate({ id, ownerId, status: 'pending' }, { $set: { status, updatedAt: new Date() } }, { returnDocument: 'after', projection: { _id: 0 } });
  }
  async deleteForUser(userId: string) {
    await this.items.deleteMany({ $or: [{ ownerId: userId }, { professionalId: userId }] });
  }
}

export class InMemoryInterestRepository implements InterestRepository {
  private items: InterestRecord[] = [];
  async create(input: NewInterest) {
    const existing = this.items.find((item) => item.needId === input.needId && item.professionalId === input.professionalId);
    if (existing) return { interest: { ...existing }, created: false };
    const interest = pending(input);
    this.items.unshift(interest);
    return { interest: { ...interest }, created: true };
  }
  async findById(id: string) { return this.items.find((item) => item.id === id) ?? null; }
  async findForNeed(needId: string, professionalId: string) {
    return this.items.find((item) => item.needId === needId && item.professionalId === professionalId) ?? null;
  }
  async listForUser(userId: string, role: 'owner' | 'professional') {
    return this.items.filter((item) => (role === 'owner' ? item.ownerId : item.professionalId) === userId);
  }
  async respond(id: string, ownerId: string, status: 'accepted' | 'declined') {
    const item = this.items.find((row) => row.id === id && row.ownerId === ownerId && row.status === 'pending');
    if (!item) return null;
    Object.assign(item, { status, updatedAt: new Date() });
    return { ...item };
  }
  async deleteForUser(userId: string) {
    this.items = this.items.filter((item) => item.ownerId !== userId && item.professionalId !== userId);
  }
}
