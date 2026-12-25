const toInt = (value: string | undefined, fallback: number): number => {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const toBool = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback;
  return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
};

export default () => ({
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: toInt(process.env.API_PORT, 3000),
  apiPrefix: process.env.API_PREFIX ?? 'api/v1',
  corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  auth: {
    jwtSecret: process.env.JWT_SECRET ?? 'dev-only-secret-change-me',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
    jwtSuperSecret: process.env.JWT_SUPER_SECRET ?? 'dev-only-super-secret-change-me',
    jwtSuperExpiresIn: process.env.JWT_SUPER_EXPIRES_IN ?? '1d',
    bcryptRounds: toInt(process.env.BCRYPT_ROUNDS, 10),
  },
  business: {
    timezone: process.env.DEFAULT_TIMEZONE ?? 'Africa/Cairo',
    trialDays: toInt(process.env.TRIAL_DAYS, 7),
    pricePerActiveStudent: Number(process.env.PRICE_PER_ACTIVE_STUDENT ?? '1'),
  },
  sms: {
    provider: process.env.SMS_PROVIDER ?? 'console',
    httpUrl: process.env.SMS_HTTP_URL ?? '',
    httpToken: process.env.SMS_HTTP_TOKEN ?? '',
    httpSender: process.env.SMS_HTTP_SENDER ?? '',
    maxAttempts: toInt(process.env.SMS_MAX_ATTEMPTS, 3),
    workerIntervalMs: toInt(process.env.SMS_WORKER_INTERVAL_MS, 15000),
    workerEnabled: toBool(process.env.SMS_WORKER_ENABLED, true),
  },
  superAdmin: {
    email: process.env.SUPER_ADMIN_EMAIL ?? 'admin@student-saas.local',
    password: process.env.SUPER_ADMIN_PASSWORD ?? 'Admin@12345',
  },
});
