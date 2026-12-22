const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

const app = express();
const PORT = process.env.PORT || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const PUBLIC_DIR = path.join(__dirname, 'public');
const BUILTIN_UPLOADS_DIR = path.join(PUBLIC_DIR, 'uploads');
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const SEED_PATH = path.join(__dirname, 'seed.json');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(BUILTIN_UPLOADS_DIR, { recursive: true });

app.use(express.json({ limit: '10mb' }));

// Serve built-in PDFs and dynamically uploaded PDFs under /uploads
app.use('/uploads', express.static(UPLOADS_DIR));
app.use('/uploads', express.static(BUILTIN_UPLOADS_DIR));
app.use(express.static(PUBLIC_DIR));

// Password hashing helpers (built-in crypto)
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, keyHex] = stored.split(':');
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(String(password), salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

// Stateless HMAC session tokens
function createToken(username) {
  const payload = Buffer.from(JSON.stringify({ u: username, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data || data.exp < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

// Load / Save persistent store
function createDefaultStore() {
  let seed = { notes: [], guides: [], labs: [], notices: [] };
  if (fs.existsSync(SEED_PATH)) {
    try {
      seed = JSON.parse(fs.readFileSync(SEED_PATH, 'utf8'));
    } catch (e) {
      console.error('Failed to read seed.json:', e.message);
    }
  }
  const username = (process.env.ADMIN_USERNAME || 'teja').trim();
  const password = process.env.ADMIN_PASSWORD || 'kits2026';
  return {
    admin: {
      username,
      passwordHash: hashPassword(password)
    },
    notes: Array.isArray(seed.notes) ? seed.notes : [],
    guides: Array.isArray(seed.guides) ? seed.guides : [],
    labs: Array.isArray(seed.labs) ? seed.labs : [],
    notices: Array.isArray(seed.notices) ? seed.notices : [],
    updatedAt: new Date().toISOString()
  };
}

function readStore() {
  if (!fs.existsSync(STORE_PATH)) {
    const initial = createDefaultStore();
    writeStore(initial);
    return initial;
  }
  try {
    const store = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
    // Apply Render-provided admin credentials once, even when a persistent store
    // already exists. The version marker prevents later restarts from overwriting
    // credentials changed through the admin settings page.
    const credentialVersion = process.env.ADMIN_CREDENTIALS_VERSION;
    if (
      credentialVersion &&
      process.env.ADMIN_USERNAME &&
      process.env.ADMIN_PASSWORD &&
      store.adminCredentialsVersion !== credentialVersion
    ) {
      store.admin = store.admin || {};
      store.admin.username = process.env.ADMIN_USERNAME.trim();
      store.admin.passwordHash = hashPassword(process.env.ADMIN_PASSWORD);
      store.adminCredentialsVersion = credentialVersion;
      writeStore(store);
    }
    return store;
  } catch (e) {
    console.error('Store parse error, re-initializing:', e.message);
    const initial = createDefaultStore();
    writeStore(initial);
    return initial;
  }
}

function writeStore(store) {
  store.updatedAt = new Date().toISOString();
  const tmpPath = STORE_PATH + '.tmp';
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

// Ensure store exists on startup
readStore();

// Multer config for PDF uploads (max 25 MB)
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const safeBase = path.basename(file.originalname, path.extname(file.originalname))
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .slice(0, 60) || 'document';
    cb(null, `${Date.now()}-${safeBase}.pdf`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const isPdf = file.mimetype === 'application/pdf' || /\.pdf$/i.test(file.originalname || '');
    if (!isPdf) return cb(new Error('Only PDF files are allowed.'));
    cb(null, true);
  }
});

// Admin auth middleware
function requireAdmin(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const session = verifyToken(token);
  if (!session) return res.status(401).json({ error: 'Admin login required.' });
  req.adminUser = session.u;
  next();
}

// ==================== PUBLIC API ====================
app.get('/api/health', (req, res) => {
  const store = readStore();
  res.json({ ok: true, updatedAt: store.updatedAt, notesCount: store.notes.length });
});

app.get('/api/data', (req, res) => {
  const store = readStore();
  res.json({
    notes: store.notes,
    guides: store.guides,
    labs: store.labs,
    notices: store.notices,
    updatedAt: store.updatedAt
  });
});

// ==================== ADMIN AUTH API ====================
app.post('/api/admin/login', (req, res) => {
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');
  const store = readStore();
  if (
    username.toLowerCase() === store.admin.username.toLowerCase() &&
    verifyPassword(password, store.admin.passwordHash)
  ) {
    const token = createToken(store.admin.username);
    return res.json({ ok: true, token, username: store.admin.username });
  }
  return res.status(401).json({ error: 'Incorrect username or password.' });
});

app.get('/api/admin/verify', requireAdmin, (req, res) => {
  const store = readStore();
  res.json({ ok: true, username: store.admin.username });
});

app.post('/api/admin/credentials', requireAdmin, (req, res) => {
  const currentPassword = String(req.body?.currentPassword || '');
  const newUsername = String(req.body?.newUsername || '').trim();
  const newPassword = String(req.body?.newPassword || '');
  const store = readStore();

  if (!verifyPassword(currentPassword, store.admin.passwordHash)) {
    return res.status(400).json({ error: 'Current password is incorrect.' });
  }
  if (!newUsername || newPassword.length < 4) {
    return res.status(400).json({ error: 'Username is required and new password must be at least 4 characters.' });
  }

  store.admin.username = newUsername;
  store.admin.passwordHash = hashPassword(newPassword);
  writeStore(store);

  const token = createToken(newUsername);
  res.json({ ok: true, token, username: newUsername });
});

// ==================== NOTES & PDFs (ADMIN WRITE) ====================
app.post('/api/notes', requireAdmin, (req, res) => {
  upload.single('file')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message || 'Upload failed.' });

    const title = String(req.body?.title || '').trim();
    const subject = String(req.body?.subject || 'c').trim();
    if (!title) return res.status(400).json({ error: 'Title is required.' });

    const store = readStore();
    const note = {
      id: 'n_' + Date.now(),
      title,
      subject,
      type: String(req.body?.type || 'Lecture Notes').trim(),
      unit: String(req.body?.unit || 'General').trim(),
      pages: Math.max(1, Number(req.body?.pages) || 1),
      url: String(req.body?.url || '').trim(),
      summary: String(req.body?.summary || '').trim(),
      bookmarked: false,
      uploaded: Boolean(req.file),
      fileName: req.file ? req.file.originalname : undefined,
      fileUrl: req.file ? `/uploads/${req.file.filename}` : undefined,
      date: new Date().toISOString().slice(0, 10)
    };

    store.notes.unshift(note);
    writeStore(store);
    res.status(201).json({ ok: true, note, updatedAt: store.updatedAt });
  });
});

