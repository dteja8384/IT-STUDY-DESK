require('dotenv').config();

const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const app = express();
app.set('trust proxy', 1);

const PORT = Number(process.env.PORT) || 3000;
const ADMIN_USERNAME = (process.env.ADMIN_USERNAME || 'tejaadmin').trim();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'ChangeMe@Kits2026';
const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  crypto.createHash('sha256').update(`it-studydesk:${ADMIN_USERNAME}:${ADMIN_PASSWORD}`).digest('hex');
const COOKIE_NAME = 'studydesk_admin_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const ROOT_DIR = __dirname;
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const UPLOADS_DIR = path.join(ROOT_DIR, 'uploads');
const DATA_FILE = path.join(DATA_DIR, 'hub-data.json');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

// Simple login rate limiter (10 failed attempts / 15 min per IP)
const loginAttempts = new Map();
function checkRateLimit(ip) {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const recent = (loginAttempts.get(ip) || []).filter((t) => now - t < windowMs);
  loginAttempts.set(ip, recent);
  return recent.length < 10;
}
function recordFailedAttempt(ip) {
  const list = loginAttempts.get(ip) || [];
  list.push(Date.now());
  loginAttempts.set(ip, list);
}
function clearFailedAttempts(ip) {
  loginAttempts.delete(ip);
}

// Signed cookie helpers (zero extra dependencies)
function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  });
  return out;
}

function signToken(payloadObj) {
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('base64url');
  return `${payloadB64}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payloadB64, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!payload || !payload.exp || Date.now() > payload.exp) return null;
    if (payload.u !== ADMIN_USERNAME) return null;
    return payload;
  } catch {
    return null;
  }
}

function getAdminSession(req) {
  const cookies = parseCookies(req);
  return verifyToken(cookies[COOKIE_NAME]);
}

function isCookieSecure(req) {
  if (process.env.COOKIE_SECURE === 'true') return true;
  if (process.env.COOKIE_SECURE === 'false') return false;
  return Boolean(req.secure || req.headers['x-forwarded-proto'] === 'https');
}

function setSessionCookie(req, res, token) {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`
  ];
  if (isCookieSecure(req)) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req, res) {
  const parts = [
    `${COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0'
  ];
  if (isCookieSecure(req)) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function requireAdmin(req, res, next) {
  const session = getAdminSession(req);
  if (!session) {
    return res.status(401).json({ error: 'Admin login required. Please sign in first.' });
  }
  req.admin = session;
  next();
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''));
  const bufB = Buffer.from(String(b || ''));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// Persistent JSON data store
function readData() {
  if (!fs.existsSync(DATA_FILE)) {
    const empty = { notes: [], guides: [], labs: [], notices: [] };
    writeData(empty);
    return empty;
  }
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

function writeData(data) {
  const tmpFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpFile, DATA_FILE);
}

// Multer setup for PDF uploads (max 25 MB)
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const base = path
      .basename(file.originalname, path.extname(file.originalname))
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 70) || 'document';
    cb(null, `${Date.now()}-${base}.pdf`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const okMime = file.mimetype === 'application/pdf' || file.mimetype === 'application/octet-stream';
    if (ext === '.pdf' && okMime) return cb(null, true);
    cb(new Error('Only PDF files (.pdf) up to 25 MB are allowed.'));
  }
});

// ========================
// PUBLIC ROUTES
// ========================
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, app: 'IT StudyDesk', time: new Date().toISOString() });
});

app.get('/api/hub', (req, res) => {
  const data = readData();
  const session = getAdminSession(req);
  res.json({
    ...data,
    admin: session ? { loggedIn: true, username: session.u } : { loggedIn: false }
  });
});

// Safe PDF viewer & download route
app.get('/uploads/:filename', (req, res) => {
  const safeName = path.basename(req.params.filename || '');
  if (!safeName || !safeName.toLowerCase().endsWith('.pdf')) {
    return res.status(400).send('Invalid file name.');
  }
  const fullPath = path.join(UPLOADS_DIR, safeName);
  if (!fs.existsSync(fullPath)) {
    return res.status(404).send('PDF file not found.');
  }
  const downloadMode = req.query.download === '1';
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `${downloadMode ? 'attachment' : 'inline'}; filename="${safeName.replace(/"/g, '')}"`
  );
  res.sendFile(fullPath);
});

// ========================
// ADMIN AUTH ROUTES
// ========================
app.get('/api/admin/me', (req, res) => {
  const session = getAdminSession(req);
  if (!session) return res.json({ loggedIn: false });
  res.json({ loggedIn: true, username: session.u });
});

app.post('/api/admin/login', (req, res) => {
  const ip = req.ip || 'unknown';
  if (!checkRateLimit(ip)) {
    return res.status(429).json({ error: 'Too many failed login attempts. Try again in 15 minutes.' });
  }
  const { username, password } = req.body || {};
  const userOk = safeEqual(String(username || '').trim(), ADMIN_USERNAME);
  const passOk = safeEqual(String(password || ''), ADMIN_PASSWORD);
  if (!userOk || !passOk) {
    recordFailedAttempt(ip);
    return res.status(401).json({ error: 'Invalid admin username or password.' });
  }
  clearFailedAttempts(ip);
  const token = signToken({ u: ADMIN_USERNAME, iat: Date.now(), exp: Date.now() + SESSION_TTL_MS });
  setSessionCookie(req, res, token);
  res.json({ loggedIn: true, username: ADMIN_USERNAME });
});

