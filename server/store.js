import fs from 'node:fs/promises';
import path from 'node:path';

/** Penyimpanan state di satu file JSON. */
export function createStore(file, createSeed) {
  let writes = 0;

  async function write(state) {
    await fs.mkdir(path.dirname(file), { recursive: true });
    // Tulis ke file sementara lalu ganti nama, supaya file tidak pernah setengah tertulis
    const tmp = `${file}.${process.pid}.${++writes}.tmp`;
    try {
      await fs.writeFile(tmp, JSON.stringify(state, null, 2), 'utf-8');
      await fs.rename(tmp, file);
    } finally {
      await fs.rm(tmp, { force: true });
    }
  }

  // Penyimpanan diantrekan satu per satu. Tanpa antrean, dua rename ke file yang sama
  // bisa bertabrakan (EPERM di Windows) dan urutan tulis tidak terjamin.
  let queue = Promise.resolve();
  function save(state) {
    const run = queue.then(() => write(state));
    queue = run.catch(() => {});
    return run;
  }

  async function load() {
    let raw;
    try {
      raw = await fs.readFile(file, 'utf-8');
    } catch (err) {
      // Data awal hanya dibuat bila file belum ada
      if (err.code !== 'ENOENT') throw err;
      const initial = await createSeed();
      await save(initial);
      return initial;
    }
    let state;
    try {
      state = JSON.parse(raw);
    } catch {
      // Jangan ditimpa: file rusak masih bisa dipulihkan dari isinya atau dari backup
      throw new Error(`File data rusak (${path.basename(file)}). Pulihkan dari backup.`);
    }
    if (!Array.isArray(state.aiHistory)) state.aiHistory = [];
    return state;
  }

  return { load, save };
}
