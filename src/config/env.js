import 'dotenv/config';

export function readEnv() {
  const { DATABASE_URL, JWT_SECRET } = process.env;
  if (!DATABASE_URL) throw new Error('DATABASE_URL is required');
  if (!JWT_SECRET || JWT_SECRET.length < 32 || JWT_SECRET.startsWith('REPLACE_')) throw new Error('JWT_SECRET must be a unique secret of at least 32 characters');
  const port = Number(process.env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT is invalid');
  return { port, jwtSecret: JWT_SECRET };
}
