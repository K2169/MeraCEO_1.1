import type { Collection, Db } from 'mongodb';

export interface OpportunityFavorite {
  professionalId: string;
  needId: string;
  savedAt: Date;
}

export interface OpportunityShortlistRepository {
  listForProfessional(professionalId: string): Promise<string[]>;
  add(professionalId: string, needId: string, now?: Date): Promise<void>;
  remove(professionalId: string, needId: string): Promise<void>;
  deleteForProfessional(professionalId: string): Promise<void>;
  deleteForNeed(needId: string): Promise<void>;
}

export class MongoOpportunityShortlistRepository implements OpportunityShortlistRepository {
  private readonly favorites: Collection<OpportunityFavorite>;

  constructor(db: Db) {
    this.favorites = db.collection<OpportunityFavorite>('professional_opportunity_favorites');
  }

  async ensureIndexes(): Promise<void> {
    await this.favorites.createIndex({ professionalId: 1, needId: 1 }, { unique: true });
    await this.favorites.createIndex({ needId: 1 });
  }

  async listForProfessional(professionalId: string): Promise<string[]> {
    return (await this.favorites.find({ professionalId }).sort({ savedAt: -1, needId: 1 }).toArray()).map((item) => item.needId);
  }

  async add(professionalId: string, needId: string, now = new Date()): Promise<void> {
    await this.favorites.updateOne({ professionalId, needId }, { $setOnInsert: { professionalId, needId, savedAt: now } }, { upsert: true });
  }

  async remove(professionalId: string, needId: string): Promise<void> {
    await this.favorites.deleteOne({ professionalId, needId });
  }

  async deleteForProfessional(professionalId: string): Promise<void> {
    await this.favorites.deleteMany({ professionalId });
  }

  async deleteForNeed(needId: string): Promise<void> {
    await this.favorites.deleteMany({ needId });
  }
}

export class InMemoryOpportunityShortlistRepository implements OpportunityShortlistRepository {
  private readonly favorites = new Map<string, OpportunityFavorite>();

  async listForProfessional(professionalId: string): Promise<string[]> {
    return [...this.favorites.values()].filter((item) => item.professionalId === professionalId).sort((a, b) => b.savedAt.getTime() - a.savedAt.getTime() || a.needId.localeCompare(b.needId)).map((item) => item.needId);
  }

  async add(professionalId: string, needId: string, now = new Date()): Promise<void> {
    const key = JSON.stringify([professionalId, needId]);
    if (!this.favorites.has(key)) this.favorites.set(key, { professionalId, needId, savedAt: now });
  }

  async remove(professionalId: string, needId: string): Promise<void> {
    this.favorites.delete(JSON.stringify([professionalId, needId]));
  }

  async deleteForProfessional(professionalId: string): Promise<void> {
    for (const [key, item] of this.favorites) if (item.professionalId === professionalId) this.favorites.delete(key);
  }

  async deleteForNeed(needId: string): Promise<void> {
    for (const [key, item] of this.favorites) if (item.needId === needId) this.favorites.delete(key);
  }
}
