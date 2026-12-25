import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { keepAwake } from './keepalive.js';
import { openStore } from './store.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { ADMIN_PASSWORD, MONGO_URI, MONGO_DB = 'rm_secret_santa', EVENT_LABEL = 'Sunday', PORT = 5210, NODE_ENV } = process.env;

if (!ADMIN_PASSWORD) throw new Error('Set ADMIN_PASSWORD in .env');
// Hosted disks are wiped on every restart, which would lose the names and the draw.
if (NODE_ENV === 'production' && !MONGO_URI) throw new Error('Set MONGO_URI when hosting');

const store = await openStore({ mongoUri: MONGO_URI, mongoDb: MONGO_DB, file: path.join(root, 'data', 'state.json') });
createApp({ store, adminPassword: ADMIN_PASSWORD, eventLabel: EVENT_LABEL, distDir: path.join(root, 'dist') }).listen(PORT, () =>
  console.log(`Secret Santa on http://localhost:${PORT} (organiser: /admin), saving to ${MONGO_URI ? 'MongoDB' : 'data/state.json'}`),
);

// Render fills in RENDER_EXTERNAL_URL by itself.
keepAwake({ url: process.env.RENDER_EXTERNAL_URL, until: process.env.KEEPALIVE_UNTIL });
