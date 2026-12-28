import { resolve } from 'node:path';

/** Keep relative SQLite URLs relative to the Prisma schema, as in Prisma 6. */
export function databaseUrl(url = process.env.DATABASE_URL) {
  if (!url?.startsWith('file:') || url === 'file::memory:') return url;
  return `file:${resolve('prisma', url.slice('file:'.length))}`;
}
