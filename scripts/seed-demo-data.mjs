// Builds a NEW database file full of fictional sample data (customers, products, quotes and invoices in every status).
// Usage: npm run build && node scripts/seed-demo-data.mjs <new-file.db>
// It never opens or changes an existing database: it refuses if the file already exists.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { Database } from '../dist/infra/Database.js';
import { AppContainer } from '../dist/main/AppContainer.js';
import { seedDemoData } from './lib/demoData.ts';

const target = process.argv[2];
if (!target) { console.error('Usage: node scripts/seed-demo-data.mjs <new-file.db>'); process.exit(2); }
const file = resolve(target);
if (existsSync(file)) { console.error(`Refusing: ${file} already exists. Pick a new file name; this script never changes an existing database.`); process.exit(1); }

const db = new Database(file);
db.open();
const summary = seedDemoData(new AppContainer(db));
db.close();
console.log(`Created ${file}\n${JSON.stringify(summary, null, 2)}`);
