import { randomUUID } from 'node:crypto';
import { MongoClient } from 'mongodb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoRequestRepository, ActiveRequestExistsError, SlotConflictError } from '../src/requests/repository.js';

const uri = process.env.MONGODB_TEST_URI;
const suite = uri ? describe : describe.skip;

suite('MongoDB request concurrency (isolated integration database)', () => {
  const databaseName = `mci_${randomUUID().replaceAll('-', '').slice(0, 24)}`;
  let client: MongoClient;
  let repository: MongoRequestRepository;

  beforeAll(async () => {
    client = new MongoClient(uri!);
    await client.connect();
    repository = new MongoRequestRepository(client.db(databaseName));
    await repository.ensureIndexes();
  });

  afterAll(async () => {
    if (client) {
      await client.db(databaseName).dropDatabase();
      await client.close();
    }
  });

  it('allows only one simultaneous active request for a need and professional', async () => {
    const input = {
      needId: 'same-need', ownerId: 'owner-a', professionalId: 'professional-a',
      requestedSchedule: { startsAt: new Date('2035-04-02T09:00:00.000Z'), durationMinutes: 60 },
    };
    const results = await Promise.allSettled([repository.create(input), repository.create({ ...input, ownerId: 'owner-b' })]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((result): result is PromiseRejectedResult => result.status === 'rejected');
    expect(rejected?.reason).toBeInstanceOf(ActiveRequestExistsError);
  });

  it('reserves an accepted consultation slot atomically across simultaneous accepts', async () => {
    const requestedSchedule = { startsAt: new Date('2035-04-02T10:00:00.000Z'), durationMinutes: 60 };
    const first = await repository.create({ needId: 'need-one', ownerId: 'owner-one', professionalId: 'professional-b', requestedSchedule });
    const second = await repository.create({ needId: 'need-two', ownerId: 'owner-two', professionalId: 'professional-b', requestedSchedule });
    const results = await Promise.allSettled([repository.acceptRequestedSlot(first.id), repository.acceptRequestedSlot(second.id)]);
    expect(results.filter((result) => result.status === 'fulfilled' && result.value?.status === 'accepted')).toHaveLength(1);
    const rejected = results.find((result): result is PromiseRejectedResult => result.status === 'rejected');
    expect(rejected?.reason).toBeInstanceOf(SlotConflictError);
    const records = await Promise.all([repository.findById(first.id), repository.findById(second.id)]);
    expect(records.filter((record) => record?.status === 'accepted')).toHaveLength(1);
    expect(records.filter((record) => record?.status === 'pending')).toHaveLength(1);
  });
});
