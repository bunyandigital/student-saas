#!/usr/bin/env node
/**
 * Docker-free local database for contributors who cannot run docker compose.
 * Starts an embedded PostgreSQL 19 instance on DATABASE_URL's port and keeps
 * it in the foreground (Ctrl+C to stop). Data lives in ./.pgdata.
 */
import EmbeddedPostgres from 'embedded-postgres';
import { existsSync } from 'node:fs';

const databaseDir = process.env.PGDATA_DIR ?? '.pgdata';
const port = Number(process.env.PGPORT ?? 5432);
const user = process.env.PGUSER ?? 'saas';
const password = process.env.PGPASSWORD ?? 'saas';
const database = process.env.PGDATABASE ?? 'student_saas';

const pg = new EmbeddedPostgres({
  databaseDir,
  user,
  password,
  port,
  persistent: true,
});

if (!existsSync(databaseDir)) {
  await pg.initialise();
  console.log(`[dev-db] initialised cluster in ${databaseDir}`);
}

await pg.start();
console.log(`[dev-db] PostgreSQL listening on 127.0.0.1:${port}`);
console.log(`[dev-db] DATABASE_URL=postgresql://${user}:${password}@localhost:${port}/${database}?schema=public`);

try {
  await pg.createDatabase(database);
  console.log(`[dev-db] database "${database}" ready`);
} catch (error) {
  console.log(`[dev-db] database "${database}" already exists`);
}

const shutdown = async () => {
  console.log('\n[dev-db] stopping...');
  await pg.stop();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
