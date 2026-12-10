import express from 'express';
import cors from 'cors';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { createHash, timingSafeEqual } from 'node:crypto';
import { createInitialState } from './defaultState.js';
import {
  askChatbot,
  classifyExpense,
  computeDataSciencePredictions,
  generateFinancialNarrative,
  generateGenAiInsight,
  getMenuRecommendations,
} from './aiService.js';
import {
  aiPromptSchema,
  customerChatSchema,
  dsPredictionSchema,
  expenseClassifySchema,
  financeNarrativeSchema,
  menuRecommendationSchema,
  ownerChatSchema,
  stateSchema,
  uploadImageSchema,
  validateBody,
} from './validators.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
// Muat .env bila ada (variabel yang sudah di-export tetap menang)
try {
  process.loadEnvFile(path.join(ROOT_DIR, '.env'));
} catch (err) {
  if (err.code !== 'ENOENT') console.warn('[env] gagal membaca .env:', err.message);
}
const IS_VERCEL = Boolean(process.env.VERCEL);
const SEED_DB_FILE = path.join(ROOT_DIR, 'data', 'db.json');
const DATA_DIR = IS_VERCEL ? path.join('/tmp', 'dapoer-katendjo-data') : path.join(ROOT_DIR, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const isDev = process.argv.includes('--dev');
// Mode dev selalu 3001 karena proxy Vite mengarah ke sana (PORT di .env hanya untuk `npm start`)
const API_PORT = isDev ? 3001 : Number(process.env.PORT || 3500);

async function ensureDb() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.aiHistory)) parsed.aiHistory = [];
    return parsed;
  } catch {
    let initial = { ...createInitialState(), aiHistory: [] };
    if (IS_VERCEL) {
      try {
        const seedRaw = await fs.readFile(SEED_DB_FILE, 'utf-8');
        const seedParsed = JSON.parse(seedRaw);
        if (!Array.isArray(seedParsed.aiHistory)) seedParsed.aiHistory = [];
        initial = seedParsed;
      } catch {
        // fallback ke createInitialState()
      }
    }
    await fs.writeFile(DB_FILE, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
}

async function saveDb(state) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DB_FILE, JSON.stringify(state, null, 2), 'utf-8');
}

const app = express();
const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim())
  : true;
app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json({ limit: '6mb' }));
app.use('/uploads', express.static(UPLOADS_DIR));

// ================= API v1 ROUTER (Konvensi RESTful /api/v1/resource) =================
const v1 = express.Router();

v1.get('/health', (_req, res) => {
  res.json({
    ok: true,
    version: 'v1',
    service: 'dapoer-katendjo-api',
    features: ['joi-validation', 'genai-backend', 'data-science-analytics'],
  });
});

v1.get('/state', async (_req, res, next) => {
  try {
    const state = await ensureDb();
    res.json(state);
  } catch (err) {
    next(err);
  }
});

