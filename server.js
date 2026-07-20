require('dotenv').config();
const path = require('node:path');
const fs = require('node:fs');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const { rateLimit } = require('express-rate-limit');
const { ensureStore, readStore, updateStore, publicUser, id, now } = require('./lib/store');
const { clientIp, parseDevice } = require('./lib/device');
const ai = require('./lib/ai');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET || 'dev-only-change-this-secret';
const COOKIE_NAME = 'kiyimchi_token';
const root = __dirname;
const dataRoot = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : root;
const uploadDir = process.env.UPLOAD_DIR ? path.resolve(process.env.UPLOAD_DIR) : path.join(dataRoot, 'uploads');
const generatedDir = process.env.GENERATED_DIR ? path.resolve(process.env.GENERATED_DIR) : path.join(root, 'public', 'generated');
fs.mkdirSync(uploadDir, { recursive: true });
fs.mkdirSync(generatedDir, { recursive: true });

app.set('trust proxy', String(process.env.TRUST_PROXY || 'true') === 'true');
app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use('/generated', express.static(generatedDir, { maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0 }));
app.use(express.static(path.join(root, 'public'), { maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0 }));

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false, message: { error: 'Juda ko‘p urinish. 15 daqiqadan keyin qayta urinib ko‘ring.' } });
const registerLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { error: 'Ro‘yxatdan o‘tish urinishlari cheklangan.' } });
const generateLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 60, standardHeaders: true, legacyHeaders: false, message: { error: 'Bir soatlik generatsiya limiti tugadi.' } });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = ['.jpg', '.jpeg', '.png', '.webp'].includes(path.extname(file.originalname).toLowerCase()) ? path.extname(file.originalname).toLowerCase() : '.jpg';
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 10)}${ext}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024, files: 3 },
  fileFilter: (_req, file, cb) => cb(null, /^image\/(jpeg|png|webp)$/.test(file.mimetype))
});

function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role, username: user.username }, JWT_SECRET, { expiresIn: '7d' });
}
function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: String(process.env.COOKIE_SECURE || 'false') === 'true',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/'
  });
}
function clearAuthCookie(res) { res.clearCookie(COOKIE_NAME, { path: '/' }); }
function userAccessError(user) {
  if (!user) return 'Foydalanuvchi topilmadi.';
  if (user.status === 'blocked') return 'Hisob admin tomonidan bloklangan.';
  if (user.status === 'pending') return 'Hisob admin tasdig‘ini kutmoqda.';
  if (user.status !== 'active') return 'Hisob faol emas.';
  if (user.accessUntil && new Date(user.accessUntil).getTime() < Date.now()) return 'Foydalanish muddati tugagan.';
  if (user.generationLimit !== null && Number(user.generationUsed || 0) >= Number(user.generationLimit)) return 'Generatsiya limiti tugagan.';
  return null;
}
function auth(req, res, next) {
  try {
    const token = req.cookies[COOKIE_NAME];
    if (!token) return res.status(401).json({ error: 'Tizimga kiring.' });
    const payload = jwt.verify(token, JWT_SECRET);
    const user = readStore().users.find(item => item.id === payload.sub);
    const accessError = userAccessError(user);
    if (accessError && user?.role !== 'admin') return res.status(403).json({ error: accessError });
    if (!user || user.status === 'blocked') return res.status(403).json({ error: 'Hisob bloklangan yoki mavjud emas.' });
    req.user = user;
    next();
  } catch {
    clearAuthCookie(res);
    return res.status(401).json({ error: 'Sessiya tugagan. Qayta kiring.' });
  }
}
function adminOnly(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Faqat admin uchun.' });
  next();
}
async function addLoginLog(req, entry) {
  const device = parseDevice(req.headers['user-agent']);
  await updateStore(store => {
    store.loginLogs.unshift({ id: id(), createdAt: now(), ip: clientIp(req), ...device, ...entry });
    store.loginLogs = store.loginLogs.slice(0, 3000);
  });
}
function safeUsername(value) { return String(value || '').trim().toLowerCase().replace(/[^a-z0-9_.-]/g, ''); }
function removeFiles(files) {
  Object.values(files || {}).flat().forEach(file => { try { fs.unlinkSync(file.path); } catch {} });
}

