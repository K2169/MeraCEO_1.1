import { MongoClient } from 'mongodb';

import { buildApp } from './app.js';
import { createGoogleVerifier } from './auth/google.js';
import { loadConfig } from './config.js';
import { createS3Client } from './storage/presign.js';
import { S3Storage } from './storage/storage.js';
import { MongoConsentRepository } from './consent/repository.js';
import { MongoNotificationRepository } from './notifications/repository.js';
import { MongoSavedRepository } from './saved/repository.js';
import { MongoRatingRepository } from './ratings/repository.js';
import { MongoInterestRepository } from './opportunity-interest/repository.js';
import { MongoRequestRepository } from './requests/repository.js';
import { MongoNeedRepository } from './needs/repository.js';
import { MongoProfileRepository } from './profiles/repository.js';
import { MongoUserRepository } from './users/repository.js';
import { MongoGrievanceRepository } from './grievances/repository.js';
import { MongoMessageRepository } from './messages/repository.js';
import { MongoCallRepository } from './calls/repository.js';
import { MongoOpportunityShortlistRepository } from './opportunity-shortlist/repository.js';
import { MongoPaymentRepository } from './payments/repository.js';
import { RazorpayTestClient } from './payments/razorpay.js';

const config = loadConfig();
const mongo = new MongoClient(config.mongo.uri);
await mongo.connect();

const db = mongo.db(config.mongo.db);
const users = new MongoUserRepository(db);
await users.ensureIndexes();
const consents = new MongoConsentRepository(db);
const profiles = new MongoProfileRepository(db);
await profiles.ensureIndexes();
const needs = new MongoNeedRepository(db);
await needs.ensureIndexes();
const requests = new MongoRequestRepository(db);
await requests.ensureIndexes();
const interests = new MongoInterestRepository(db);
await interests.ensureIndexes();
const ratings = new MongoRatingRepository(db);
await ratings.ensureIndexes();
const messages = new MongoMessageRepository(db);
await messages.ensureIndexes();
const calls = new MongoCallRepository(db);
await calls.ensureIndexes();
const notifications = new MongoNotificationRepository(db);
await notifications.ensureIndexes();
const saved = new MongoSavedRepository(db);
await saved.ensureIndexes();
const opportunityShortlist = new MongoOpportunityShortlistRepository(db);
await opportunityShortlist.ensureIndexes();
const grievances = new MongoGrievanceRepository(db);
await grievances.ensureIndexes();
const payments = new MongoPaymentRepository(db);
await payments.ensureIndexes();

const app = buildApp({
  sessionSecret: config.sessionSecret,
  demoLoginsEnabled: config.demoLoginsEnabled,
  verifyGoogle: createGoogleVerifier(config.googleAudiences),
  users,
  consents,
  profiles,
  needs,
  requests,
  interests,
  ratings,
  opportunityShortlist,
  messages,
  calls,
  agora: config.agora,
  notifications,
  saved,
  storage: new S3Storage(createS3Client(config.s3), config.s3.bucket),
  grievances,
  supportEmail: config.supportEmail,
  payments,
  razorpayTest: config.razorpayTest ? { keyId: config.razorpayTest.keyId, amountPaise: config.razorpayTest.amountPaise } : null,
  razorpayClient: config.razorpayTest ? new RazorpayTestClient(config.razorpayTest.keyId, config.razorpayTest.keySecret) : undefined,
});

// Bind to all interfaces so the Android emulator can reach the host through 10.0.2.2.
await app.listen({ port: config.port, host: '0.0.0.0' });

const shutdown = async () => {
  await app.close();
  await mongo.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
