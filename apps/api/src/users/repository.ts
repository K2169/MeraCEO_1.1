import { randomUUID } from 'node:crypto';

import type { Collection, Db } from 'mongodb';

import type { GoogleIdentity } from '../auth/google.js';

export type Role = 'owner' | 'professional';

// Server-side user record. Email is private account data: never logged or returned in public profile APIs.
export interface UserRecord {
  id: string;
  googleSub: string;
  email: string;
  name: string | null;
  emailVerified?: boolean;
  passwordHash?: string;
  passwordEmail?: string;
  role: Role | null;
  ageConfirmed: boolean | null;
  ageConfirmedAt: Date | null;
  dateOfBirth: string | null;
  createdAt: Date;
  lastSignInAt: Date;
  demo?: boolean;
}

// Thrown when someone tries to set a role a second time.
export class RoleAlreadySetError extends Error {
  constructor() {
    super('role_already_set');
  }
}

export interface UserRepository {
  upsertFromGoogle(identity: GoogleIdentity, now?: Date): Promise<UserRecord>;
  upsertDemo(role: Role, now?: Date): Promise<UserRecord>;
  findById(id: string): Promise<UserRecord | null>;
  findByVerifiedEmail(email: string): Promise<UserRecord | null>;
  setPassword(id: string, email: string, passwordHash: string): Promise<boolean>;
  // Sets the role once. Throws RoleAlreadySetError if a role already exists.
  setRoleOnce(id: string, role: Role): Promise<UserRecord | null>;
  // Stores the person's ISO calendar date and the age check result.
  setDateOfBirth(id: string, dateOfBirth: string, isAdult: boolean, now?: Date): Promise<UserRecord | null>;
  // Permanently removes the user record (account deletion).
  deleteById(id: string): Promise<void>;
}

// Reads and writes user records in MongoDB.
export class MongoUserRepository implements UserRepository {
  private readonly users: Collection<UserRecord>;

  constructor(db: Db) {
    this.users = db.collection<UserRecord>('users');
  }

  // Creates the unique indexes once at startup (idempotent).
  async ensureIndexes(): Promise<void> {
    await this.users.createIndex({ googleSub: 1 }, { unique: true });
    await this.users.createIndex({ id: 1 }, { unique: true });
  }

  async upsertFromGoogle(identity: GoogleIdentity, now = new Date()): Promise<UserRecord> {
    const result = await this.users.findOneAndUpdate(
      { googleSub: identity.sub },
      {
        $set: { email: identity.email.trim().toLowerCase(), emailVerified: true, name: identity.name ?? null, lastSignInAt: now },
        $setOnInsert: {
          id: randomUUID(),
          googleSub: identity.sub,
          role: null,
          ageConfirmed: null,
          ageConfirmedAt: null,
          dateOfBirth: null,
          createdAt: now,
        },
      },
      { upsert: true, returnDocument: 'after' },
    );
    if (!result) throw new Error('user upsert returned no document');
    return result;
  }

  async upsertDemo(role: Role, now = new Date()): Promise<UserRecord> {
    const sub = `meraceo-demo-${role}-v1`;
    const email = `demo-${role}@demo.meraceo.test`;
    const name = role === 'owner' ? 'Asha Sharma (Demo)' : 'Ravi Menon (Demo)';
    const user = await this.users.findOneAndUpdate(
      { googleSub: sub },
      {
        $set: { email, emailVerified: true, name, role, ageConfirmed: true, ageConfirmedAt: now, dateOfBirth: '1990-01-01', lastSignInAt: now, demo: true },
        $setOnInsert: { id: randomUUID(), googleSub: sub, createdAt: now },
      },
      { upsert: true, returnDocument: 'after' },
    );
    if (!user) throw new Error('demo account upsert returned no document');
    return user;
  }

  async findById(id: string): Promise<UserRecord | null> {
    return this.users.findOne({ id });
  }

  // Password credentials are attached only to an email verified by Google.
  async findByVerifiedEmail(email: string): Promise<UserRecord | null> {
    const matches = await this.users.find({ email: email.trim().toLowerCase(), emailVerified: true }).limit(2).toArray();
    return matches.length === 1 ? matches[0] : null;
  }

  async setPassword(id: string, email: string, passwordHash: string): Promise<boolean> {
    const result = await this.users.updateOne({ id, email, emailVerified: true }, { $set: { passwordHash, passwordEmail: email } });
    return result.matchedCount === 1;
  }

