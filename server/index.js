import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { createInitialState } from './defaultState.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const isDev = process.argv.includes('--dev');
const API_PORT = Number(process.env.PORT || (isDev ? 3001 : 3500));

async function ensureDb() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(DB_FILE, 'utf-8');
    return JSON.parse(raw);
  } catch {
    const initial = createInitialState();
    await fs.writeFile(DB_FILE, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
}

async function saveDb(state) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DB_FILE, JSON.stringify(state, null, 2), 'utf-8');
}

const app = express();
app.use(express.json({ limit: '6mb' }));
app.use('/uploads', express.static(UPLOADS_DIR));

app.post('/api/upload-image', async (req, res) => {
  try {
    const { menuId, dataUrl } = req.body || {};
    if (typeof dataUrl !== 'string') {
      return res.status(400).json({ error: 'Data gambar tidak valid' });
    }
    const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
    if (!match) {
      return res.status(400).json({ error: 'Format gambar harus PNG, JPG, atau WebP' });
    }
    const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
    const buffer = Buffer.from(match[2], 'base64');
    const safeId = String(menuId || 'menu').replace(/[^a-zA-Z0-9_-]/g, '');
    const filename = `menu-${safeId}-${Date.now()}.${ext}`;
    await fs.mkdir(UPLOADS_DIR, { recursive: true });
    await fs.writeFile(path.join(UPLOADS_DIR, filename), buffer);
    res.json({ ok: true, url: `/uploads/${filename}` });
  } catch (err) {
    res.status(500).json({ error: 'Gagal menyimpan foto menu', detail: String(err) });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'dapoer-katendjo-erp' });
});

app.get('/api/state', async (_req, res) => {
  try {
    const state = await ensureDb();
    res.json(state);
  } catch (err) {
    res.status(500).json({ error: 'Gagal membaca database', detail: String(err) });
  }
});

app.put('/api/state', async (req, res) => {
  try {
    if (!req.body || typeof req.body !== 'object' || !Array.isArray(req.body.menus)) {
      return res.status(400).json({ error: 'Payload state tidak valid' });
    }
    await saveDb(req.body);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Gagal menyimpan state', detail: String(err) });
  }
});

app.post('/api/reset', async (_req, res) => {
  try {
    const fresh = createInitialState();
    await saveDb(fresh);
    res.json(fresh);
  } catch (err) {
    res.status(500).json({ error: 'Gagal mereset database', detail: String(err) });
  }
});

if (!isDev) {
  app.use(express.static(DIST_DIR));
  app.get('*', async (_req, res, next) => {
    try {
      const indexHtml = path.join(DIST_DIR, 'index.html');
      await fs.access(indexHtml);
      res.sendFile(indexHtml);
    } catch {
      next();
    }
  });
}

app.listen(API_PORT, '0.0.0.0', () => {
  console.log(`[Dapoer Katendjo API] running at http://localhost:${API_PORT}`);
  if (isDev) {
    const viteBin = process.platform === 'win32' ? 'npx.cmd' : 'npx';
    const child = spawn(viteBin, ['vite'], {
      cwd: ROOT_DIR,
      stdio: 'inherit',
      shell: true,
    });
    child.on('exit', (code) => process.exit(code ?? 0));
  }
});
