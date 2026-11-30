import { randomUUID } from 'node:crypto';
import type { Collection, Db } from 'mongodb';

export type PaymentStatus = 'creating' | 'pending' | 'paid';

export interface PaymentRecord {
  id: string;
  requestId: string;
  ownerId: string;
  professionalId: string;
  amountPaise: number;
  currency: 'INR';
  status: PaymentStatus;
  orderId: string | null;
  paymentId: string | null;
  createdAt: Date;
  updatedAt: Date;
  paidAt: Date | null;
}

export interface PaymentRepository {
  ensureIndexes?(): Promise<void>;
  createIfMissing(input: Omit<PaymentRecord, 'id' | 'status' | 'orderId' | 'paymentId' | 'createdAt' | 'updatedAt' | 'paidAt'>): Promise<{ created: boolean; payment: PaymentRecord }>;
  findByRequestId(requestId: string): Promise<PaymentRecord | null>;
  setOrder(requestId: string, orderId: string, now?: Date): Promise<PaymentRecord | null>;
  removeCreating(requestId: string): Promise<void>;
  markPaid(requestId: string, orderId: string, paymentId: string, now?: Date): Promise<{ payment: PaymentRecord; transitioned: boolean } | null>;
  deleteForUser(userId: string): Promise<void>;
}

export class MongoPaymentRepository implements PaymentRepository {
  private readonly payments: Collection<PaymentRecord>;

  constructor(db: Db) {
    this.payments = db.collection<PaymentRecord>('consultation_payments');
  }

  async ensureIndexes(): Promise<void> {
    await this.payments.createIndex({ requestId: 1 }, { unique: true });
    await this.payments.createIndex({ orderId: 1 }, { unique: true, partialFilterExpression: { orderId: { $type: 'string' } } });
    await this.payments.createIndex({ paymentId: 1 }, { unique: true, partialFilterExpression: { paymentId: { $type: 'string' } } });
  }

  async createIfMissing(input: Omit<PaymentRecord, 'id' | 'status' | 'orderId' | 'paymentId' | 'createdAt' | 'updatedAt' | 'paidAt'>) {
    const now = new Date();
    const payment: PaymentRecord = { ...input, id: randomUUID(), status: 'creating', orderId: null, paymentId: null, createdAt: now, updatedAt: now, paidAt: null };
    try {
      await this.payments.insertOne(payment);
      return { created: true, payment };
    } catch (error) {
      if ((error as { code?: number }).code !== 11000) throw error;
      const existing = await this.findByRequestId(input.requestId);
      if (!existing) throw error;
      return { created: false, payment: existing };
    }
  }

  async findByRequestId(requestId: string) {
    return this.payments.findOne({ requestId }, { projection: { _id: 0 } });
  }

  async setOrder(requestId: string, orderId: string, now = new Date()) {
    return this.payments.findOneAndUpdate({ requestId, status: 'creating' }, { $set: { orderId, status: 'pending', updatedAt: now } }, { returnDocument: 'after', projection: { _id: 0 } });
  }

  async removeCreating(requestId: string) {
    await this.payments.deleteOne({ requestId, status: 'creating' });
  }

  async markPaid(requestId: string, orderId: string, paymentId: string, now = new Date()) {
    const updated = await this.payments.findOneAndUpdate({ requestId, orderId, status: 'pending' }, { $set: { paymentId, status: 'paid', paidAt: now, updatedAt: now } }, { returnDocument: 'after', projection: { _id: 0 } });
    if (updated) return { payment: updated, transitioned: true };
    const existing = await this.findByRequestId(requestId);
    return existing?.status === 'paid' && existing.orderId === orderId && existing.paymentId === paymentId
      ? { payment: existing, transitioned: false }
      : null;
  }

  async deleteForUser(userId: string) {
    await this.payments.deleteMany({ $or: [{ ownerId: userId }, { professionalId: userId }] });
  }
}

export class InMemoryPaymentRepository implements PaymentRepository {
  private readonly all = new Map<string, PaymentRecord>();

  async createIfMissing(input: Omit<PaymentRecord, 'id' | 'status' | 'orderId' | 'paymentId' | 'createdAt' | 'updatedAt' | 'paidAt'>) {
    const existing = await this.findByRequestId(input.requestId);
    if (existing) return { created: false, payment: existing };
    const now = new Date();
    const payment: PaymentRecord = { ...input, id: randomUUID(), status: 'creating', orderId: null, paymentId: null, createdAt: now, updatedAt: now, paidAt: null };
    this.all.set(payment.requestId, payment);
    return { created: true, payment: { ...payment } };
  }

  async findByRequestId(requestId: string) {
    const payment = this.all.get(requestId);
    return payment ? { ...payment } : null;
  }

  async setOrder(requestId: string, orderId: string, now = new Date()) {
    const payment = this.all.get(requestId);
    if (!payment || payment.status !== 'creating') return null;
    Object.assign(payment, { orderId, status: 'pending' as const, updatedAt: now });
    return { ...payment };
  }

  async removeCreating(requestId: string) {
    if (this.all.get(requestId)?.status === 'creating') this.all.delete(requestId);
  }

  async markPaid(requestId: string, orderId: string, paymentId: string, now = new Date()) {
    const payment = this.all.get(requestId);
    if (!payment || payment.orderId !== orderId || (payment.status !== 'pending' && payment.status !== 'paid')) return null;
    if (payment.status === 'paid') return payment.paymentId === paymentId ? { payment: { ...payment }, transitioned: false } : null;
    Object.assign(payment, { paymentId, status: 'paid' as const, paidAt: now, updatedAt: now });
    return { payment: { ...payment }, transitioned: true };
  }

  async deleteForUser(userId: string) {
    for (const [requestId, payment] of this.all) {
      if (payment.ownerId === userId || payment.professionalId === userId) this.all.delete(requestId);
    }
  }
}
