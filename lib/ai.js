const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const publicDir = path.join(__dirname, '..', 'public');
const generatedDir = process.env.GENERATED_DIR ? path.resolve(process.env.GENERATED_DIR) : path.join(publicDir, 'generated');
const aiServerUrl = String(process.env.AI_SERVER_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
const aiServerToken = process.env.AI_SERVER_TOKEN || 'change-me-local-token';
const fallbackDemo = String(process.env.AI_FALLBACK_DEMO || 'true').toLowerCase() !== 'false';

const MODELS = [
  { id: 'malika', name: 'Malika', image: '/assets/model-1.jpg', description: 'Jigarrang uzun soch, nafis klassik qiyofa' },
  { id: 'sofiya', name: 'Sofiya', image: '/assets/model-2.jpg', description: 'Zamonaviy va ishonchli moda qiyofasi' },
  { id: 'zarina', name: 'Zarina', image: '/assets/model-3.jpg', description: 'Yumshoq premium katalog uslubi' },
  { id: 'amira', name: 'Amira', image: '/assets/model-4.jpg', description: 'Minimalistik va professional obraz' }
];

const STUDIOS = [
  { id: 'white', name: 'Oq studio', image: '/assets/studio-white.jpg' },
  { id: 'beige', name: 'Bej premium studio', image: '/assets/studio-beige.jpg' },
  { id: 'boutique', name: 'Lyuks butik', image: '/assets/studio-boutique.jpg' },
  { id: 'loft', name: 'Yorug‘ loft', image: '/assets/studio-loft.jpg' },
  { id: 'gray', name: 'Kulrang professional studio', image: '/assets/studio-gray.jpg' }
];

const POSES = [
  { id: 'front', name: 'To‘g‘ri turish', icon: '♙' },
  { id: 'waist', name: 'Qo‘l belda', icon: '◇' },
  { id: 'walk', name: 'Yurish holati', icon: '→' },
  { id: 'side', name: 'Yon tomonga', icon: '◐' },
  { id: 'cross', name: 'Oyoq chalishtirib', icon: '×' },
  { id: 'turn', name: 'Yarim burilish', icon: '↶' }
];

function findById(list, value) { return list.find(item => item.id === value) || list[0]; }
function escapeXml(text) { return String(text).replace(/[<>&'\"]/g, char => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '\"': '&quot;' }[char])); }
function fileToDataUri(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  return `data:${mime};base64,${fs.readFileSync(filePath).toString('base64')}`;
}

async function getStatus(timeoutMs = 3500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${aiServerUrl}/health`, { signal: controller.signal });
    if (!response.ok) throw new Error(`AI server ${response.status}`);
    return { online: true, ...(await response.json()), url: aiServerUrl };
  } catch (error) {
    return { online: false, ready: false, mode: 'offline', url: aiServerUrl, error: error.name === 'AbortError' ? 'AI server javob bermadi' : error.message };
  } finally { clearTimeout(timer); }
}

async function getJobs(limit = 100) {
  const response = await fetch(`${aiServerUrl}/admin/jobs?limit=${Math.max(1, Math.min(500, Number(limit) || 100))}`, {
    headers: { Authorization: `Bearer ${aiServerToken}` }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.detail || data.error || `AI server ${response.status}`);
  return data.jobs || [];
}

function createFallbackDemo({ model, studio, pose, productPath, reason }) {
  const filename = `fallback-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.svg`;
  const outputPath = path.join(generatedDir, filename);
  const studioPath = path.join(publicDir, studio.image.replace(/^\//, ''));
  const modelPath = path.join(publicDir, model.image.replace(/^\//, ''));
  const productData = fileToDataUri(productPath);
  const studioData = fileToDataUri(studioPath);
  const modelData = fileToDataUri(modelPath);
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
  <svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1280" viewBox="0 0 1024 1280">
    <defs><filter id="shadow"><feDropShadow dx="0" dy="16" stdDeviation="22" flood-opacity=".22"/></filter><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#17130f" stop-opacity=".68"/></linearGradient></defs>
    <image href="${studioData}" width="1024" height="1280" preserveAspectRatio="xMidYMid slice"/>
    <g filter="url(#shadow)"><rect x="210" y="115" rx="48" width="604" height="845" fill="#fff" opacity=".94"/><image href="${modelData}" x="245" y="150" width="534" height="775" preserveAspectRatio="xMidYMid slice"/></g>
    <g filter="url(#shadow)"><rect x="36" y="870" rx="24" width="260" height="325" fill="#fff" opacity=".95"/><image href="${productData}" x="58" y="895" width="216" height="235" preserveAspectRatio="xMidYMid meet"/><text x="166" y="1165" text-anchor="middle" font-family="Arial" font-size="21" font-weight="700" fill="#382d21">Yuklangan kiyim</text></g>
    <rect y="1050" width="1024" height="230" fill="url(#fade)"/>
    <text x="512" y="1135" text-anchor="middle" font-family="Arial" font-size="38" font-weight="700" fill="#fff">${escapeXml(model.name)} · ${escapeXml(pose.name)}</text>
    <text x="512" y="1185" text-anchor="middle" font-family="Arial" font-size="25" fill="#f9e3bc">${escapeXml(studio.name)} · LOCAL DEMO</text>
    <text x="512" y="1230" text-anchor="middle" font-family="Arial" font-size="17" fill="#fff">${escapeXml(String(reason || 'AI server offline').slice(0, 90))}</text>
  </svg>`;
  fs.mkdirSync(generatedDir, { recursive: true });
  fs.writeFileSync(outputPath, svg);
  return `/generated/${filename}`;
}

async function callLocalAi({ model, studio, pose, category, productPath }) {
  const bytes = fs.readFileSync(productPath);
  const ext = path.extname(productPath).toLowerCase();
  const type = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  const body = new FormData();
  body.append('garment', new Blob([bytes], { type }), path.basename(productPath));
  body.append('model_id', model.id);
  body.append('model_name', model.name);
  body.append('pose_id', pose.id);
  body.append('pose_name', pose.name);
  body.append('studio_id', studio.id);
  body.append('studio_name', studio.name);
  body.append('category', category || 'Ko‘ylak');
  body.append('seed', String(Math.floor(Math.random() * 1000000)));

  const controller = new AbortController();
  const timeoutMs = Math.max(30_000, Number(process.env.AI_REQUEST_TIMEOUT_MS || 360_000));
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${aiServerUrl}/v1/tryon`, {
      method: 'POST', body, signal: controller.signal,
      headers: { Authorization: `Bearer ${aiServerToken}` }
    });
    if (!response.ok) {
      const contentType = response.headers.get('content-type') || '';
      const data = contentType.includes('json') ? await response.json().catch(() => ({})) : {};
      throw new Error(data.detail || data.error || `AI server xatosi: ${response.status}`);
    }
    const provider = response.headers.get('x-kiyimchi-provider') || 'local-ai';
    const jobId = response.headers.get('x-kiyimchi-job') || crypto.randomBytes(8).toString('hex');
    const duration = Number(response.headers.get('x-kiyimchi-duration') || 0);
    const personSource = response.headers.get('x-kiyimchi-person-source') || null;
    const filename = `local-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.jpg`;
    fs.mkdirSync(generatedDir, { recursive: true });
    fs.writeFileSync(path.join(generatedDir, filename), Buffer.from(await response.arrayBuffer()));
    return { url: `/generated/${filename}`, provider, jobId, duration, personSource };
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('AI server javobi uchun ajratilgan vaqt tugadi');
    throw error;
  } finally { clearTimeout(timer); }
}

async function generate({ modelId, studioId, poseId, category, style, quality, productPath }) {
  const model = findById(MODELS, modelId);
  const studio = findById(STUDIOS, studioId);
  const pose = findById(POSES, poseId);
  try {
    const local = await callLocalAi({ model, studio, pose, category, style, quality, productPath });
    return { ...local, model, studio, pose, fallback: false };
  } catch (error) {
    if (!fallbackDemo) throw error;
    return {
      url: createFallbackDemo({ model, studio, pose, productPath, reason: error.message }),
      provider: 'node-fallback-demo', model, studio, pose, fallback: true, fallbackReason: error.message
    };
  }
}

module.exports = { MODELS, STUDIOS, POSES, generate, getStatus, getJobs };