v1.put('/state', validateBody(stateSchema), async (req, res, next) => {
  try {
    await saveDb(req.body);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

v1.get('/menus', async (_req, res, next) => {
  try {
    const state = await ensureDb();
    res.json({ ok: true, count: state.menus.length, data: state.menus });
  } catch (err) {
    next(err);
  }
});

v1.get('/orders', async (_req, res, next) => {
  try {
    const state = await ensureDb();
    res.json({ ok: true, count: state.orders.length, data: state.orders });
  } catch (err) {
    next(err);
  }
});

v1.post('/uploads/menu-image', validateBody(uploadImageSchema), async (req, res, next) => {
  try {
    const { menuId, dataUrl } = req.body;
    const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
    if (!match) {
      return res.status(400).json({ ok: false, error: 'Format gambar tidak valid.' });
    }
    if (IS_VERCEL) {
      return res.json({ ok: true, url: dataUrl });
    }
    const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
    const buffer = Buffer.from(match[2], 'base64');
    const safeId = String(menuId || 'menu').replace(/[^a-zA-Z0-9_-]/g, '');
    const filename = `menu-${safeId}-${Date.now()}.${ext}`;
    await fs.mkdir(UPLOADS_DIR, { recursive: true });
    await fs.writeFile(path.join(UPLOADS_DIR, filename), buffer);
    res.json({ ok: true, url: `/uploads/${filename}` });
  } catch (err) {
    next(err);
  }
});

// Layanan Gen AI (Hanya diakses lewat Backend, hasil tersimpan di DB)
v1.post('/ai/recommendations', validateBody(aiPromptSchema), async (req, res, next) => {
  try {
    const state = await ensureDb();
    const { prompt, focus, simulateError } = req.body;
    const result = await generateGenAiInsight({ prompt, focus, state, simulateError });
    const entry = {
      id: `ai_${Date.now()}`,
      createdAt: new Date().toISOString(),
      focus,
      prompt,
      provider: result.provider,
      answer: result.answer,
    };
    const nextHistory = [entry, ...(state.aiHistory || [])].slice(0, 30);
    await saveDb({ ...state, aiHistory: nextHistory });
    res.json({ ok: true, item: entry, history: nextHistory });
  } catch (err) {
    next(err);
  }
});

// Rekomendasi menu "sering dipesan bersama" + upgrade varian (model tim AI Engineering, layanan Python terpisah)
v1.post('/ai/menu-recommendations', validateBody(menuRecommendationSchema), async (req, res, next) => {
  try {
    const state = await ensureDb();
    const result = await getMenuRecommendations({
      menuIds: req.body.menuIds,
      limit: req.body.limit,
      menus: state.menus || [],
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
});

// Saran akun pembukuan dari deskripsi pengeluaran (model tim AI Engineering, layanan Python terpisah)
v1.post('/ai/expense-classify', validateBody(expenseClassifySchema), async (req, res, next) => {
  try {
    const result = await classifyExpense(req.body.desc);
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
});

// Ringkasan keuangan naratif + insight bundling dari angka yang sudah dihitung frontend
v1.post('/ai/finance-narrative', validateBody(financeNarrativeSchema), async (req, res, next) => {
  try {
    const result = await generateFinancialNarrative(req.body);
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
});

// Chatbot model lokal. Pembeli hanya mendapat data katalog; pemilik wajib menyertakan OWNER_CHAT_KEY.
v1.post('/chat/customer', validateBody(customerChatSchema), async (req, res, next) => {
  try {
    const state = await ensureDb();
    res.json({ ok: true, ...(await askChatbot('customer', req.body, state)) });
  } catch (err) {
    next(err);
  }
});

function requireOwnerKey(req, res, next) {
  const expected = process.env.OWNER_CHAT_KEY;
  if (!expected) {
    return res.status(503).json({ ok: false, error: 'Asisten pemilik belum diaktifkan (OWNER_CHAT_KEY).' });
  }
  const digest = (value) => createHash('sha256').update(String(value)).digest();
  if (!timingSafeEqual(digest(req.get('x-owner-key') || ''), digest(expected))) {
    return res.status(401).json({ ok: false, error: 'Kunci pemilik salah.' });
  }
  next();
}

v1.post('/chat/owner', requireOwnerKey, validateBody(ownerChatSchema), async (req, res, next) => {
  try {
    const state = await ensureDb();
    res.json({ ok: true, ...(await askChatbot('owner', req.body, state)) });
  } catch (err) {
    next(err);
  }
});

v1.get('/ai/history', async (_req, res, next) => {
  try {
    const state = await ensureDb();
    res.json({ ok: true, data: state.aiHistory || [] });
  } catch (err) {
    next(err);
  }
});

// Integrasi Hasil Tim Data Science
v1.get('/analytics/predictions', async (_req, res, next) => {
  try {
    const state = await ensureDb();
    const predictions = computeDataSciencePredictions(state);
    res.json({ ok: true, data: predictions });
  } catch (err) {
    next(err);
  }
});

v1.post('/analytics/predictions', validateBody(dsPredictionSchema), async (req, res, next) => {
  try {
    const state = await ensureDb();
    const dsInsights = {
      ...req.body,
      generatedAt: req.body.generatedAt || new Date().toISOString(),
    };
    await saveDb({ ...state, dsInsights });
    res.json({ ok: true, data: dsInsights });
  } catch (err) {
    next(err);
  }
});

v1.post('/reset', async (_req, res, next) => {
  try {
    const fresh = { ...createInitialState(), aiHistory: [] };
    await saveDb(fresh);
    res.json(fresh);
  } catch (err) {
    next(err);
  }
});

app.use('/api/v1', v1);

// Legacy aliases untuk kompatibilitas mundur
app.get('/api/health', (req, res) => res.redirect(307, '/api/v1/health'));
app.get('/api/state', (req, res) => res.redirect(307, '/api/v1/state'));
app.put('/api/state', validateBody(stateSchema), async (req, res, next) => {
  try {
    await saveDb(req.body);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
app.post('/api/upload-image', validateBody(uploadImageSchema), async (req, res, next) => {
  try {
    const { menuId, dataUrl } = req.body;
    const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
    const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
    const buffer = Buffer.from(match[2], 'base64');
    const safeId = String(menuId || 'menu').replace(/[^a-zA-Z0-9_-]/g, '');
    const filename = `menu-${safeId}-${Date.now()}.${ext}`;
    await fs.mkdir(UPLOADS_DIR, { recursive: true });
    await fs.writeFile(path.join(UPLOADS_DIR, filename), buffer);
    res.json({ ok: true, url: `/uploads/${filename}` });
  } catch (err) {
    next(err);
  }
});
app.post('/api/reset', async (_req, res, next) => {
  try {
    const fresh = { ...createInitialState(), aiHistory: [] };
    await saveDb(fresh);
    res.json(fresh);
  } catch (err) {
    next(err);
  }
});

// Global Error Handler (Keandalan pesan error API & Gen AI)
app.use((err, _req, res, _next) => {
  const status = err.statusCode || 500;
  res.status(status).json({
    ok: false,
    error: err.message || 'Terjadi kesalahan pada server.',
  });
});

if (!isDev && !IS_VERCEL) {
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

if (!IS_VERCEL) {
  app.listen(API_PORT, '0.0.0.0', () => {
    console.log(`[Dapoer Katendjo API] running at http://localhost:${API_PORT}`);
    if (isDev) {
      const viteBin = process.platform === 'win32' ? 'npx.cmd' : 'npx';
      const child = spawn(viteBin, ['vite'], {
        cwd: ROOT_DIR,
        stdio: 'inherit',
        shell: false,
      });
      child.on('exit', (code) => process.exit(code ?? 0));
    }
  });
}

export default app;