app.delete('/api/notes/:id', requireAdmin, (req, res) => {
  const store = readStore();
  const idx = store.notes.findIndex((n) => n.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Note not found.' });
  const [removed] = store.notes.splice(idx, 1);

  // Clean up dynamic uploaded file if present
  if (removed.fileUrl && removed.fileUrl.startsWith('/uploads/')) {
    const fname = path.basename(removed.fileUrl);
    const dynamicPath = path.join(UPLOADS_DIR, fname);
    if (fs.existsSync(dynamicPath)) {
      try { fs.unlinkSync(dynamicPath); } catch {}
    }
  }

  writeStore(store);
  res.json({ ok: true, updatedAt: store.updatedAt });
});

// ==================== NOTICES (ADMIN WRITE) ====================
app.post('/api/notices', requireAdmin, (req, res) => {
  const title = String(req.body?.title || '').trim();
  if (!title) return res.status(400).json({ error: 'Notice title is required.' });
  const store = readStore();
  const notice = {
    id: 'nt_' + Date.now(),
    title,
    tag: String(req.body?.tag || 'Info').trim(),
    date: String(req.body?.date || new Date().toISOString().slice(0, 10)).trim(),
    body: String(req.body?.body || '').trim()
  };
  store.notices.unshift(notice);
  writeStore(store);
  res.status(201).json({ ok: true, notice, updatedAt: store.updatedAt });
});

app.delete('/api/notices/:id', requireAdmin, (req, res) => {
  const store = readStore();
  store.notices = store.notices.filter((nt) => nt.id !== req.params.id);
  writeStore(store);
  res.json({ ok: true, updatedAt: store.updatedAt });
});

// ==================== LABS (ADMIN WRITE) ====================
app.post('/api/labs', requireAdmin, (req, res) => {
  const title = String(req.body?.title || '').trim();
  if (!title) return res.status(400).json({ error: 'Experiment title is required.' });
  const store = readStore();
  const lab = {
    id: 'l_' + Date.now(),
    title,
    subject: String(req.body?.subject || 'c_lab').trim(),
    status: String(req.body?.status || 'Pending').trim()
  };
  store.labs.unshift(lab);
  writeStore(store);
  res.json({ ok: true, lab, updatedAt: store.updatedAt });
});

app.put('/api/labs/:id', requireAdmin, (req, res) => {
  const store = readStore();
  const lab = store.labs.find((l) => l.id === req.params.id);
  if (!lab) return res.status(404).json({ error: 'Lab not found.' });
  if (req.body?.status) lab.status = String(req.body.status).trim();
  if (req.body?.title) lab.title = String(req.body.title).trim();
  writeStore(store);
  res.json({ ok: true, lab, updatedAt: store.updatedAt });
});

app.delete('/api/labs/:id', requireAdmin, (req, res) => {
  const store = readStore();
  store.labs = store.labs.filter((l) => l.id !== req.params.id);
  writeStore(store);
  res.json({ ok: true, updatedAt: store.updatedAt });
});

// ==================== IMPORT FULL BACKUP (ADMIN WRITE) ====================
app.post('/api/import', requireAdmin, (req, res) => {
  const incoming = req.body;
  if (!incoming || !Array.isArray(incoming.notes)) {
    return res.status(400).json({ error: 'Invalid backup JSON.' });
  }
  const store = readStore();
  store.notes = incoming.notes;
  if (Array.isArray(incoming.guides)) store.guides = incoming.guides;
  if (Array.isArray(incoming.labs)) store.labs = incoming.labs;
  if (Array.isArray(incoming.notices)) store.notices = incoming.notices;
  writeStore(store);
  res.json({ ok: true, updatedAt: store.updatedAt });
});

// SPA fallback
app.get('*', (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`IT StudyDesk server running on http://localhost:${PORT}`);
});
