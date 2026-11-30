import { z } from 'zod';

// All server secrets are read here and nowhere else. Never log this object.
const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  APP_ENV: z.enum(['development', 'staging', 'production']).optional(),
  ENABLE_DEMO_LOGINS: z.enum(['true', 'false']).default('false'),
  MONGODB_URI: z.string().startsWith('mongodb'),
  MONGODB_DB: z.string().min(1).default('meraceo_dev'),
  SESSION_JWT_SECRET: z.string().min(32, 'SESSION_JWT_SECRET must be at least 32 characters'),
  GOOGLE_WEB_CLIENT_ID: z.string().endsWith('.apps.googleusercontent.com'),
  GOOGLE_ANDROID_CLIENT_ID: z.string().endsWith('.apps.googleusercontent.com').optional(),
  GOOGLE_ANDROID_RELEASE_CLIENT_ID: z.string().endsWith('.apps.googleusercontent.com').optional(),
  SUPPORT_EMAIL: z.string().email().default('krishnam@meraceo.com'),
  S3_ENDPOINT: z.string().url(),
  S3_REGION: z.string().min(1),
  S3_BUCKET: z.string().min(1),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  AGORA_APP_ID: z.string().min(1).optional(),
  AGORA_APP_CERTIFICATE: z.string().min(1).optional(),
  RAZORPAY_TEST_API_KEY: z.string().min(1).optional(),
  RAZORPAY_TEST_SECRET: z.string().min(1).optional(),
  RAZORPAY_TEST_AMOUNT_PAISE: z.coerce.number().int().positive().max(10_000_000).default(100),
});

export interface Config {
  port: number;
  environment: 'development' | 'staging' | 'production';
  demoLoginsEnabled: boolean;
  mongo: { uri: string; db: string };
  sessionSecret: string;
  googleAudiences: string[];
  supportEmail: string;
  s3: { endpoint: string; region: string; bucket: string; accessKeyId: string; secretAccessKey: string };
  agora: { appId: string; appCertificate: string } | null;
  razorpayTest: { keyId: string; keySecret: string; amountPaise: number } | null;
}

// Reads and checks all server settings from the environment. Stops with a clear message if one is missing.
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    // Name the bad keys only. Never echo values.
    const keys = parsed.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new Error(`Invalid or missing environment variables: ${keys}`);
  }
  const e = parsed.data;
  const environment = e.APP_ENV ?? (env.NODE_ENV === 'production' ? 'production' : 'development');
  const hasRazorpayCredentials = Boolean(e.RAZORPAY_TEST_API_KEY || e.RAZORPAY_TEST_SECRET);
  if (hasRazorpayCredentials && (!e.RAZORPAY_TEST_API_KEY || !e.RAZORPAY_TEST_SECRET)) {
    throw new Error('Both RAZORPAY_TEST_API_KEY and RAZORPAY_TEST_SECRET are required together');
  }
  return {
    port: e.PORT,
    environment,
    demoLoginsEnabled:
      (e.APP_ENV ?? (env.NODE_ENV === 'production' ? 'production' : 'development')) === 'development'
      || ((e.APP_ENV ?? (env.NODE_ENV === 'production' ? 'production' : 'development')) === 'staging' && e.ENABLE_DEMO_LOGINS === 'true'),
    mongo: { uri: e.MONGODB_URI, db: e.MONGODB_DB },
    sessionSecret: e.SESSION_JWT_SECRET,
    // Web is the audience for tokens from the app; Android IDs are accepted for completeness.
    googleAudiences: [e.GOOGLE_WEB_CLIENT_ID, e.GOOGLE_ANDROID_CLIENT_ID, e.GOOGLE_ANDROID_RELEASE_CLIENT_ID].filter(
      (id): id is string => Boolean(id),
    ),
    supportEmail: e.SUPPORT_EMAIL,
    s3: {
      endpoint: e.S3_ENDPOINT,
      region: e.S3_REGION,
      bucket: e.S3_BUCKET,
      accessKeyId: e.S3_ACCESS_KEY_ID,
      secretAccessKey: e.S3_SECRET_ACCESS_KEY,
    },
    agora: e.AGORA_APP_ID && e.AGORA_APP_CERTIFICATE
      ? { appId: e.AGORA_APP_ID, appCertificate: e.AGORA_APP_CERTIFICATE }
      : null,
    // Temporary test checkout is intentionally staging-only and rejects live Razorpay keys.
    razorpayTest: environment === 'staging' && e.RAZORPAY_TEST_API_KEY?.startsWith('rzp_test_') && e.RAZORPAY_TEST_SECRET
      ? { keyId: e.RAZORPAY_TEST_API_KEY, keySecret: e.RAZORPAY_TEST_SECRET, amountPaise: e.RAZORPAY_TEST_AMOUNT_PAISE }
      : null,
  };
}