app.post('/api/admin/logout', (req, res) => {
  clearSessionCookie(req, res);
  res.json({ loggedIn: false });
});

// ========================
// PROTECTED ADMIN ROUTES
// ========================
app.post('/api/notes', requireAdmin, (req, res) => {
  upload.single('pdf')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'File upload failed.' });
    }
    const body = req.body || {};
    const title = String(body.title || '').trim();
    const subject = String(body.subject || 'c').trim();
    if (!title) {
      if (req.file) fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: 'Title is required.' });
    }

    const data = readData();
    const note = {
      id: `n_${Date.now()}`,
      subject,
      title,
      type: String(body.type || 'PDF Manual').trim(),
      unit: String(body.unit || 'General').trim(),
      pages: Math.max(1, Number(body.pages) || 1),
      url: String(body.url || '').trim(),
      pdfUrl: req.file ? `/uploads/${req.file.filename}` : '',
      fileName: req.file ? req.file.originalname : '',
      uploaded: Boolean(req.file),
      summary: String(body.summary || '').trim(),
      bookmarked: false,
      date: new Date().toISOString().slice(0, 10)
    };

    data.notes.unshift(note);
    writeData(data);
    res.status(201).json({ note });
  });
});

app.delete('/api/notes/:id', requireAdmin, (req, res) => {
  const data = readData();
  const idx = data.notes.findIndex((n) => n.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Note not found.' });
  const [removed] = data.notes.splice(idx, 1);
  if (removed.pdfUrl && removed.pdfUrl.startsWith('/uploads/')) {
    const filePath = path.join(UPLOADS_DIR, path.basename(removed.pdfUrl));
    if (fs.existsSync(filePath)) {
      fs.unlink(filePath, () => {});
    }
  }
  writeData(data);
  res.json({ deleted: true, id: removed.id });
});

app.post('/api/notices', requireAdmin, (req, res) => {
  const body = req.body || {};
  const title = String(body.title || '').trim();
  if (!title) return res.status(400).json({ error: 'Notice title is required.' });
  const data = readData();
  const notice = {
    id: `nt_${Date.now()}`,
    title,
    tag: String(body.tag || 'Info').trim(),
    date: String(body.date || new Date().toISOString().slice(0, 10)).trim(),
    body: String(body.body || '').trim()
  };
  data.notices.unshift(notice);
  writeData(data);
  res.status(201).json({ notice });
});

app.delete('/api/notices/:id', requireAdmin, (req, res) => {
  const data = readData();
  const before = data.notices.length;
  data.notices = data.notices.filter((nt) => nt.id !== req.params.id);
  if (data.notices.length === before) return res.status(404).json({ error: 'Notice not found.' });
  writeData(data);
  res.json({ deleted: true });
});

app.post('/api/labs', requireAdmin, (req, res) => {
  const body = req.body || {};
  const title = String(body.title || '').trim();
  if (!title) return res.status(400).json({ error: 'Experiment title is required.' });
  const data = readData();
  const lab = {
    id: `l_${Date.now()}`,
    subject: String(body.subject || 'c_lab').trim(),
    title,
    status: ['Pending', 'In Progress', 'Done'].includes(body.status) ? body.status : 'Pending'
  };
  data.labs.unshift(lab);
  writeData(data);
  res.status(201).json({ lab });
});

app.patch('/api/labs/:id', requireAdmin, (req, res) => {
  const data = readData();
  const lab = data.labs.find((l) => l.id === req.params.id);
  if (!lab) return res.status(404).json({ error: 'Lab item not found.' });
  const status = req.body && req.body.status;
  if (!['Pending', 'In Progress', 'Done'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status.' });
  }
  lab.status = status;
  writeData(data);
  res.json({ lab });
});

app.delete('/api/labs/:id', requireAdmin, (req, res) => {
  const data = readData();
  const before = data.labs.length;
  data.labs = data.labs.filter((l) => l.id !== req.params.id);
  if (data.labs.length === before) return res.status(404).json({ error: 'Lab item not found.' });
  writeData(data);
  res.json({ deleted: true });
});

app.get('/api/backup', requireAdmin, (_req, res) => {
  const data = readData();
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="it-studydesk-backup-${new Date().toISOString().slice(0, 10)}.json"`);
  res.send(JSON.stringify(data, null, 2));
});

app.post('/api/restore', requireAdmin, (req, res) => {
  const payload = req.body;
  if (!payload || !Array.isArray(payload.notes)) {
    return res.status(400).json({ error: 'Invalid backup JSON structure.' });
  }
  writeData({
    notes: payload.notes,
    guides: Array.isArray(payload.guides) ? payload.guides : [],
    labs: Array.isArray(payload.labs) ? payload.labs : [],
    notices: Array.isArray(payload.notices) ? payload.notices : []
  });
  res.json({ restored: true });
});

// Static frontend + dedicated /admin route
app.use(express.static(PUBLIC_DIR));
app.get('/admin', (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});
app.get('*', (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`IT StudyDesk server running on http://localhost:${PORT}`);
  console.log(`Admin login portal: http://localhost:${PORT}/admin (username: ${ADMIN_USERNAME})`);
});