app.get('/api/health', async (_req, res) => {
  const aiStatus = await ai.getStatus();
  res.json({ ok: true, ai: aiStatus, time: now() });
});
app.get('/api/config', async (_req, res) => {
  const store = readStore();
  const aiStatus = await ai.getStatus();
  res.json({ registrationEnabled: store.settings.registrationEnabled, aiMode: aiStatus.online ? aiStatus.mode : 'offline', aiStatus, models: ai.MODELS, studios: ai.STUDIOS, poses: ai.POSES });
});

app.post('/api/auth/register', registerLimiter, async (req, res) => {
  const store = readStore();
  if (!store.settings.registrationEnabled) return res.status(403).json({ error: 'Ochiq ro‘yxatdan o‘tish o‘chirilgan.' });
  const username = safeUsername(req.body.username);
  const name = String(req.body.name || '').trim().slice(0, 80);
  const password = String(req.body.password || '');
  if (username.length < 4 || password.length < 6 || name.length < 2) return res.status(400).json({ error: 'Ism, kamida 4 belgili login va 6 belgili parol kiriting.' });
  if (store.users.some(user => user.username === username)) return res.status(409).json({ error: 'Bu login band.' });
  const user = { id: id(), username, name, passwordHash: await bcrypt.hash(password, 12), role: 'user', status: 'pending', accessUntil: null, generationLimit: 20, generationUsed: 0, createdAt: now(), updatedAt: now(), lastLoginAt: null, lastIp: null };
  await updateStore(data => data.users.push(user));
  await addLoginLog(req, { username, userId: user.id, success: true, action: 'register', reason: 'Admin tasdig‘ini kutmoqda' });
  res.status(201).json({ message: 'So‘rov yuborildi. Admin tasdiqlagach kirishingiz mumkin.' });
});

app.post('/api/auth/login', loginLimiter, async (req, res) => {
  const username = safeUsername(req.body.username);
  const password = String(req.body.password || '');
  const store = readStore();
  const user = store.users.find(item => item.username === username);
  const valid = user ? await bcrypt.compare(password, user.passwordHash) : false;
  if (!valid) {
    await addLoginLog(req, { username, userId: user?.id || null, success: false, action: 'login', reason: 'Login yoki parol noto‘g‘ri' });
    return res.status(401).json({ error: 'Login yoki parol noto‘g‘ri.' });
  }
  const accessError = userAccessError(user);
  if (accessError && user.role !== 'admin') {
    await addLoginLog(req, { username, userId: user.id, success: false, action: 'login', reason: accessError });
    return res.status(403).json({ error: accessError });
  }
  const ip = clientIp(req);
  await updateStore(data => {
    const found = data.users.find(item => item.id === user.id);
    found.lastLoginAt = now(); found.lastIp = ip; found.updatedAt = now();
  });
  await addLoginLog(req, { username, userId: user.id, success: true, action: 'login', reason: 'Kirish muvaffaqiyatli' });
  setAuthCookie(res, signToken(user));
  res.json({ user: publicUser({ ...user, lastLoginAt: now(), lastIp: ip }), redirect: user.role === 'admin' ? 'admin' : 'studio' });
});

app.post('/api/auth/logout', async (req, res) => {
  const token = req.cookies[COOKIE_NAME];
  if (token) {
    try {
      const payload = jwt.verify(token, JWT_SECRET);
      const user = readStore().users.find(item => item.id === payload.sub);
      if (user) await addLoginLog(req, { username: user.username, userId: user.id, success: true, action: 'logout', reason: 'Tizimdan chiqdi' });
    } catch {}
  }
  clearAuthCookie(res);
  res.json({ ok: true });
});
app.get('/api/auth/me', auth, async (req, res) => res.json({ user: publicUser(req.user), aiStatus: await ai.getStatus() }));

app.get('/api/projects', auth, (req, res) => {
  const projects = readStore().projects.filter(project => req.user.role === 'admin' || project.userId === req.user.id).slice(0, 100);
  res.json({ projects });
});

