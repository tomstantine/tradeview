// Applies schema.sql to DATABASE_URL. The server also does this on start.
import { config } from '../config.js'
import { PgRepo } from './repo.js'

if (!config.databaseUrl) {
  console.error('Set DATABASE_URL first (see .env.example).')
  process.exit(1)
}
const repo = new PgRepo(config.databaseUrl)
await repo.migrate()
await repo.close()
console.log('Schema applied.')
