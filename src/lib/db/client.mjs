import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '@prisma/client';
import { databaseUrl } from './database-url.mjs';

export function createPrismaClient(url) {
  return new PrismaClient({
    adapter: new PrismaBetterSqlite3({ url: databaseUrl(url) }),
  });
}