app.post('/api/generate', auth, generateLimiter, upload.fields([{ name: 'front', maxCount: 1 }, { name: 'back', maxCount: 1 }, { name: 'detail', maxCount: 1 }]), async (req, res) => {
  const front = req.files?.front?.[0];
  if (!front) { removeFiles(req.files); return res.status(400).json({ error: 'Kiyimning old rasmini yuklang.' }); }
  try {
    const latest = readStore().users.find(item => item.id === req.user.id);
    const accessError = userAccessError(latest);
    if (accessError && latest.role !== 'admin') throw Object.assign(new Error(accessError), { status: 403 });
    const result = await ai.generate({ modelId: req.body.modelId, studioId: req.body.studioId, poseId: req.body.poseId, category: req.body.category, style: req.body.style, quality: req.body.quality, productPath: front.path });
    const project = {
      id: id(), userId: req.user.id, username: req.user.username,
      modelId: result.model.id, modelName: result.model.name,
      studioId: result.studio.id, studioName: result.studio.name,
      poseId: result.pose.id, poseName: result.pose.name,
      category: String(req.body.category || 'Ko‘ylak'), style: String(req.body.style || 'realistic'), quality: String(req.body.quality || 'high'),
      resultUrl: result.url, provider: result.provider, aiJobId: result.jobId || null, aiDuration: result.duration || null,
      personSource: result.personSource || null, fallback: Boolean(result.fallback), fallbackReason: result.fallbackReason || null, createdAt: now()
    };
    await updateStore(store => {
      store.projects.unshift(project);
      store.projects = store.projects.slice(0, 1000);
      const user = store.users.find(item => item.id === req.user.id);
      if (user) { user.generationUsed = Number(user.generationUsed || 0) + 1; user.updatedAt = now(); }
    });
    const message = result.fallback
      ? `AI server ulanmaganligi sabab lokal demo yaratildi: ${result.fallbackReason || 'server offline'}`
      : result.provider === 'local-demo'
        ? 'Lokal AI server demo rejimida natija yaratdi. CatVTON uchun GPU rejimini yoqing.'
        : 'Lokal AI natija tayyor.';
    res.json({ project, message });
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message || 'Generatsiyada xato yuz berdi.' });
  } finally {
    removeFiles(req.files);
  }
});