  async setRoleOnce(id: string, role: Role): Promise<UserRecord | null> {
    // The filter requires role to be null, so a second write matches nothing and is rejected.
    const updated = await this.users.findOneAndUpdate(
      { id, role: null },
      { $set: { role } },
      { returnDocument: 'after' },
    );
    if (updated) return updated;
    const existing = await this.findById(id);
    if (existing?.role) throw new RoleAlreadySetError();
    return null;
  }

  // Persists a validated birth date and the server-computed age check.
  async setDateOfBirth(id: string, dateOfBirth: string, isAdult: boolean, now = new Date()): Promise<UserRecord | null> {
    return this.users.findOneAndUpdate(
      { id },
      { $set: { dateOfBirth, ageConfirmed: isAdult, ageConfirmedAt: now } },
      { returnDocument: 'after' },
    );
  }

  async deleteById(id: string): Promise<void> {
    await this.users.deleteOne({ id });
  }
}

// Used by tests and local runs without MongoDB. Same behaviour as the Mongo version.
export class InMemoryUserRepository implements UserRepository {
  private readonly byId = new Map<string, UserRecord>();
  private readonly bySub = new Map<string, string>();

  async upsertFromGoogle(identity: GoogleIdentity, now = new Date()): Promise<UserRecord> {
    const existingId = this.bySub.get(identity.sub);
    if (existingId) {
      const user = this.byId.get(existingId)!;
      Object.assign(user, { email: identity.email.trim().toLowerCase(), emailVerified: true, name: identity.name ?? null, lastSignInAt: now });
      return { ...user };
    }
    const user: UserRecord = {
      id: randomUUID(),
      googleSub: identity.sub,
      email: identity.email.trim().toLowerCase(),
      emailVerified: true,
      name: identity.name ?? null,
      role: null,
      ageConfirmed: null,
      ageConfirmedAt: null,
      dateOfBirth: null,
      createdAt: now,
      lastSignInAt: now,
    };
    this.byId.set(user.id, user);
    this.bySub.set(identity.sub, user.id);
    return { ...user };
  }

  async upsertDemo(role: Role, now = new Date()): Promise<UserRecord> {
    const sub = `meraceo-demo-${role}-v1`;
    const existingId = this.bySub.get(sub);
    const name = role === 'owner' ? 'Asha Sharma (Demo)' : 'Ravi Menon (Demo)';
    const email = `demo-${role}@demo.meraceo.test`;
    if (existingId) {
      const user = this.byId.get(existingId)!;
      Object.assign(user, { email, emailVerified: true, name, role, ageConfirmed: true, ageConfirmedAt: now, dateOfBirth: '1990-01-01', lastSignInAt: now, demo: true });
      return { ...user };
    }
    const user: UserRecord = {
      id: randomUUID(), googleSub: sub, email, emailVerified: true, name, role,
      ageConfirmed: true, ageConfirmedAt: now, dateOfBirth: '1990-01-01', createdAt: now, lastSignInAt: now, demo: true,
    };
    this.byId.set(user.id, user);
    this.bySub.set(sub, user.id);
    return { ...user };
  }

  async findById(id: string): Promise<UserRecord | null> {
    const user = this.byId.get(id);
    return user ? { ...user } : null;
  }

  // Ambiguous duplicate verified emails cannot authenticate with a password.
  async findByVerifiedEmail(email: string): Promise<UserRecord | null> {
    const matches = [...this.byId.values()].filter((user) => user.emailVerified === true && user.email === email.trim().toLowerCase());
    return matches.length === 1 ? { ...matches[0] } : null;
  }

  async setPassword(id: string, email: string, passwordHash: string): Promise<boolean> {
    const user = this.byId.get(id);
    if (!user || user.email !== email || user.emailVerified !== true) return false;
    Object.assign(user, { passwordHash, passwordEmail: email });
    return true;
  }

  async setRoleOnce(id: string, role: Role): Promise<UserRecord | null> {
    const user = this.byId.get(id);
    if (!user) return null;
    if (user.role) throw new RoleAlreadySetError();
    user.role = role;
    return { ...user };
  }

  // Persists a validated birth date and the server-computed age check.
  async setDateOfBirth(id: string, dateOfBirth: string, isAdult: boolean, now = new Date()): Promise<UserRecord | null> {
    const user = this.byId.get(id);
    if (!user) return null;
    user.dateOfBirth = dateOfBirth;
    user.ageConfirmed = isAdult;
    user.ageConfirmedAt = now;
    return { ...user };
  }

  async deleteById(id: string): Promise<void> {
    const user = this.byId.get(id);
    if (!user) return;
    this.bySub.delete(user.googleSub);
    this.byId.delete(id);
  }
}
