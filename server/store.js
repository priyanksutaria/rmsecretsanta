import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

const empty = () => ({ phase: 'open', people: [] });

function fileBackend(file) {
  return {
    async load() {
      try {
        return JSON.parse(await readFile(file, 'utf8'));
      } catch (e) {
        if (e.code === 'ENOENT') return null;
        throw e;
      }
    },
    async save(state) {
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file + '.tmp', JSON.stringify(state, null, 2));
      await rename(file + '.tmp', file);
    },
  };
}

async function mongoBackend(uri, dbName) {
  const { MongoClient } = await import('mongodb');
  const client = await new MongoClient(uri).connect();
  const col = client.db(dbName).collection('state');
  return {
    load: () => col.findOne({ _id: 'main' }, { projection: { _id: 0 } }),
    save: (state) => col.replaceOne({ _id: 'main' }, state, { upsert: true }),
  };
}

// State lives in memory (page polling never touches the database) and every
// change is saved before it takes effect. Changes run one at a time.
export async function openStore({ mongoUri, mongoDb, file }) {
  const backend = mongoUri ? await mongoBackend(mongoUri, mongoDb) : fileBackend(file);
  let state = (await backend.load()) ?? empty();
  let queue = Promise.resolve();
  return {
    get: () => state,
    update(change) {
      const run = queue.then(async () => {
        const next = structuredClone(state);
        const result = change(next);
        await backend.save(next);
        state = next;
        return result;
      });
      queue = run.catch(() => {});
      return run;
    },
  };
}
