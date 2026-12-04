import type { Collection, Db } from 'mongodb';

export interface Rating {
  requestId: string;
  reviewerId: string;
  recipientId: string;
  stars: number;
  comment?: string;
  createdAt: Date;
}

export interface RatingRepository {
  find(requestId: string, reviewerId: string): Promise<Rating | null>;
  save(rating: Rating): Promise<Rating>;
  listForUser(id: string): Promise<Rating[]>;
  deleteForUser(id: string): Promise<void>;
}

export class MongoRatingRepository implements RatingRepository {
  private readonly items: Collection<Rating>;
  constructor(db: Db) { this.items = db.collection('consultationRatings'); }

  async ensureIndexes() {
    await this.items.createIndex({ requestId: 1, reviewerId: 1 }, { unique: true });
    await this.items.createIndex({ reviewerId: 1 });
    await this.items.createIndex({ recipientId: 1 });
  }

  find(requestId: string, reviewerId: string) {
    return this.items.findOne({ requestId, reviewerId }, { projection: { _id: 0 } });
  }

  async save(rating: Rating) {
    try {
      await this.items.insertOne({ ...rating });
      return rating;
    } catch (error) {
      if ((error as { code?: number }).code !== 11000) throw error;
      const existing = await this.find(rating.requestId, rating.reviewerId);
      if (!existing) throw error;
      return existing;
    }
  }

  listForUser(id: string) {
    return this.items.find({ $or: [{ reviewerId: id }, { recipientId: id }] }, { projection: { _id: 0 } }).toArray();
  }
  async deleteForUser(id: string) {
    await this.items.deleteMany({ $or: [{ reviewerId: id }, { recipientId: id }] });
  }
}

export class InMemoryRatingRepository implements RatingRepository {
  private items: Rating[] = [];
  async find(requestId: string, reviewerId: string) {
    return this.items.find((item) => item.requestId === requestId && item.reviewerId === reviewerId) ?? null;
  }
  async save(rating: Rating) {
    const existing = this.items.find((item) => item.requestId === rating.requestId && item.reviewerId === rating.reviewerId);
    if (existing) return existing;
    this.items.push(rating);
    return rating;
  }
  async listForUser(id: string) {
    return this.items.filter((item) => item.reviewerId === id || item.recipientId === id);
  }
  async deleteForUser(id: string) {
    this.items = this.items.filter((item) => item.reviewerId !== id && item.recipientId !== id);
  }
}
