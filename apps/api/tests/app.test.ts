import type { OAuth2Client, TokenPayload } from 'google-auth-library';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { datesWithAvailability, slotsForDate, zonedTimeToIso } from '@meraceo/shared';

import { buildApp } from '../src/app.js';
import { createGoogleVerifier } from '../src/auth/google.js';
import { issueSessionToken } from '../src/auth/session.js';
import { InMemoryConsentRepository } from '../src/consent/repository.js';
import { InMemoryProfileRepository } from '../src/profiles/repository.js';
import { InMemoryNotificationRepository } from '../src/notifications/repository.js';
import { InMemorySavedRepository } from '../src/saved/repository.js';
import { InMemoryInterestRepository } from '../src/opportunity-interest/repository.js';
import { InMemoryRatingRepository } from '../src/ratings/repository.js';
import { InMemoryOpportunityShortlistRepository } from '../src/opportunity-shortlist/repository.js';
import { InMemoryRequestRepository } from '../src/requests/repository.js';
import { InMemoryGrievanceRepository } from '../src/grievances/repository.js';
import { InMemoryMessageRepository } from '../src/messages/repository.js';
import { InMemoryPaymentRepository } from '../src/payments/repository.js';
import type { RazorpayGateway } from '../src/payments/razorpay.js';
import { InMemoryNeedRepository } from '../src/needs/repository.js';
import { buildUploadKey, UPLOAD_KINDS } from '../src/storage/presign.js';
import type { Storage } from '../src/storage/storage.js';
import { InMemoryUserRepository } from '../src/users/repository.js';

const SECRET = 'x'.repeat(40);
const GOOD_TOKEN = 'good-token-value-1234567890';

class FakeRazorpayGateway implements RazorpayGateway {
  amount = 0;
  captured = false;
  async createOrder(input: { amountPaise: number }) {
    this.amount = input.amountPaise;
    return { id: 'order_test_123', amount: input.amountPaise, currency: 'INR', status: 'created' };
  }
  verifyCheckoutSignature(_orderId: string, _paymentId: string, signature: string) {
    return signature === 'a'.repeat(64);
  }
  async getPayment(paymentId: string) {
    return { id: paymentId, order_id: 'order_test_123', amount: this.amount, currency: 'INR', status: this.captured ? 'captured' : 'authorized', captured: this.captured };
  }
  async getCapturedPaymentForOrder(orderId: string) {
    return this.captured && orderId === 'order_test_123' ? this.getPayment('pay_test_123') : null;
  }
}

function googleClient(payload: Partial<TokenPayload>): OAuth2Client {
  return {
    verifyIdToken: async ({ idToken }: { idToken: string }) => {
      if (idToken !== GOOD_TOKEN) throw new Error('invalid');
      return { getPayload: () => payload as TokenPayload };
    },
  } as unknown as OAuth2Client;
}

// A pretend file store for tests: it hands out fake links and remembers what was deleted.
class FakeStorage implements Storage {
  removed: string[] = [];
  async inspect(key: string) {
    const extension = key.split('.').pop()?.toLowerCase();
    const contentType = extension === 'jpg' ? 'image/jpeg' : extension === 'png' ? 'image/png' : extension === 'webp' ? 'image/webp' : '';
    return contentType ? { contentType, contentLength: 1024 } : null;
  }
  async createUploadUrl(req: { userId: string; kind: keyof typeof UPLOAD_KINDS; contentType: string }) {
    const key = buildUploadKey(req, 'abc-123');
    return key ? { uploadUrl: `https://files.test/upload/${key}`, key, expiresIn: 300 } : null;
  }
  async readUrl(key: string) {
    return `https://files.test/read/${key}`;
  }
  async remove(key: string) {
    this.removed.push(key);
  }
  async removePrefix(prefix: string) {
    this.removed.push(`${prefix}*`);
  }
}

const payload: Partial<TokenPayload> = {
  sub: 'google-sub-1',
  email: 'person@example.com',
  email_verified: true,
  iss: 'https://accounts.google.com',
  name: 'Test Person',
};

function makeApp(options: { demoLoginsEnabled?: boolean; testPayments?: boolean } = {}) {
  const users = new InMemoryUserRepository();
  const consents = new InMemoryConsentRepository();
  const profiles = new InMemoryProfileRepository();
  const needs = new InMemoryNeedRepository();
  const storage = new FakeStorage();
  const requests = new InMemoryRequestRepository();
  const messages = new InMemoryMessageRepository();
  const notifications = new InMemoryNotificationRepository();
  const saved = new InMemorySavedRepository();
  const opportunityShortlist = new InMemoryOpportunityShortlistRepository();
  const payments = options.testPayments ? new InMemoryPaymentRepository() : undefined;
  const razorpayGateway = options.testPayments ? new FakeRazorpayGateway() : undefined;
  const app = buildApp(
    {
      grievances: new InMemoryGrievanceRepository(),
      sessionSecret: SECRET,
      verifyGoogle: createGoogleVerifier(['123-web.apps.googleusercontent.com'], googleClient(payload)),
      users,
      consents,
      profiles,
      needs,
      requests,
      opportunityShortlist,
      interests: new InMemoryInterestRepository(),
      ratings: new InMemoryRatingRepository(),
      messages,
      notifications,
      saved,
      storage,
      demoLoginsEnabled: options.demoLoginsEnabled,
      payments,
      razorpayTest: options.testPayments ? { keyId: 'rzp_test_example', amountPaise: 100 } : null,
      razorpayClient: razorpayGateway,
    },
    { logger: false },
  );
  return { app, users, consents, profiles, requests, messages, saved, storage, payments, razorpayGateway };
}

async function signIn(app: ReturnType<typeof makeApp>['app']) {
  const res = await app.inject({ method: 'POST', url: '/auth/google', payload: { idToken: GOOD_TOKEN } });
  return res.json() as { sessionToken: string; user: { id: string; name: string | null } };
}

const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
function requestSlot() {
  const duration = 60;
  const timezone = 'Asia/Kolkata';
  const windows = [{ day: 'mon' as const, startTime: '09:00', endTime: '17:00' }];
  const date = datesWithAvailability(new Date(), timezone, duration, windows, 90)[0]!;
  return slotsForDate(date, timezone, duration, windows)[0]!.startsAt;
}