app.get('/api/admin/dashboard', auth, adminOnly, async (_req, res) => {
  const store = readStore();
  const today = new Date().toISOString().slice(0, 10);
  const aiStatus = await ai.getStatus();
  res.json({
    stats: {
      users: store.users.filter(u => u.role !== 'admin').length,
      active: store.users.filter(u => u.role !== 'admin' && u.status === 'active').length,
      pending: store.users.filter(u => u.status === 'pending').length,
      blocked: store.users.filter(u => u.status === 'blocked').length,
      loginsToday: store.loginLogs.filter(l => l.action === 'login' && l.success && l.createdAt.startsWith(today)).length,
      projects: store.projects.length
    },
    aiMode: aiStatus.online ? aiStatus.mode : 'offline',
    aiStatus
  });
});
app.get('/api/admin/users', auth, adminOnly, (_req, res) => {
  res.json({ users: readStore().users.map(publicUser).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) });
});
app.post('/api/admin/users', auth, adminOnly, async (req, res) => {
  const username = safeUsername(req.body.username);
  const password = String(req.body.password || '');
  const name = String(req.body.name || '').trim().slice(0, 80);
  const store = readStore();
  if (username.length < 4 || password.length < 6 || name.length < 2) return res.status(400).json({ error: 'Ism, kamida 4 belgili login va 6 belgili parol kerak.' });
  if (store.users.some(user => user.username === username)) return res.status(409).json({ error: 'Bu login band.' });
  const user = { id: id(), username, name, passwordHash: await bcrypt.hash(password, 12), role: req.body.role === 'admin' ? 'admin' : 'user', status: req.body.status || 'active', accessUntil: req.body.accessUntil || null, generationLimit: req.body.generationLimit === '' || req.body.generationLimit == null ? null : Math.max(0, Number(req.body.generationLimit)), generationUsed: 0, createdAt: now(), updatedAt: now(), lastLoginAt: null, lastIp: null };
  await updateStore(data => data.users.push(user));
  res.status(201).json({ user: publicUser(user) });
});
app.patch('/api/admin/users/:id', auth, adminOnly, async (req, res) => {
  let updated;
  await updateStore(store => {
    const user = store.users.find(item => item.id === req.params.id);
    if (!user) return;
    if (user.id === req.user.id && req.body.status === 'blocked') throw Object.assign(new Error('O‘zingizni bloklay olmaysiz.'), { status: 400 });
    ['active', 'pending', 'blocked'].includes(req.body.status) && (user.status = req.body.status);
    if (typeof req.body.name === 'string' && req.body.name.trim()) user.name = req.body.name.trim().slice(0, 80);
    if ('accessUntil' in req.body) user.accessUntil = req.body.accessUntil || null;
    if ('generationLimit' in req.body) user.generationLimit = req.body.generationLimit === '' || req.body.generationLimit == null ? null : Math.max(0, Number(req.body.generationLimit));
    if (req.body.resetUsage === true) user.generationUsed = 0;
    user.updatedAt = now(); updated = publicUser(user);
  }).catch(error => { throw error; });
  if (!updated) return res.status(404).json({ error: 'Foydalanuvchi topilmadi.' });
  res.json({ user: updated });
});
app.post('/api/admin/users/:id/reset-password', auth, adminOnly, async (req, res) => {
  const password = String(req.body.password || '');
  if (password.length < 6) return res.status(400).json({ error: 'Yangi parol kamida 6 belgidan iborat bo‘lsin.' });
  let found = false;
  await updateStore(async store => {
    const user = store.users.find(item => item.id === req.params.id);
    if (!user) return;
    found = true; user.passwordHash = await bcrypt.hash(password, 12); user.updatedAt = now();
  });
  if (!found) return res.status(404).json({ error: 'Foydalanuvchi topilmadi.' });
  res.json({ ok: true });
});
app.get('/api/admin/login-logs', auth, adminOnly, (req, res) => {
  const limit = Math.min(500, Math.max(1, Number(req.query.limit || 200)));
  res.json({ logs: readStore().loginLogs.slice(0, limit) });
});
app.get('/api/admin/projects', auth, adminOnly, (_req, res) => res.json({ projects: readStore().projects.slice(0, 300) }));

app.get('/api/ai/status', auth, async (_req, res) => res.json({ status: await ai.getStatus() }));
app.get('/api/admin/ai/status', auth, adminOnly, async (_req, res) => res.json({ status: await ai.getStatus() }));
app.get('/api/admin/ai/jobs', auth, adminOnly, async (req, res) => {
  try {
    const jobs = await ai.getJobs(req.query.limit || 100);
    res.json({ jobs });
  } catch (error) {
    res.status(503).json({ error: error.message, jobs: [] });
  }
});
app.get('/api/admin/settings', auth, adminOnly, (_req, res) => res.json({ settings: readStore().settings }));
app.patch('/api/admin/settings', auth, adminOnly, async (req, res) => {
  let settings;
  await updateStore(store => {
    if (typeof req.body.registrationEnabled === 'boolean') store.settings.registrationEnabled = req.body.registrationEnabled;
    settings = store.settings;
  });
  res.json({ settings });
});

app.use('/api', (req, res) => res.status(404).json({ error: 'API manzili topilmadi.' }));
app.use((_req, res) => res.sendFile(path.join(root, 'public', 'index.html')));
app.use((error, _req, res, _next) => {
  if (error instanceof multer.MulterError) return res.status(400).json({ error: error.code === 'LIMIT_FILE_SIZE' ? 'Rasm 10 MB dan katta.' : 'Rasm yuklashda xato.' });
  console.error(error);
  res.status(error.status || 500).json({ error: error.message || 'Server xatosi.' });
});

ensureStore().then(() => {
  app.listen(PORT, async () => {
    const status = await ai.getStatus();
    console.log(`Kiyimchi: http://localhost:${PORT} | Local AI: ${status.online ? status.mode : 'offline'} (${status.url})`);
  });
}).catch(error => { console.error(error); process.exit(1); });
