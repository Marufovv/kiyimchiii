const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');

const dataRoot = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, '..', 'data');
const dataPath = path.join(dataRoot, 'store.json');
const tempPath = `${dataPath}.tmp`;
let queue = Promise.resolve();

function now() { return new Date().toISOString(); }
function id() { return crypto.randomUUID(); }

function baseStore() {
  return {
    version: 1,
    settings: { registrationEnabled: true, appName: 'Kiyimchi', createdAt: now() },
    users: [],
    loginLogs: [],
    projects: []
  };
}

async function ensureStore() {
  fs.mkdirSync(path.dirname(dataPath), { recursive: true });
  if (!fs.existsSync(dataPath)) {
    const store = baseStore();
    store.users.push({
      id: id(), username: 'mohi1234', name: 'Kiyimchi Admin',
      passwordHash: await bcrypt.hash('200810', 12), role: 'admin', status: 'active',
      accessUntil: null, generationLimit: null, generationUsed: 0,
      createdAt: now(), updatedAt: now(), lastLoginAt: null, lastIp: null
    });
    store.users.push({
      id: id(), username: 'demo', name: 'Demo foydalanuvchi',
      passwordHash: await bcrypt.hash('1234', 12), role: 'user', status: 'active',
      accessUntil: null, generationLimit: 50, generationUsed: 0,
      createdAt: now(), updatedAt: now(), lastLoginAt: null, lastIp: null
    });
    await writeStore(store);
  }
}

function readStore() {
  try {
    return JSON.parse(fs.readFileSync(dataPath, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return baseStore();
    throw error;
  }
}

async function writeStore(store) {
  queue = queue.then(async () => {
    fs.writeFileSync(tempPath, JSON.stringify(store, null, 2));
    fs.renameSync(tempPath, dataPath);
  });
  return queue;
}

async function updateStore(mutator) {
  const store = readStore();
  const result = await mutator(store);
  await writeStore(store);
  return result;
}

function publicUser(user) {
  if (!user) return null;
  const { passwordHash, ...safe } = user;
  return safe;
}

module.exports = { ensureStore, readStore, updateStore, publicUser, id, now };