describe('API routes', () => {
  let ctx: ReturnType<typeof makeApp>;

  beforeEach(() => {
    ctx = makeApp();
  });

  afterEach(async () => {
    await ctx.app.close();
  });

  it('support reports require authentication, participant access and retry safely', async () => {
    expect((await ctx.app.inject({ method: 'GET', url: '/support' })).json().email).toBe('krishnam@meraceo.com');
    const input = { category: 'technical', message: 'The request page does not load.', idempotencyKey: 'report-retry-123' };
    expect((await ctx.app.inject({ method: 'POST', url: '/me/grievances', payload: input })).statusCode).toBe(401);
    const { sessionToken } = await signIn(ctx.app);
    const send = (body: Record<string, string>) => ctx.app.inject({ method: 'POST', url: '/me/grievances', headers: bearer(sessionToken), payload: body });
    const first = await send(input);
    expect(first.statusCode).toBe(201);
    expect((await send(input)).json().id).toBe(first.json().id);
    expect((await send({ ...input, requestId: 'someone-elses-request' })).statusCode).toBe(404);
    expect((await send({ ...input, message: 'x'.repeat(501) })).statusCode).toBe(400);
  });

  it('GET /health answers without auth', async () => {
    const res = await ctx.app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true });
  });

  it('demo professional has schedulable availability, including on existing demo profiles', async () => {
    const demoCtx = makeApp({ demoLoginsEnabled: true });
    try {
      const existingPro = await demoCtx.users.upsertDemo('professional');
      await demoCtx.profiles.save(existingPro.id, 'professional', {
        name: 'Ravi Menon (Demo)',
        days: ['mon', 'wed', 'fri'],
      });

      const login = await demoCtx.app.inject({ method: 'POST', url: '/auth/demo', payload: { role: 'professional' } });
      expect(login.statusCode).toBe(200);
      const profile = await demoCtx.profiles.findByUserId(existingPro.id);
      expect(profile?.data).toMatchObject({
        durationMinutes: 60,
        timezone: 'Asia/Kolkata',
        availabilityWindows: expect.arrayContaining([
          expect.objectContaining({ day: 'mon', startTime: '10:00', endTime: '13:00' }),
        ]),
      });
    } finally {
      await demoCtx.app.close();
    }
  });

  it('POST /auth/google returns a session and the signed-in account email', async () => {
    const res = await ctx.app.inject({ method: 'POST', url: '/auth/google', payload: { idToken: GOOD_TOKEN } });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.sessionToken).toEqual(expect.any(String));
    expect(body.user).toEqual({ id: expect.any(String), name: 'Test Person', email: 'person@example.com', role: null, ageConfirmed: null, dateOfBirthSet: false, profileComplete: false, moderation: null, photoUrl: null, consentDone: false });
  });

  it('sets password only for the verified signed-in Google email and keeps the hash private', async () => {
    const session = await signIn(ctx.app);
    const password = 'SufficientlyLong123!';
    const short = await ctx.app.inject({ method: 'PUT', url: '/me/password', headers: bearer(session.sessionToken), payload: { password: 'short' } });
    expect(short.statusCode).toBe(400);
    const set = await ctx.app.inject({ method: 'PUT', url: '/me/password', headers: bearer(session.sessionToken), payload: { password } });
    expect(set.statusCode).toBe(200);
    expect(set.json()).toEqual({ saved: true });
    const me = await ctx.app.inject({ method: 'GET', url: '/me', headers: bearer(session.sessionToken) });
    const exported = await ctx.app.inject({ method: 'GET', url: '/me/export', headers: bearer(session.sessionToken) });
    expect(JSON.stringify(me.json())).not.toMatch(/passwordHash|passwordEmail|emailVerified|scrypt-v1/i);
    expect(JSON.stringify(exported.json())).not.toMatch(/passwordHash|passwordEmail|scrypt-v1/i);
    const login = await ctx.app.inject({ method: 'POST', url: '/auth/password', payload: { identifier: 'PERSON@example.com', password } });
    expect(login.statusCode).toBe(200);
    expect(login.json().user).toMatchObject({ id: session.user.id, email: 'person@example.com' });
    const invalid = await ctx.app.inject({ method: 'POST', url: '/auth/password', payload: { identifier: 'person@example.com', password: 'incorrect' } });
    expect(invalid.statusCode).toBe(401);
    expect(invalid.json()).toEqual({ error: 'invalid_credentials' });
  });

  it('bounds repeated password login and setup attempts', async () => {
    for (let i = 0; i < 10; i += 1) {
      const failed = await ctx.app.inject({ method: 'POST', url: '/auth/password', payload: { identifier: 'x', password: '' } });
      expect(failed.statusCode).toBe(401);
    }
    expect((await ctx.app.inject({ method: 'POST', url: '/auth/password', payload: { identifier: 'x', password: '' } })).statusCode).toBe(429);

    const session = await signIn(ctx.app);
    for (let i = 0; i < 10; i += 1) {
      const failed = await ctx.app.inject({ method: 'PUT', url: '/me/password', headers: bearer(session.sessionToken), payload: { password: 'short' } });
      expect(failed.statusCode).toBe(400);
    }
    expect((await ctx.app.inject({ method: 'PUT', url: '/me/password', headers: bearer(session.sessionToken), payload: { password: 'short' } })).statusCode).toBe(429);
  });

  it('POST /auth/google rejects an invalid Google token with 401', async () => {
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/auth/google',
      payload: { idToken: 'forged-token-value-000000000' },
    });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ error: 'invalid_token' });
  });

  it('POST /auth/google rejects a body without an idToken', async () => {
    const res = await ctx.app.inject({ method: 'POST', url: '/auth/google', payload: {} });
    expect(res.statusCode).toBe(400);
  });

  it('GET /me requires a valid session and rejects deleted users', async () => {
    expect((await ctx.app.inject({ method: 'GET', url: '/me' })).statusCode).toBe(401);
    const token = await issueSessionToken('ghost-user', SECRET);
    expect((await ctx.app.inject({ method: 'GET', url: '/me', headers: bearer(token) })).statusCode).toBe(401);
  });

  it('GET /me returns the signed-in user', async () => {
    const { sessionToken, user } = await signIn(ctx.app);
    const res = await ctx.app.inject({ method: 'GET', url: '/me', headers: bearer(sessionToken) });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ id: user.id, name: 'Test Person', email: 'person@example.com', role: null, ageConfirmed: null, dateOfBirthSet: false, profileComplete: false, moderation: null, photoUrl: null, consentDone: false });
  });

  it('POST /me/role is refused until the age check is passed', async () => {
    const { sessionToken } = await signIn(ctx.app);
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/me/role',
      headers: bearer(sessionToken),
      payload: { role: 'owner' },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toEqual({ error: 'age_not_confirmed' });
  });

  it('POST /me/age confirms 18+ and then the role can be set once only', async () => {
    const { sessionToken } = await signIn(ctx.app);
    const age = await ctx.app.inject({
      method: 'POST',
      url: '/me/age',
      headers: bearer(sessionToken),
      payload: { dateOfBirth: '2000-01-02' },
    });
    expect(age.json()).toMatchObject({ ageConfirmed: true });
    expect(age.json()).not.toHaveProperty('dateOfBirth');
    const exported = await ctx.app.inject({ method: 'GET', url: '/me/export', headers: bearer(sessionToken) });
    expect(exported.json().account.dateOfBirth).toBe('2000-01-02');

    const first = await ctx.app.inject({
      method: 'POST',
      url: '/me/role',
      headers: bearer(sessionToken),
      payload: { role: 'professional' },
    });
    expect(first.statusCode).toBe(200);
    expect(first.json()).toMatchObject({ role: 'professional' });

    const second = await ctx.app.inject({
      method: 'POST',
      url: '/me/role',
      headers: bearer(sessionToken),
      payload: { role: 'owner' },
    });
    expect(second.statusCode).toBe(409);
    expect(second.json()).toEqual({ error: 'role_already_set' });
  });

  it('a user under 18 is recorded as not confirmed and cannot pick a role', async () => {
    const { sessionToken } = await signIn(ctx.app);
    const age = await ctx.app.inject({
      method: 'POST',
      url: '/me/age',
      headers: bearer(sessionToken),
      payload: { dateOfBirth: '2015-10-10' },
    });
    expect(age.json()).toMatchObject({ ageConfirmed: false });
    const role = await ctx.app.inject({
      method: 'POST',
      url: '/me/role',
      headers: bearer(sessionToken),
      payload: { role: 'owner' },
    });
    expect(role.statusCode).toBe(403);
  });

  it('POST /me/age rejects impossible and future dates', async () => {
    const { sessionToken } = await signIn(ctx.app);
    for (const dateOfBirth of ['2001-02-29', '2099-01-01', '02/03/2000']) {
      const res = await ctx.app.inject({
        method: 'POST',
        url: '/me/age',
        headers: bearer(sessionToken),
        payload: { dateOfBirth },
      });
      expect(res.statusCode).toBe(400);
    }
  });

  it('POST /me/consents needs an adult and accepted terms, and stores one event per choice', async () => {
    const { sessionToken, user } = await signIn(ctx.app);
    await ctx.app.inject({ method: 'POST', url: '/me/age', headers: bearer(sessionToken), payload: { dateOfBirth: '2000-01-02' } });

    const noTerms = await ctx.app.inject({
      method: 'POST',
      url: '/me/consents',
      headers: bearer(sessionToken),
      payload: { consents: [{ type: 'matching', granted: true }] },
    });
    expect(noTerms.statusCode).toBe(400);
    expect(noTerms.json()).toEqual({ error: 'terms_required' });

    const ok = await ctx.app.inject({
      method: 'POST',
      url: '/me/consents',
      headers: bearer(sessionToken),
      payload: {
        consents: [
          { type: 'terms', granted: true },
          { type: 'matching', granted: false },
          { type: 'contact_sharing', granted: false },
          { type: 'notifications', granted: false },
        ],
      },
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toMatchObject({ recorded: 4 });
    const stored = await ctx.consents.listForUser(user.id);
    expect(stored).toHaveLength(4);
    expect(stored.every((e) => e.noticeVersion === 'draft-1')).toBe(true);
  });

  it('POST /me/consents deduplicates onboarding retries with the same idempotency key', async () => {
    const { sessionToken, user } = await signIn(ctx.app);
    await ctx.app.inject({ method: 'POST', url: '/me/age', headers: bearer(sessionToken), payload: { dateOfBirth: '2000-01-02' } });
    const payload = {
      idempotencyKey: 'onboarding-submission-12345',
      consents: [
        { type: 'terms', granted: true },
        { type: 'matching', granted: false },
        { type: 'contact_sharing', granted: false },
        { type: 'notifications', granted: false },
      ],
    };
    const first = await ctx.app.inject({ method: 'POST', url: '/me/consents', headers: bearer(sessionToken), payload });
    const retry = await ctx.app.inject({ method: 'POST', url: '/me/consents', headers: bearer(sessionToken), payload });

    expect(first.statusCode).toBe(200);
    expect(retry.statusCode).toBe(200);
    expect((await ctx.consents.listForUser(user.id))).toHaveLength(4);

    const changedChoice = await ctx.app.inject({
      method: 'POST',
      url: '/me/consents',
      headers: bearer(sessionToken),
      payload: { idempotencyKey: 'onboarding-submission-67890', consents: [{ type: 'matching', granted: true }] },
    });
    expect(changedChoice.statusCode).toBe(200);
    expect((await ctx.consents.listForUser(user.id))).toHaveLength(5);
  });

  it('POST /me/consents rejects duplicate choice types in one request', async () => {
    const { sessionToken } = await signIn(ctx.app);
    await ctx.app.inject({ method: 'POST', url: '/me/age', headers: bearer(sessionToken), payload: { dateOfBirth: '2000-01-02' } });
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/me/consents',
      headers: bearer(sessionToken),
      payload: { consents: [{ type: 'terms', granted: true }, { type: 'terms', granted: true }] },
    });
    expect(res.statusCode).toBe(400);
  });

  it('POST /uploads/presign returns a URL inside the caller folder', async () => {
    const { sessionToken, user } = await signIn(ctx.app);
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/uploads/presign',
      headers: bearer(sessionToken),
      payload: { kind: 'logo', contentType: 'image/png' },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.key.startsWith(`${user.id}/logos/`)).toBe(true);
    expect(body.expiresIn).toBe(300);
  });

  it('POST /uploads/presign refuses disallowed types and anonymous callers', async () => {
    const anon = await ctx.app.inject({
      method: 'POST',
      url: '/uploads/presign',
      payload: { kind: 'logo', contentType: 'image/png' },
    });
    expect(anon.statusCode).toBe(401);

    const { sessionToken } = await signIn(ctx.app);
    const bad = await ctx.app.inject({
      method: 'POST',
      url: '/uploads/presign',
      headers: bearer(sessionToken),
      payload: { kind: 'logo', contentType: 'text/html' },
    });
    expect(bad.statusCode).toBe(400);
    expect(bad.json()).toEqual({ error: 'unsupported_file_type' });
  });

  // Signs in, confirms 18+ and picks a role, ready for profile tests.
  async function signInWithRole(role: 'owner' | 'professional') {
    const { sessionToken } = await signIn(ctx.app);
    await ctx.app.inject({ method: 'POST', url: '/me/age', headers: bearer(sessionToken), payload: { dateOfBirth: '2000-01-02' } });
    await ctx.app.inject({ method: 'POST', url: '/me/role', headers: bearer(sessionToken), payload: { role } });
    return sessionToken;
  }

  const ownerProfile = {
    gender: 'prefer_not_to_say',
    businessName: 'Sharma Textiles',
    industry: 'retail',
    country: 'India',
    state: 'Gujarat',
    city: 'Surat',
    ownerName: 'Asha Sharma',
    businessType: 'private_limited',
    registrationType: 'gst_registered',
    description: 'We make and sell fabric through distributors across Gujarat.',
    revenue: '1_10_cr',
    teamSize: '11_50',
    designation: 'Founder',
    yearsInBusiness: 12,
    needTitle: 'Plan our first export order',
    challenge: 'We want to sell fabric abroad but do not know the paperwork or pricing.',
    needTimeline: 'Within the next 6 months',
    goals: 'Reach the first overseas distributor with a profitable order.',
    needExpertise: ['international'],
    supportBudgets: [{ expertise: 'international', budget: '5000_25000' }],
    budgetBand: 'low',
  };

  it('PUT /me/profile saves a valid owner profile and marks the user complete', async () => {
    const token = await signInWithRole('owner');
    const res = await ctx.app.inject({ method: 'PUT', url: '/me/profile', headers: bearer(token), payload: ownerProfile });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ role: 'owner', profileComplete: true });

    const saved = await ctx.app.inject({ method: 'GET', url: '/me/profile', headers: bearer(token) });
    expect(saved.statusCode).toBe(200);
    expect(saved.json().data).toMatchObject({ businessName: 'Sharma Textiles', city: 'Surat' });
  });

  it('PUT /me/profile rejects a bad form, a wrong-role form and anonymous callers', async () => {
    const token = await signInWithRole('owner');
    const bad = await ctx.app.inject({
      method: 'PUT',
      url: '/me/profile',
      headers: bearer(token),
      payload: { ...ownerProfile, businessName: 'x' },
    });
    expect(bad.statusCode).toBe(400);
    expect(bad.json()).toEqual({ error: 'invalid_profile' });

    // An owner cannot save a professional form.
    const wrongRole = await ctx.app.inject({
      method: 'PUT',
      url: '/me/profile',
      headers: bearer(token),
      payload: { name: 'Asha', country: 'India', city: 'Surat' },
    });
    expect(wrongRole.statusCode).toBe(400);

    expect((await ctx.app.inject({ method: 'PUT', url: '/me/profile', payload: ownerProfile })).statusCode).toBe(401);
  });

  it('PUT /me/profile needs a role first, and GET /me/profile is 404 before saving', async () => {
    const { sessionToken } = await signIn(ctx.app);
    await ctx.app.inject({ method: 'POST', url: '/me/age', headers: bearer(sessionToken), payload: { dateOfBirth: '2000-01-02' } });
    const noRole = await ctx.app.inject({
      method: 'PUT',
      url: '/me/profile',
      headers: bearer(sessionToken),
      payload: ownerProfile,
    });
    expect(noRole.statusCode).toBe(403);
    expect(noRole.json()).toEqual({ error: 'role_not_set' });
    const none = await ctx.app.inject({ method: 'GET', url: '/me/profile', headers: bearer(sessionToken) });
    expect(none.statusCode).toBe(404);
  });

  it('consentDone turns true once the terms are accepted', async () => {
    const token = await signInWithRole('owner');
    const before = await ctx.app.inject({ method: 'GET', url: '/me', headers: bearer(token) });
    expect(before.json().consentDone).toBe(false);
    await ctx.app.inject({
      method: 'POST',
      url: '/me/consents',
      headers: bearer(token),
      payload: { consents: [{ type: 'terms', granted: true }] },
    });
    const after = await ctx.app.inject({ method: 'GET', url: '/me', headers: bearer(token) });
    expect(after.json().consentDone).toBe(true);
  });

  const proProfile = {
    gender: 'prefer_not_to_say',
    name: 'Ravi Menon',
    displayName: 'Ravi Menon',
    discreetMode: false,
    country: 'India',
    state: 'Karnataka',
    city: 'Bengaluru',
    headline: 'Helps shops grow online',
    designation: 'Independent consultant',
    company: 'Menon Growth Advisory',
    yearsExperience: 10,
    employmentType: 'independent',
    qualification: 'mba',
    skills: ['E-commerce', 'Retail growth'],
    engagementType: 'both',
    days: ['mon'],
    durationMinutes: 60,
    availabilityWindows: [{ id: 'mon-day', day: 'mon', startTime: '09:00', endTime: '17:00' }],
    timezone: 'Asia/Kolkata',
    industriesAdvised: ['it_services'],
    preferredTeamSizes: ['11_50'],
    preferredRevenueBands: ['1_10_cr'],
    employmentHistory: [{ id: 'role-1', title: 'Consultant', organization: 'Retail Growth Co', startDate: '2018-01', endDate: '2022-12', current: false }],
    educationHistory: [{ id: 'edu-1', qualification: 'mba', institution: 'Pune University', fieldOfStudy: 'Marketing', completionYear: '2012' }],
    certifications: [{ id: 'cert-1', name: 'Digital Marketing', issuer: 'Institute', issueYear: '2020' }],
    experience: 'Ten years of growing retail brands through marketing and sales.',
    expertise: ['marketing', 'sales'],
    industry: 'retail',
    feeBand: 'low',
    formats: ['online'],
    disclaimerAccepted: true,
    termsAccepted: true,
  };

  it('requires structured availability for a new professional profile', async () => {
    const token = await signInWithRole('professional');
    const res = await ctx.app.inject({
      method: 'PUT',
      url: '/me/profile',
      headers: bearer(token),
      payload: { ...proProfile, availabilityWindows: undefined },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ error: 'invalid_profile' });
  });

  it('saving an owner profile creates the first need once', async () => {
    const token = await signInWithRole('owner');
    await ctx.app.inject({ method: 'PUT', url: '/me/profile', headers: bearer(token), payload: ownerProfile });
    await ctx.app.inject({ method: 'PUT', url: '/me/profile', headers: bearer(token), payload: ownerProfile });
    const res = await ctx.app.inject({ method: 'GET', url: '/me/needs', headers: bearer(token) });
    expect(res.json().needs).toHaveLength(1);
    expect(res.json().needs[0]).toMatchObject({ title: 'Plan our first export order', timeline: 'Within the next 6 months', status: 'open' });
  });

  it('POST /me/needs adds a need for owners only and rejects a bad form', async () => {
    const owner = await signInWithRole('owner');
    const ok = await ctx.app.inject({
      method: 'POST',
      url: '/me/needs',
      headers: bearer(owner),
      payload: { title: 'Grow online sales', challenge: 'We sell in one shop and want an online store.', timeline: 'Within 3 months', expertise: ['marketing'], industry: 'retail', budgetBand: 'mid' },
    });
    expect(ok.statusCode).toBe(201);
    const bad = await ctx.app.inject({ method: 'POST', url: '/me/needs', headers: bearer(owner), payload: { title: 'x' } });
    expect(bad.statusCode).toBe(400);
    expect((await ctx.app.inject({ method: 'POST', url: '/me/needs', payload: {} })).statusCode).toBe(401);
  });

  it('shows auto-approved professionals in ranked matches without contact details', async () => {
    // New professional profiles are immediately visible unless a reviewer hides them.
    const { sessionToken: proToken, user: proUser } = await signIn(ctx.app);
    await ctx.app.inject({ method: 'POST', url: '/me/age', headers: bearer(proToken), payload: { dateOfBirth: '2000-01-02' } });
    await ctx.app.inject({ method: 'POST', url: '/me/role', headers: bearer(proToken), payload: { role: 'professional' } });
    await ctx.app.inject({ method: 'PUT', url: '/me/profile', headers: bearer(proToken), payload: proProfile });

    // A second Google account is needed for the owner, so build one directly.
    const ownerUser = await ctx.users.upsertFromGoogle({ sub: 'google-sub-2', email: 'owner@example.com', name: 'Owner' });
    await ctx.users.setDateOfBirth(ownerUser.id, '2000-01-02', true);
    await ctx.users.setRoleOnce(ownerUser.id, 'owner');
    const ownerToken = await issueSessionToken(ownerUser.id, SECRET);
    await ctx.app.inject({
      method: 'PUT',
      url: '/me/profile',
      headers: bearer(ownerToken),
      payload: { ...ownerProfile, needTitle: 'Grow online sales', challenge: 'We sell in one shop and want an online store.', needExpertise: ['marketing', 'sales'], supportBudgets: [{ expertise: 'marketing', budget: '5000_25000' }, { expertise: 'sales', budget: '5000_25000' }], preferredFormat: 'online' },
    });
    const needId = (await ctx.app.inject({ method: 'GET', url: '/me/needs', headers: bearer(ownerToken) })).json().needs[0].id;

    expect((await ctx.profiles.findByUserId(proUser.id))?.moderation).toBe('approved');
    const after = await ctx.app.inject({ method: 'GET', url: `/me/needs/${needId}/matches`, headers: bearer(ownerToken) });
    expect(after.statusCode).toBe(200);
    const [match] = after.json().matches;
    expect(match).toMatchObject({ id: proUser.id, name: 'Ravi Menon', score: 100, reasons: ['expertise', 'industry', 'budget', 'format', 'business_profile'] });
    expect(JSON.stringify(after.json())).not.toMatch(/example\.com/);

    // Another owner cannot read this need's matches.
    const otherUser = await ctx.users.upsertFromGoogle({ sub: 'google-sub-3', email: 'other@example.com', name: 'Other' });
    await ctx.users.setDateOfBirth(otherUser.id, '2000-01-02', true);
    await ctx.users.setRoleOnce(otherUser.id, 'owner');
    const other = await issueSessionToken(otherUser.id, SECRET);
    const denied = await ctx.app.inject({ method: 'GET', url: `/me/needs/${needId}/matches`, headers: bearer(other) });
    expect(denied.statusCode).toBe(404);
  });

  // Makes a signed-in user with a role without going through Google, for tests with two people.
  async function makeUser(sub: string, role: 'owner' | 'professional') {
    const user = await ctx.users.upsertFromGoogle({ sub, email: `${sub}@example.com`, name: sub });
    await ctx.users.setDateOfBirth(user.id, '2000-01-02', true);
    await ctx.users.setRoleOnce(user.id, role);
    return { id: user.id, token: await issueSessionToken(user.id, SECRET) };
  }

  // Sets up an approved professional and an owner with one open need.
  async function requestSetup() {
    const pro = await makeUser('pro-1', 'professional');
    await ctx.app.inject({ method: 'PUT', url: '/me/profile', headers: bearer(pro.token), payload: proProfile });
    ctx.profiles.approve(pro.id);
    const owner = await makeUser('owner-1', 'owner');
    await ctx.app.inject({ method: 'PUT', url: '/me/profile', headers: bearer(owner.token), payload: { ...ownerProfile, needExpertise: ['marketing'], supportBudgets: [{ expertise: 'marketing', budget: '5000_25000' }] } });
    const needId = (await ctx.app.inject({ method: 'GET', url: '/me/needs', headers: bearer(owner.token) })).json().needs[0].id as string;
    return { pro, owner, needId };
  }

  it('an owner sends a request, both sides see it, and a duplicate is refused', async () => {
    const { pro, owner, needId } = await requestSetup();
    const sent = await ctx.app.inject({ method: 'POST', url: '/me/requests', headers: bearer(owner.token), payload: { needId, professionalId: pro.id, startsAt: requestSlot(), note: 'Can we talk this week?' } });
    expect(sent.statusCode).toBe(201);
    expect(sent.json()).toMatchObject({ status: 'pending', professional: { name: 'Ravi Menon' } });

    const dup = await ctx.app.inject({ method: 'POST', url: '/me/requests', headers: bearer(owner.token), payload: { needId, professionalId: pro.id, startsAt: requestSlot() } });
    expect(dup.statusCode).toBe(409);

    const ownerList = (await ctx.app.inject({ method: 'GET', url: '/me/requests', headers: bearer(owner.token) })).json().requests;
    expect(ownerList).toHaveLength(1);
    expect(ownerList[0].consultation).toMatchObject({ durationMinutes: 60, timezone: 'Asia/Kolkata' });
    const proList = (await ctx.app.inject({ method: 'GET', url: '/me/requests', headers: bearer(pro.token) })).json();
    expect(proList.requests[0]).toMatchObject({
      note: 'Can we talk this week?',
      owner: { businessName: 'Sharma Textiles' },
      need: { title: 'Plan our first export order' },
      consultation: { durationMinutes: 60, timezone: 'Asia/Kolkata', availabilityWindows: [{ day: 'mon', startTime: '09:00', endTime: '17:00' }] },
    });
    expect(JSON.stringify(proList)).not.toMatch(/example\.com/);

    // The matches list now shows the request status.
    const matches = (await ctx.app.inject({ method: 'GET', url: `/me/needs/${needId}/matches`, headers: bearer(owner.token) })).json().matches;
    expect(matches[0].requestStatus).toBe('pending');
  });

  it('concurrent request retries produce one active request', async () => {
    const { pro, owner, needId } = await requestSetup();
    const send = () => ctx.app.inject({ method: 'POST', url: '/me/requests', headers: bearer(owner.token), payload: { needId, professionalId: pro.id, startsAt: requestSlot() } });
    const results = await Promise.all([send(), send()]);
    expect(results.map((result) => result.statusCode).sort()).toEqual([201, 409]);
    expect(await ctx.requests.listByOwner(owner.id)).toHaveLength(1);
  });

  it('only owners can send, and only to approved professionals about their own open needs', async () => {
    const { pro, owner, needId } = await requestSetup();
    const asPro = await ctx.app.inject({ method: 'POST', url: '/me/requests', headers: bearer(pro.token), payload: { needId, professionalId: pro.id, startsAt: requestSlot() } });
    expect(asPro.statusCode).toBe(403);
    const stranger = await makeUser('owner-2', 'owner');
    const notMine = await ctx.app.inject({ method: 'POST', url: '/me/requests', headers: bearer(stranger.token), payload: { needId, professionalId: pro.id, startsAt: requestSlot() } });
    expect(notMine.statusCode).toBe(404);
    const ghost = await ctx.app.inject({ method: 'POST', url: '/me/requests', headers: bearer(owner.token), payload: { needId, professionalId: 'nobody', startsAt: requestSlot() } });
    expect(ghost.statusCode).toBe(404);
  });

  it('the professional accepts, the owner cannot, and outsiders cannot see the request', async () => {
    const { pro, owner, needId } = await requestSetup();
    const id = (await ctx.app.inject({ method: 'POST', url: '/me/requests', headers: bearer(owner.token), payload: { needId, professionalId: pro.id, startsAt: requestSlot() } })).json().id as string;
    const url = `/me/requests/${id}/action`;

    const byOwner = await ctx.app.inject({ method: 'POST', url, headers: bearer(owner.token), payload: { action: 'accept' } });
    expect(byOwner.statusCode).toBe(403);
    const outsider = await makeUser('pro-2', 'professional');
    expect((await ctx.app.inject({ method: 'POST', url, headers: bearer(outsider.token), payload: { action: 'accept' } })).statusCode).toBe(404);

    const accepted = await ctx.app.inject({ method: 'POST', url, headers: bearer(pro.token), payload: { action: 'accept' } });
    expect(accepted.statusCode).toBe(200);
    expect(accepted.json().status).toBe('accepted');

    // An accepted request cannot be declined, but either side may cancel it.
    expect((await ctx.app.inject({ method: 'POST', url, headers: bearer(pro.token), payload: { action: 'decline' } })).statusCode).toBe(409);
    const cancelled = await ctx.app.inject({ method: 'POST', url, headers: bearer(owner.token), payload: { action: 'cancel' } });
    expect(cancelled.json().status).toBe('cancelled');
  });

  it('keeps checkout test-only, prices orders on the server, and confirms only captured Razorpay payments', async () => {
    await ctx.app.close();
    ctx = makeApp({ testPayments: true });
    const { pro, owner, needId } = await requestSetup();
    const requestId = (await ctx.app.inject({ method: 'POST', url: '/me/requests', headers: bearer(owner.token), payload: { needId, professionalId: pro.id, startsAt: requestSlot() } })).json().id as string;
    const orderUrl = `/me/requests/${requestId}/payment-order`;
    expect((await ctx.app.inject({ method: 'POST', url: orderUrl, headers: bearer(owner.token), payload: { amount: 999999 } })).statusCode).toBe(409);
    await ctx.app.inject({ method: 'POST', url: `/me/requests/${requestId}/action`, headers: bearer(pro.token), payload: { action: 'accept' } });

    const order = await ctx.app.inject({ method: 'POST', url: orderUrl, headers: bearer(owner.token), payload: { amount: 999999 } });
    expect(order.statusCode).toBe(201);
    expect(order.json()).toMatchObject({ keyId: 'rzp_test_example', orderId: 'order_test_123', amount: 100, currency: 'INR' });
    expect((await ctx.app.inject({ method: 'POST', url: orderUrl, headers: bearer(pro.token), payload: {} })).statusCode).toBe(403);
    expect((await ctx.app.inject({ method: 'POST', url: `/me/requests/${requestId}/action`, headers: bearer(owner.token), payload: { action: 'complete' } })).json()).toEqual({ error: 'payment_required' });

    const verifyUrl = `/me/requests/${requestId}/payment-verify`;
    const payload = { razorpay_order_id: 'order_test_123', razorpay_payment_id: 'pay_test_123', razorpay_signature: '0'.repeat(64) };
    expect((await ctx.app.inject({ method: 'POST', url: verifyUrl, headers: bearer(owner.token), payload })).statusCode).toBe(400);
    const gateway = ctx.razorpayGateway!;
    gateway.captured = true;
    const verified = await ctx.app.inject({ method: 'POST', url: verifyUrl, headers: bearer(owner.token), payload: { ...payload, razorpay_signature: 'a'.repeat(64) } });
    expect(verified.statusCode).toBe(200);
    expect(verified.json().paymentStatus).toBe('paid');
    const proRequests = (await ctx.app.inject({ method: 'GET', url: '/me/requests', headers: bearer(pro.token) })).json().requests;
    expect(proRequests[0].payment.status).toBe('paid');
    const notifications = (await ctx.app.inject({ method: 'GET', url: '/me/notifications', headers: bearer(pro.token) })).json().notifications;
    expect(notifications[0].type).toBe('payment_confirmed');
    expect((await ctx.app.inject({ method: 'POST', url: `/me/requests/${requestId}/action`, headers: bearer(owner.token), payload: { action: 'cancel' } })).json()).toEqual({ error: 'refund_required' });
  });

  it('participants can exchange messages on an accepted request and unread state clears on read', async () => {
    const owner = await makeUser('chat-owner', 'owner');
    const pro = await makeUser('chat-professional', 'professional');
    const request = await ctx.requests.create({ needId: 'demo-need', ownerId: owner.id, professionalId: pro.id, requestedSchedule: { startsAt: new Date(requestSlot()), durationMinutes: 60 } });
    await ctx.requests.setStatus(request.id, 'accepted');
    const requestId = request.id;
    const threadUrl = `/me/requests/${requestId}/messages`;

    expect((await ctx.app.inject({ method: 'GET', url: '/me/conversations', headers: bearer(owner.token) })).json().conversations).toHaveLength(1);
    const first = await ctx.app.inject({ method: 'POST', url: threadUrl, headers: bearer(owner.token), payload: { body: '  Hello Ravi, can we discuss the export plan?  ' } });
    expect(first.statusCode).toBe(201);
    expect(first.json()).toMatchObject({ body: 'Hello Ravi, can we discuss the export plan?', senderId: owner.id, readAt: null });

    const proList = await ctx.app.inject({ method: 'GET', url: '/me/conversations', headers: bearer(pro.token) });
    expect(proList.json().conversations[0]).toMatchObject({ unread: 1, latestMessage: { body: 'Hello Ravi, can we discuss the export plan?' } });
    const outsider = await makeUser('pro-unauthorized', 'professional');
    expect((await ctx.app.inject({ method: 'GET', url: threadUrl, headers: bearer(outsider.token) })).statusCode).toBe(404);

    const proThread = await ctx.app.inject({ method: 'GET', url: threadUrl, headers: bearer(pro.token) });
    expect(proThread.statusCode).toBe(200);
    expect(proThread.json().messages[0].readAt).not.toBeNull();
    const reply = await ctx.app.inject({ method: 'POST', url: threadUrl, headers: bearer(pro.token), payload: { body: 'Yes, happy to help. Please share your priorities.' } });
    expect(reply.statusCode).toBe(201);
    const ownerList = await ctx.app.inject({ method: 'GET', url: '/me/conversations', headers: bearer(owner.token) });
    expect(ownerList.json().conversations[0]).toMatchObject({ unread: 1, latestMessage: { senderId: pro.id } });
    expect((await ctx.app.inject({ method: 'POST', url: threadUrl, headers: bearer(owner.token), payload: { body: '   ' } })).statusCode).toBe(400);
    for (const blocked of ['My phone is 9876543210', 'one two three four five', 'write me at ravi@example.com', 'my handle is @ravi']) {
      const rejected = await ctx.app.inject({ method: 'POST', url: threadUrl, headers: bearer(owner.token), payload: { body: blocked } });
      expect(rejected.statusCode).toBe(400);
      expect(rejected.json()).toEqual({ error: 'contact_info_not_allowed' });
    }
    expect(await ctx.messages.listForRequest(requestId)).toHaveLength(2);
  });

  it('a declined request lets the owner send a fresh one', async () => {
    const { pro, owner, needId } = await requestSetup();
    const first = (await ctx.app.inject({ method: 'POST', url: '/me/requests', headers: bearer(owner.token), payload: { needId, professionalId: pro.id, startsAt: requestSlot() } })).json().id as string;
    await ctx.app.inject({ method: 'POST', url: `/me/requests/${first}/action`, headers: bearer(pro.token), payload: { action: 'decline' } });
    const again = await ctx.app.inject({ method: 'POST', url: '/me/requests', headers: bearer(owner.token), payload: { needId, professionalId: pro.id, startsAt: requestSlot() } });
    expect(again.statusCode).toBe(201);
  });

  it('GET /me/consents shows the latest choice, and optional choices can be changed later', async () => {
    const token = await signInWithRole('owner');
    const first = await ctx.app.inject({ method: 'GET', url: '/me/consents', headers: bearer(token) });
    expect(first.json().choices).toEqual({ matching: null, contact_sharing: null, notifications: null, terms: null });

    await ctx.app.inject({ method: 'POST', url: '/me/consents', headers: bearer(token), payload: { consents: [{ type: 'terms', granted: true }, { type: 'matching', granted: true }] } });
    // Later changes do not need to repeat the terms.
    const change = await ctx.app.inject({ method: 'POST', url: '/me/consents', headers: bearer(token), payload: { consents: [{ type: 'matching', granted: false }] } });
    expect(change.statusCode).toBe(200);
    const now = await ctx.app.inject({ method: 'GET', url: '/me/consents', headers: bearer(token) });
    expect(now.json().choices).toMatchObject({ matching: false, terms: true });

    // Terms cannot be withdrawn this way.
    const withdraw = await ctx.app.inject({ method: 'POST', url: '/me/consents', headers: bearer(token), payload: { consents: [{ type: 'terms', granted: false }] } });
    expect(withdraw.statusCode).toBe(400);
  });

  it('a professional who turns off match suggestions disappears from matches', async () => {
    const { pro, owner, needId } = await requestSetup();
    const url = `/me/needs/${needId}/matches`;
    expect((await ctx.app.inject({ method: 'GET', url, headers: bearer(owner.token) })).json().matches).toHaveLength(1);
    await ctx.app.inject({ method: 'POST', url: '/me/consents', headers: bearer(pro.token), payload: { consents: [{ type: 'terms', granted: true }, { type: 'matching', granted: false }] } });
    expect((await ctx.app.inject({ method: 'GET', url, headers: bearer(owner.token) })).json().matches).toHaveLength(0);
  });

  it('a professional who opts out cannot be opened or saved and is removed from saved lists', async () => {
    const { pro, owner } = await requestSetup();
    const ownerAuth = { headers: bearer(owner.token) };
    const savedUrl = `/me/saved/${pro.id}`;

    expect((await ctx.app.inject({ method: 'PUT', url: savedUrl, ...ownerAuth })).statusCode).toBe(204);
    expect((await ctx.app.inject({ method: 'GET', url: '/me/professionals?saved=true', ...ownerAuth })).json().professionals).toHaveLength(1);

    const optedOut = await ctx.app.inject({
      method: 'POST',
      url: '/me/consents',
      headers: bearer(pro.token),
      payload: { consents: [{ type: 'terms', granted: true }, { type: 'matching', granted: false }] },
    });
    expect(optedOut.statusCode).toBe(200);
    expect((await ctx.app.inject({ method: 'GET', url: `/me/professionals/${pro.id}`, ...ownerAuth })).statusCode).toBe(404);
    expect((await ctx.app.inject({ method: 'PUT', url: savedUrl, ...ownerAuth })).statusCode).toBe(404);
    expect((await ctx.app.inject({ method: 'GET', url: '/me/professionals?saved=true', ...ownerAuth })).json().professionals).toHaveLength(0);
    expect((await ctx.app.inject({ method: 'GET', url: '/me/export', ...ownerAuth })).json().savedProfessionals).toEqual([]);
  });

  it('GET /me/export returns the person\'s own data only', async () => {
    const { pro, owner } = await requestSetup();
    const res = await ctx.app.inject({ method: 'GET', url: '/me/export', headers: bearer(owner.token) });
    expect(res.statusCode).toBe(200);
    const data = res.json();
    expect(data.account.id).toBe(owner.id);
    expect(data.profile.data.businessName).toBe('Sharma Textiles');
    expect(data.needs).toHaveLength(1);
    expect(JSON.stringify(data)).not.toContain(pro.id);
    expect((await ctx.app.inject({ method: 'GET', url: '/me/export' })).statusCode).toBe(401);
  });

  it('DELETE /me removes the account, its profile, needs and requests, and the token stops working', async () => {
    const { pro, owner, needId } = await requestSetup();
    await ctx.app.inject({ method: 'POST', url: '/me/requests', headers: bearer(owner.token), payload: { needId, professionalId: pro.id, startsAt: requestSlot() } });
    const del = await ctx.app.inject({ method: 'DELETE', url: '/me', headers: bearer(owner.token) });
    expect(del.statusCode).toBe(204);
    expect((await ctx.app.inject({ method: 'GET', url: '/me', headers: bearer(owner.token) })).statusCode).toBe(401);
    // The professional no longer has the request, and the other person's data is untouched.
    expect((await ctx.app.inject({ method: 'GET', url: '/me/requests', headers: bearer(pro.token) })).json().requests).toHaveLength(0);
    expect((await ctx.app.inject({ method: 'GET', url: '/me/profile', headers: bearer(pro.token) })).statusCode).toBe(200);
  });

  it('GET /me/opportunities lists fitting open needs for professionals only', async () => {
    const { pro, owner } = await requestSetup();
    const feed = await ctx.app.inject({ method: 'GET', url: '/me/opportunities', headers: bearer(pro.token) });
    expect(feed.statusCode).toBe(200);
    expect(feed.json().opportunities[0]).toMatchObject({ title: 'Plan our first export order', business: { name: 'Sharma Textiles' } });
    expect(JSON.stringify(feed.json())).not.toMatch(/example\.com/);
    expect((await ctx.app.inject({ method: 'GET', url: '/me/opportunities', headers: bearer(owner.token) })).statusCode).toBe(403);
  });

  it('GET /me/opportunities/:needId returns safe P8 details only to an eligible professional for an open need', async () => {
    const { pro, owner, needId } = await requestSetup();
    const url = `/me/opportunities/${needId}`;
    const detail = await ctx.app.inject({ method: 'GET', url, headers: bearer(pro.token) });
    expect(detail.statusCode).toBe(200);
    expect(detail.json().opportunity).toMatchObject({
      id: needId,
      title: 'Plan our first export order',
      timeline: 'Within the next 6 months',
      business: { name: 'Sharma Textiles', industry: 'retail', city: 'Surat', teamSize: '11_50' },
      score: expect.any(Number),
      reasons: expect.any(Array),
    });
    expect(JSON.stringify(detail.json())).not.toMatch(/Asha Sharma|phone|linkedin|example\.com|DOB/i);
    expect((await ctx.app.inject({ method: 'GET', url, headers: bearer(owner.token) })).statusCode).toBe(403);
    expect((await ctx.app.inject({ method: 'GET', url })).statusCode).toBe(401);

    const unmatched = await makeUser('unmatched-pro', 'professional');
    await ctx.app.inject({ method: 'PUT', url: '/me/profile', headers: bearer(unmatched.token), payload: { ...proProfile, expertise: ['legal'], industriesAdvised: [] } });
    expect((await ctx.app.inject({ method: 'GET', url, headers: bearer(unmatched.token) })).statusCode).toBe(404);

    await ctx.app.inject({ method: 'POST', url: `/me/needs/${needId}/close`, headers: bearer(owner.token), payload: {} });
    expect((await ctx.app.inject({ method: 'GET', url, headers: bearer(pro.token) })).statusCode).toBe(404);
  });

  it('lets a professional send one proposal and opens chat only after the owner accepts it', async () => {
    const { pro, owner, needId } = await requestSetup();
    const stranger = await makeUser('other-interest-owner', 'owner');
    const url = `/me/opportunities/${needId}/interest`;
    const send = (token: string) => ctx.app.inject({
      method: 'POST', url, headers: bearer(token), payload: { note: 'I can help with export planning.', proposedFeePaise: 250000 },
    });
    const list = (token: string) => ctx.app.inject({ method: 'GET', url: '/me/opportunity-interests', headers: bearer(token) });
    expect((await list(owner.token)).json()).toEqual({ interests: [] });
    const detail = await ctx.app.inject({ method: 'GET', url: `/me/opportunities/${needId}`, headers: bearer(pro.token) });
    expect(detail.json().opportunity.interest).toBeNull();
    expect((await send(owner.token)).statusCode).toBe(403);
    const sent = await send(pro.token);
    expect(sent.statusCode).toBe(201);
    const { interest } = sent.json();
    expect(interest).toMatchObject({ kind: 'interest', status: 'pending', scheduledAt: null, proposedFeePaise: 250000 });
    expect((await send(pro.token)).json().interest.id).toBe(interest.id);
    expect((await list(owner.token)).json().interests).toMatchObject([{ id: interest.id, status: 'pending' }]);
    expect((await list(pro.token)).json().interests).toMatchObject([{ id: interest.id, status: 'pending' }]);
    expect((await list(stranger.token)).json().interests).toEqual([]);
    const messages = `/me/requests/${interest.id}/messages`;
    expect((await ctx.app.inject({ method: 'GET', url: messages, headers: bearer(pro.token) })).statusCode).toBe(409);
    const response = (token: string, action: string) => ctx.app.inject({
      method: 'POST', url: `/me/opportunity-interests/${interest.id}/action`, headers: bearer(token), payload: { action },
    });
    expect((await response(pro.token, 'accept')).statusCode).toBe(403);
    expect((await response(stranger.token, 'accept')).statusCode).toBe(404);
    expect((await response(owner.token, 'accept')).json().interest.status).toBe('accepted');
    expect((await response(owner.token, 'accept')).statusCode).toBe(200);
    expect((await response(owner.token, 'decline')).statusCode).toBe(409);
    expect((await ctx.app.inject({ method: 'GET', url: messages, headers: bearer(stranger.token) })).statusCode).toBe(404);
    expect((await ctx.app.inject({ method: 'POST', url: messages, headers: bearer(pro.token), payload: { body: 'Happy to discuss your plans.' } })).statusCode).toBe(201);
    const conversation = await ctx.app.inject({ method: 'GET', url: '/me/conversations', headers: bearer(owner.token) });
    expect(conversation.json().conversations[0].request).toMatchObject({ id: interest.id, kind: 'interest', status: 'accepted' });
    const consultations = await ctx.app.inject({ method: 'GET', url: '/me/requests', headers: bearer(owner.token) });
    expect(consultations.json().requests).toEqual([]);
    const notifications = await ctx.app.inject({ method: 'GET', url: '/me/notifications', headers: bearer(owner.token) });
    expect(notifications.json().notifications.filter((row: { type: string }) => row.type === 'interest_received')).toHaveLength(1);
  });

  it('limits consultation ratings and contact email to the eligible participants', async () => {
    const { pro, owner, needId } = await requestSetup();
    const outsider = await makeUser('feedback-outsider', 'professional');
    const creation = await ctx.app.inject({
      method: 'POST', url: '/me/requests', headers: bearer(owner.token),
      payload: { needId, professionalId: pro.id, startsAt: requestSlot() },
    });
    expect(creation.statusCode).toBe(201);
    const id = creation.json().id;
    const email = (token: string) => ctx.app.inject({ method: 'GET', url: `/me/requests/${id}/contact-email`, headers: bearer(token) });
    const rate = (token: string, stars: number) => ctx.app.inject({
      method: 'POST', url: `/me/requests/${id}/rating`, headers: bearer(token), payload: { stars },
    });
    expect((await email(owner.token)).statusCode).toBe(409);
    expect((await rate(owner.token, 5)).statusCode).toBe(409);
    expect((await rate(outsider.token, 5)).statusCode).toBe(404);
    await ctx.requests.setStatus(id, 'accepted');
    expect((await email(owner.token)).statusCode).toBe(403);
    await ctx.app.inject({
      method: 'POST', url: '/me/consents', headers: bearer(pro.token),
      payload: { consents: [{ type: 'terms', granted: true }, { type: 'contact_sharing', granted: true }] },
    });
    expect((await email(owner.token)).json()).toMatchObject({ email: expect.stringContaining('@') });
    expect((await email(outsider.token)).statusCode).toBe(404);
    await ctx.app.inject({
      method: 'POST', url: '/me/consents', headers: bearer(pro.token),
      payload: { consents: [{ type: 'contact_sharing', granted: false }] },
    });
    expect((await email(owner.token)).statusCode).toBe(403);
    await ctx.requests.setStatus(id, 'completed');
    expect((await rate(owner.token, 5)).json().rating.stars).toBe(5);
    expect((await rate(owner.token, 1)).json().rating.stars).toBe(5);
    expect((await rate(pro.token, 4)).json().rating.stars).toBe(4);
  });

  it('owners can retrieve, update, and close only their own open needs', async () => {
    const { pro, owner, needId } = await requestSetup();
    const url = `/me/needs/${needId}`;
    const own = await ctx.app.inject({ method: 'GET', url, headers: bearer(owner.token) });
    expect(own.statusCode).toBe(200);
    expect(own.json()).toMatchObject({ id: needId, timeline: 'Within the next 6 months' });
    expect((await ctx.app.inject({ method: 'GET', url, headers: bearer(pro.token) })).statusCode).toBe(403);
    expect((await ctx.app.inject({ method: 'GET', url })).statusCode).toBe(401);

    const update = await ctx.app.inject({
      method: 'PUT',
      url,
      headers: bearer(owner.token),
      payload: { title: 'Plan our export launch', challenge: 'We need help planning the first fabric export.', timeline: 'Within 3 months', goals: 'Reach the first overseas distributor.', expertise: ['international'], industry: 'retail', budgetBand: 'mid' },
    });
    expect(update.statusCode).toBe(200);
    expect(update.json()).toMatchObject({ title: 'Plan our export launch', timeline: 'Within 3 months' });
    expect((await ctx.app.inject({ method: 'PUT', url, headers: bearer(owner.token), payload: { title: 'x' } })).statusCode).toBe(400);

    const other = await makeUser('other-need-owner', 'owner');
    expect((await ctx.app.inject({ method: 'GET', url, headers: bearer(other.token) })).statusCode).toBe(404);
    expect((await ctx.app.inject({ method: 'PUT', url, headers: bearer(other.token), payload: update.json() })).statusCode).toBe(404);

    const close = await ctx.app.inject({ method: 'POST', url: `${url}/close`, headers: bearer(owner.token), payload: {} });
    expect(close.statusCode).toBe(200);
    expect(close.json()).toMatchObject({ id: needId, status: 'closed' });
    expect((await ctx.app.inject({ method: 'PUT', url, headers: bearer(owner.token), payload: update.json() })).statusCode).toBe(404);
    expect((await ctx.app.inject({ method: 'POST', url: `${url}/close`, headers: bearer(other.token), payload: {} })).statusCode).toBe(404);
  });

  it('GET /me/professionals searches, filters and ranks, and lists people who do not fit below those who do', async () => {
    const { pro, owner } = await requestSetup();
    const get = async (qs: string) => (await ctx.app.inject({ method: 'GET', url: `/me/professionals${qs}`, headers: bearer(owner.token) })).json().professionals as { name: string; score: number }[];

    expect((await get(''))[0]).toMatchObject({ id: pro.id, name: 'Ravi Menon' });
    expect(await get('?q=ravi')).toHaveLength(1);
    expect(await get('?q=bengaluru')).toHaveLength(1);
    expect(await get('?q=nobody')).toHaveLength(0);
    expect(await get('?expertise=legal')).toHaveLength(0);
    expect(await get('?industry=retail&format=online')).toHaveLength(1);
    expect(await get('?industry=it_services')).toHaveLength(1);
    expect(await get('?format=phone')).toHaveLength(0);
    expect(await get('?availability=configured')).toHaveLength(1);

    // A second professional with no matching expertise still shows, after the good fit.
    const other = await makeUser('pro-3', 'professional');
    await ctx.app.inject({ method: 'PUT', url: '/me/profile', headers: bearer(other.token), payload: { ...proProfile, name: 'Zed Legal', expertise: ['legal'] } });
    ctx.profiles.approve(other.id);
    const all = await get('');
    expect(all.map((p) => p.name)).toEqual(['Ravi Menon', 'Zed Legal']);
    expect(all[1]!.score).toBe(0);

    expect((await ctx.app.inject({ method: 'GET', url: '/me/professionals?expertise=bogus', headers: bearer(owner.token) })).statusCode).toBe(400);
    expect((await ctx.app.inject({ method: 'GET', url: '/me/professionals', headers: bearer(pro.token) })).statusCode).toBe(403);
  });

  it('GET /me/professionals/:id opens an approved profile for owners, without contact details', async () => {
    const { pro, owner } = await requestSetup();
    const res = await ctx.app.inject({ method: 'GET', url: `/me/professionals/${pro.id}`, headers: bearer(owner.token) });
    expect(res.statusCode).toBe(200);
    expect(res.json().professional).toMatchObject({ id: pro.id, name: 'Ravi Menon' });
    expect(res.json().professional).toMatchObject({
      durationMinutes: 60,
      industriesAdvised: ['it_services'],
      timezone: 'Asia/Kolkata',
      availabilityWindows: [{ day: 'mon', startTime: '09:00', endTime: '17:00' }],
      employmentHistory: [{ id: 'role-1', title: 'Consultant', organization: 'Retail Growth Co', startDate: '2018-01', endDate: '2022-12', current: false }],
      educationHistory: [{ id: 'edu-1', qualification: 'mba', institution: 'Pune University', fieldOfStudy: 'Marketing', completionYear: '2012' }],
      certifications: [{ id: 'cert-1', name: 'Digital Marketing', issuer: 'Institute', issueYear: '2020' }],
    });
    expect(Array.isArray(res.json().needs)).toBe(true);
    expect(JSON.stringify(res.json())).not.toMatch(/phone|linkedin|example\.com/i);

    // Not found for a person who is not an approved professional, and closed to professionals.
    expect((await ctx.app.inject({ method: 'GET', url: `/me/professionals/${owner.id}`, headers: bearer(owner.token) })).statusCode).toBe(404);
    expect((await ctx.app.inject({ method: 'GET', url: `/me/professionals/${pro.id}`, headers: bearer(pro.token) })).statusCode).toBe(403);
  });

  it('owners can save and unsave approved professionals, and filter the search to saved ones', async () => {
    const { pro, owner } = await requestSetup();
    const auth = { headers: bearer(owner.token) };
    const list = async (qs = '') => (await ctx.app.inject({ method: 'GET', url: `/me/professionals${qs}`, ...auth })).json().professionals as { id: string; saved: boolean }[];

    expect((await list())[0]).toMatchObject({ id: pro.id, saved: false });
    expect(await list('?saved=true')).toHaveLength(0);

    expect((await ctx.app.inject({ method: 'PUT', url: `/me/saved/${pro.id}`, ...auth })).statusCode).toBe(204);
    expect((await ctx.app.inject({ method: 'PUT', url: `/me/saved/${pro.id}`, ...auth })).statusCode).toBe(204); // saving twice is fine
    expect((await list())[0]).toMatchObject({ id: pro.id, saved: true });
    expect(await list('?saved=true')).toHaveLength(1);
    expect((await ctx.app.inject({ method: 'GET', url: `/me/professionals/${pro.id}`, ...auth })).json().saved).toBe(true);

    expect((await ctx.app.inject({ method: 'DELETE', url: `/me/saved/${pro.id}`, ...auth })).statusCode).toBe(204);
    expect(await list('?saved=true')).toHaveLength(0);

    // Only owners can save, and only real approved professionals.
    expect((await ctx.app.inject({ method: 'PUT', url: `/me/saved/${pro.id}`, headers: bearer(pro.token) })).statusCode).toBe(403);
    expect((await ctx.app.inject({ method: 'PUT', url: `/me/saved/${owner.id}`, ...auth })).statusCode).toBe(404);
  });

  it('the opportunity feed can be searched and filtered', async () => {
    const { pro } = await requestSetup();
    const get = async (qs: string) => (await ctx.app.inject({ method: 'GET', url: `/me/opportunities${qs}`, headers: bearer(pro.token) })).json().opportunities as unknown[];
    expect(await get('')).toHaveLength(1);
    expect(await get('?q=export')).toHaveLength(1);
    expect(await get('?q=zzz')).toHaveLength(0);
    expect(await get('?industry=healthcare')).toHaveLength(0);
  });

  it('syncs professional shortlists and filters/paginates opportunities on the server', async () => {
    const { pro, owner, needId } = await requestSetup();
    // Opting out hides this professional from owner matching; it must not block
    // their own opportunity feed or saving opportunities from it.
    await ctx.app.inject({ method: 'POST', url: '/me/consents', headers: bearer(pro.token), payload: { consents: [{ type: 'matching', granted: false }] } });
    await ctx.app.inject({ method: 'POST', url: '/me/needs', headers: bearer(owner.token), payload: { title: 'Plan a second export channel', challenge: 'We need a second route to overseas buyers.', timeline: 'Within 6 months', expertise: ['marketing'], industry: 'textiles', budgetBand: 'mid', format: 'online' } });
    const saved = await ctx.app.inject({ method: 'PUT', url: `/me/opportunity-shortlist/${needId}`, headers: bearer(pro.token) });
    expect(saved.statusCode).toBe(204);
    expect((await ctx.app.inject({ method: 'GET', url: '/me/opportunity-shortlist', headers: bearer(pro.token) })).json().ids).toContain(needId);
    const firstPage = await ctx.app.inject({ method: 'GET', url: '/me/opportunities?limit=1', headers: bearer(pro.token) });
    expect(firstPage.json().opportunities).toHaveLength(1);
    expect(firstPage.json().total).toBe(2);
    expect(firstPage.json().nextCursor).toBe('1');
    const shortlisted = await ctx.app.inject({ method: 'GET', url: '/me/opportunities?shortlisted=true', headers: bearer(pro.token) });
    expect(shortlisted.json().opportunities.map((item: { id: string }) => item.id)).toEqual([needId]);
    expect((await ctx.app.inject({ method: 'DELETE', url: `/me/opportunity-shortlist/${needId}`, headers: bearer(pro.token) })).statusCode).toBe(204);
    expect((await ctx.app.inject({ method: 'GET', url: '/me/opportunity-shortlist', headers: bearer(pro.token) })).json().ids).not.toContain(needId);
  });

  it('accepting the same requested slot twice reserves it for only one owner request', async () => {
    const { pro, owner, needId } = await requestSetup();
    const secondNeedResponse = await ctx.app.inject({ method: 'POST', url: '/me/needs', headers: bearer(owner.token), payload: { title: 'Improve export pricing', challenge: 'We need to improve how we price and sell to buyers.', timeline: 'Within 6 months', expertise: ['marketing'], industry: 'textiles', budgetBand: 'mid', format: 'online' } });
    const secondNeedId = secondNeedResponse.json().id as string;
    const create = (targetNeed: string) => ctx.app.inject({ method: 'POST', url: '/me/requests', headers: bearer(owner.token), payload: { needId: targetNeed, professionalId: pro.id, startsAt: requestSlot() } });
    const first = await create(needId);
    const second = await create(secondNeedId);
    expect(first.statusCode).toBe(201);
    expect(first.json().requestedSchedule.startsAt).toBe(requestSlot());
    expect(second.statusCode).toBe(201);
    const accept = (id: string) => ctx.app.inject({ method: 'POST', url: `/me/requests/${id}/action`, headers: bearer(pro.token), payload: { action: 'accept' } });
    const accepted = await accept(first.json().id);
    const collision = await accept(second.json().id);
    expect(accepted.statusCode).toBe(200);
    expect(accepted.json().scheduledAt).toBe(requestSlot());
    expect(collision.statusCode).toBe(409);
    expect(collision.json()).toEqual({ error: 'slot_unavailable' });
  });

  it('requests create notifications for the other person, which can be read and marked read', async () => {
    const { pro, owner, needId } = await requestSetup();
    const sent = await ctx.app.inject({ method: 'POST', url: '/me/requests', headers: bearer(owner.token), payload: { needId, professionalId: pro.id, startsAt: requestSlot() } });
    const requestId = sent.json().id as string;

    // The professional is told about the request; the owner has nothing yet.
    const proList = (await ctx.app.inject({ method: 'GET', url: '/me/notifications', headers: bearer(pro.token) })).json();
    expect(proList.unread).toBe(1);
    expect(proList.notifications[0]).toMatchObject({ type: 'request_received', actorName: 'Asha Sharma', needTitle: 'Plan our first export order' });
    expect((await ctx.app.inject({ method: 'GET', url: '/me/notifications/unread', headers: bearer(owner.token) })).json()).toEqual({ unread: 0 });

    // The professional accepts, so the owner is told.
    await ctx.app.inject({ method: 'POST', url: `/me/requests/${requestId}/action`, headers: bearer(pro.token), payload: { action: 'accept' } });
    const ownerList = (await ctx.app.inject({ method: 'GET', url: '/me/notifications', headers: bearer(owner.token) })).json();
    expect(ownerList.notifications[0]).toMatchObject({ type: 'request_accepted', actorName: 'Ravi Menon' });

    // Opening the list marks everything read.
    await ctx.app.inject({ method: 'POST', url: '/me/notifications/read', headers: bearer(pro.token) });
    expect((await ctx.app.inject({ method: 'GET', url: '/me/notifications/unread', headers: bearer(pro.token) })).json()).toEqual({ unread: 0 });
    expect((await ctx.app.inject({ method: 'GET', url: '/me/notifications' })).statusCode).toBe(401);
  });

  it('either person can schedule an accepted consultation, and completing waits for the start time', async () => {
    const { pro, owner, needId } = await requestSetup();
    const id = (await ctx.app.inject({ method: 'POST', url: '/me/requests', headers: bearer(owner.token), payload: { needId, professionalId: pro.id, startsAt: requestSlot() } })).json().id as string;
    const schedule = (token: string, startsAt: string) => ctx.app.inject({ method: 'POST', url: `/me/requests/${id}/schedule`, headers: bearer(token), payload: { startsAt } });
    const windows = [{ day: 'mon' as const, startTime: '09:00', endTime: '17:00' }];
    const dateKey = datesWithAvailability(new Date(), 'Asia/Kolkata', 60, windows, 90)[0]!;
    const inTwoDays = slotsForDate(dateKey, 'Asia/Kolkata', 60, windows)[0]!.startsAt;
    const outsideAvailability = zonedTimeToIso(dateKey, '18:00', 'Asia/Kolkata')!;

    // Not accepted yet.
    expect((await schedule(owner.token, inTwoDays)).statusCode).toBe(409);
    await ctx.app.inject({ method: 'POST', url: `/me/requests/${id}/action`, headers: bearer(pro.token), payload: { action: 'accept' } });

    // Bad times and outsiders are refused.
    expect((await schedule(owner.token, new Date(Date.now() - 3600 * 1000).toISOString())).statusCode).toBe(400);
    expect((await schedule(owner.token, new Date(Date.now() + 200 * 24 * 3600 * 1000).toISOString())).statusCode).toBe(400);
    expect((await schedule(owner.token, outsideAvailability)).statusCode).toBe(400);
    const outsider = await makeUser('owner-9', 'owner');
    expect((await schedule(outsider.token, inTwoDays)).statusCode).toBe(404);

    // The owner sets a time and the professional is told.
    const ok = await schedule(owner.token, inTwoDays);
    expect(ok.statusCode).toBe(200);
    expect(ok.json().scheduledAt).toBe(inTwoDays);
    const types = (await ctx.app.inject({ method: 'GET', url: '/me/notifications', headers: bearer(pro.token) })).json().notifications.map((n: { type: string }) => n.type);
    expect(types).toContain('consultation_scheduled');

    // A changed time stays proposed until the other participant explicitly confirms it.
    const proposedTime = slotsForDate(dateKey, 'Asia/Kolkata', 60, windows)[1]!.startsAt;
    const proposed = await schedule(owner.token, proposedTime);
    expect(proposed.statusCode).toBe(200);
    expect(proposed.json().scheduledAt).toBe(inTwoDays);
    const proposalId = proposed.json().pendingSchedule.id;
    const confirm = (token: string) => ctx.app.inject({ method: 'POST', url: `/me/requests/${id}/schedule`, headers: bearer(token), payload: { startsAt: proposedTime, proposalId } });
    expect((await confirm(owner.token)).statusCode).toBe(409);
    const confirmed = await confirm(pro.token);
    expect(confirmed.statusCode).toBe(200);
    expect(confirmed.json().scheduledAt).toBe(proposedTime);
    expect(confirmed.json().pendingSchedule).toBeNull();
    expect((await confirm(pro.token)).statusCode).toBe(409);

    // It cannot be completed before it starts.
    const early = await ctx.app.inject({ method: 'POST', url: `/me/requests/${id}/action`, headers: bearer(owner.token), payload: { action: 'complete' } });
    expect(early.statusCode).toBe(409);
    expect(early.json()).toEqual({ error: 'REQUEST_NOT_YET_STARTED' });

    // Once the time has passed it can be completed, and the other person is told.
    await ctx.requests.setSchedule(id, new Date(Math.floor(Date.now() / 60000) * 60000 - 60 * 1000), 60);
    const done = await ctx.app.inject({ method: 'POST', url: `/me/requests/${id}/action`, headers: bearer(pro.token), payload: { action: 'complete' } });
    expect(done.statusCode).toBe(200);
    expect(done.json().status).toBe('completed');
    const ownerTypes = (await ctx.app.inject({ method: 'GET', url: '/me/notifications', headers: bearer(owner.token) })).json().notifications.map((n: { type: string }) => n.type);
    expect(ownerTypes).toContain('consultation_completed');
  });

  it('a person can add and remove their photo, and others see it through short-lived links', async () => {
    const { pro, owner, needId } = await requestSetup();
    const presign = await ctx.app.inject({ method: 'POST', url: '/uploads/presign', headers: bearer(pro.token), payload: { kind: 'photo', contentType: 'image/jpeg' } });
    expect(presign.statusCode).toBe(200);
    const key = presign.json().key as string;
    expect(key).toBe(`${pro.id}/photos/abc-123.jpg`);

    // The wrong person's folder, or the wrong kind of file for the role, is refused.
    const bad = (k: string) => ctx.app.inject({ method: 'PUT', url: '/me/photo', headers: bearer(pro.token), payload: { key: k } });
    expect((await bad(`${owner.id}/photos/abc-123.jpg`)).statusCode).toBe(400);
    expect((await bad(`${pro.id}/logos/abc-123.jpg`)).statusCode).toBe(400);
    expect((await bad(`${pro.id}/photos/abc-123.exe`)).statusCode).toBe(400);

    const saved = await ctx.app.inject({ method: 'PUT', url: '/me/photo', headers: bearer(pro.token), payload: { key } });
    expect(saved.json().photoUrl).toBe(`https://files.test/read/${key}`);

    // The owner sees it in search results and in the request.
    const found = (await ctx.app.inject({ method: 'GET', url: '/me/professionals', headers: bearer(owner.token) })).json().professionals[0];
    expect(found.photoUrl).toBe(`https://files.test/read/${key}`);
    await ctx.app.inject({ method: 'POST', url: '/me/requests', headers: bearer(owner.token), payload: { needId, professionalId: pro.id, startsAt: requestSlot() } });
    const mine = (await ctx.app.inject({ method: 'GET', url: '/me/requests', headers: bearer(owner.token) })).json().requests[0];
    expect(mine.professional.photoUrl).toBe(`https://files.test/read/${key}`);

    // Removing it deletes the file and clears the link.
    const removed = await ctx.app.inject({ method: 'DELETE', url: '/me/photo', headers: bearer(pro.token) });
    expect(removed.json().photoUrl).toBeNull();
    expect(ctx.storage.removed).toContain(key);
  });

  it('deleting an account removes the person\'s stored files', async () => {
    const { owner } = await requestSetup();
    await ctx.app.inject({ method: 'DELETE', url: '/me', headers: bearer(owner.token) });
    expect(ctx.storage.removed).toContain(`${owner.id}/*`);
  });
});
