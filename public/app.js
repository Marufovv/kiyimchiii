const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const state = {
  user: null,
  config: { models: [], studios: [], poses: [], aiMode: 'offline', aiStatus: null, registrationEnabled: true },
  modelId: 'malika', studioId: 'white', poseId: 'front',
  uploads: { front: null, back: null, detail: null },
  projects: [], adminUsers: []
};

let toastTimer;
function toast(message, type = 'normal') {
  const element = $('#toast');
  element.textContent = message;
  element.dataset.type = type;
  element.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove('show'), 3200);
}

async function api(url, options = {}) {
  const response = await fetch(url, { credentials: 'same-origin', ...options, headers: { ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), ...(options.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || 'So‘rov bajarilmadi.');
    error.status = response.status;
    throw error;
  }
  return data;
}
function formatDate(value, withTime = true) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('uz-UZ', withTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' }).format(date);
}
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
}
function currentModel() { return state.config.models.find(item => item.id === state.modelId) || state.config.models[0]; }
function currentStudio() { return state.config.studios.find(item => item.id === state.studioId) || state.config.studios[0]; }
function currentPose() { return state.config.poses.find(item => item.id === state.poseId) || state.config.poses[0]; }

function renderAiStatus(status = state.config.aiStatus) {
  const pill = $('#aiStatusPill');
  if (!pill) return;
  const online = Boolean(status?.online);
  const ready = Boolean(status?.ready);
  const mode = status?.mode || 'offline';
  const text = !online ? 'AI offline' : mode === 'catvton' ? (ready ? 'CatVTON tayyor' : 'CatVTON sozlanmagan') : 'AI demo';
  pill.className = `ai-status-pill ${!online ? 'offline' : mode === 'catvton' && ready ? 'live' : 'demo'}`;
  $('span', pill).textContent = text;
  if ($('#aiSetting')) $('#aiSetting').value = text;
}

const pageNames = {
  home: ['homePage', 'Bosh sahifa'], studio: ['studioPage', 'AI Studio'], products: ['productsPage', 'Mahsulotlar'],
  projects: ['projectsPage', 'Loyihalarim'], settings: ['settingsPage', 'Sozlamalar'], admin: ['adminPage', 'Admin panel']
};
function openPage(page) {
  if (page === 'admin' && state.user?.role !== 'admin') page = 'studio';
  const current = pageNames[page] ? page : 'studio';
  $$('.page').forEach(element => element.classList.toggle('active', element.id === pageNames[current][0]));
  $$('.nav-link').forEach(element => element.classList.toggle('active', element.dataset.page === current));
  $('#topbarTitle').textContent = pageNames[current][1];
  $('#sidebar').classList.remove('open');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (current === 'projects') loadProjects();
  if (current === 'admin') loadAdmin();
}

function openApp(user, destination = 'studio') {
  state.user = user;
  $('#loginScreen').classList.add('hidden');
  $('#app').classList.remove('hidden');
  $('#profileName').textContent = user.name || user.username;
  $('#nameSetting').value = user.name || '';
  $('#usernameSetting').value = user.username || '';
  $('#statusSetting').value = user.status === 'active' ? 'Faol' : user.status;
  $('#limitSetting').value = user.generationLimit == null ? `Cheksiz (${user.generationUsed || 0} ishlatilgan)` : `${user.generationUsed || 0} / ${user.generationLimit}`;
  $('#adminNav').classList.toggle('hidden', user.role !== 'admin');
  $('#creditCount').textContent = user.generationLimit == null ? '∞' : Math.max(0, user.generationLimit - Number(user.generationUsed || 0));
  $('#homeCredits').textContent = user.generationLimit == null ? '∞' : Math.max(0, user.generationLimit - Number(user.generationUsed || 0));
  openPage(destination === 'admin' && user.role === 'admin' ? 'admin' : 'studio');
}
function showLogin() {
  state.user = null;
  $('#app').classList.add('hidden');
  $('#loginScreen').classList.remove('hidden');
  $('#passwordInput').value = '';
}

async function loadConfig() {
  state.config = await api('/api/config');
  $('#registerOpenButton').classList.toggle('hidden', !state.config.registrationEnabled);
  renderModels(); renderStudios(); renderPoses(); renderAiStatus(state.config.aiStatus); updatePreview();
}
function renderModels() {
  $('#modelGrid').innerHTML = state.config.models.map((model, index) => `
    <button class="model-card ${model.id === state.modelId || (!state.modelId && index === 0) ? 'selected' : ''}" type="button" data-model-id="${escapeHtml(model.id)}">
      <div class="model-photo"><img src="${escapeHtml(model.image)}" alt="${escapeHtml(model.name)} modeli"><span class="selected-check">✓</span></div>
      <div class="model-copy"><strong>${escapeHtml(model.name)}</strong><small>${escapeHtml(model.description || '')}</small></div>
    </button>`).join('');
  $$('.model-card').forEach(card => card.addEventListener('click', () => {
    state.modelId = card.dataset.modelId;
    $$('.model-card').forEach(item => item.classList.toggle('selected', item === card));
    $('#resultFrame').classList.remove('has-generated-result');
    updatePreview();
  }));
}
function renderStudios() {
  $('#studioOptions').innerHTML = state.config.studios.map(studio => `
    <button class="studio-card ${studio.id === state.studioId ? 'selected' : ''}" type="button" data-studio-id="${escapeHtml(studio.id)}">
      <div class="studio-image"><img src="${escapeHtml(studio.image)}" alt="${escapeHtml(studio.name)}"><span>✓</span></div>
      <strong>${escapeHtml(studio.name)}</strong>
    </button>`).join('');
  $$('.studio-card').forEach(card => card.addEventListener('click', () => {
    state.studioId = card.dataset.studioId;
    $$('.studio-card').forEach(item => item.classList.toggle('selected', item === card));
    $('#resultFrame').classList.remove('has-generated-result');
    updatePreview();
  }));
}
function renderPoses() {
  $('#poseGrid').innerHTML = state.config.poses.map(pose => `
    <button class="pose-card ${pose.id === state.poseId ? 'selected' : ''}" type="button" data-pose-id="${escapeHtml(pose.id)}">
      <img src="/assets/pose-${escapeHtml(pose.id)}.svg" alt="${escapeHtml(pose.name)} pozasi">
      <strong>${escapeHtml(pose.name)}</strong>
      <span class="pose-selected">✓</span>
    </button>`).join('');
  $$('.pose-card').forEach(card => card.addEventListener('click', () => {
    state.poseId = card.dataset.poseId;
    $$('.pose-card').forEach(item => item.classList.toggle('selected', item === card));
    $('#resultFrame').classList.remove('has-generated-result');
    updatePreview();
  }));
}
function updatePreview() {
  const model = currentModel(), studio = currentStudio(), pose = currentPose();
  if (!model || !studio || !pose) return;
  $('#chosenModel').textContent = model.name;
  $('#chosenStudio').textContent = studio.name;
  $('#chosenPose').textContent = pose.name;
  $('#chosenCategory').textContent = $('#categorySelect').value;
  $('#resultMeta').textContent = `${model.name} · ${studio.name} · ${pose.name}`;
  $('#previewModelImage').src = model.image;
  $('#previewModelImage').alt = `${model.name} modeli`;
  $('#previewModelName').textContent = model.name;
  $('#previewStudioName').textContent = studio.name;
  $('#previewPoseName').textContent = pose.name;
  $('#previewPoseIcon').src = `/assets/pose-${pose.id}.svg`;
  $('#previewPoseIcon').alt = `${pose.name} pozasi`;
  const frame = $('#resultFrame');
  if (!frame.classList.contains('has-generated-result')) {
    frame.style.backgroundImage = `linear-gradient(90deg, rgba(24,20,16,.34), rgba(24,20,16,.02)), url("${studio.image}")`;
    frame.dataset.tone = studio.id;
    frame.dataset.pose = pose.id;
    $('#livePreview').classList.remove('hidden');
    $('#resultImage').classList.add('hidden');
  }
}

$('#loginForm').addEventListener('submit', async event => {
  event.preventDefault();
  $('#loginError').hidden = true;
  const button = event.submitter;
  button.disabled = true;
  try {
    const data = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ username: $('#loginInput').value, password: $('#passwordInput').value }) });
    openApp(data.user, data.redirect);
    toast(data.user.role === 'admin' ? 'Admin panel ochildi' : 'Kiyimchi Studio ochildi');
  } catch (error) {
    $('#loginError').textContent = error.message; $('#loginError').hidden = false;
  } finally { button.disabled = false; }
});
$('#togglePassword').addEventListener('click', () => {
  const input = $('#passwordInput'); input.type = input.type === 'password' ? 'text' : 'password'; $('#togglePassword').textContent = input.type === 'password' ? 'Ko‘rish' : 'Yashirish';
});
$('#logoutButton').addEventListener('click', async () => { try { await api('/api/auth/logout', { method: 'POST' }); } catch {} showLogin(); toast('Tizimdan chiqildi'); });
$('#registerOpenButton').addEventListener('click', () => $('#registerModal').classList.remove('hidden'));
$('#registerForm').addEventListener('submit', async event => {
  event.preventDefault(); const button = event.submitter; button.disabled = true;
  try {
    const data = await api('/api/auth/register', { method: 'POST', body: JSON.stringify({ name: $('#registerName').value, username: $('#registerUsername').value, password: $('#registerPassword').value }) });
    closeModals(); event.currentTarget.reset(); toast(data.message);
  } catch (error) { toast(error.message, 'error'); } finally { button.disabled = false; }
});

$$('.nav-link').forEach(button => button.addEventListener('click', () => openPage(button.dataset.page)));
$$('.go-studio').forEach(button => button.addEventListener('click', () => openPage('studio')));
$('#menuButton').addEventListener('click', () => $('#sidebar').classList.add('open'));
$('#closeMenu').addEventListener('click', () => $('#sidebar').classList.remove('open'));
['categorySelect', 'styleSelect', 'qualitySelect'].forEach(id => $('#' + id).addEventListener('change', () => { $('#resultFrame').classList.remove('has-generated-result'); updatePreview(); }));

function validateFile(file) {
  if (!file) return false;
  if (!file.type.startsWith('image/')) { toast('Faqat rasm faylini yuklang', 'error'); return false; }
  if (file.size > 10 * 1024 * 1024) { toast('Rasm hajmi 10 MB dan oshmasin', 'error'); return false; }
  return true;
}
function setUpload(type, file) {
  if (!validateFile(file)) return;
  const card = $('#' + type + 'Card'), preview = $('#' + type + 'Preview');
  if (state.uploads[type]?.url) URL.revokeObjectURL(state.uploads[type].url);
  const url = URL.createObjectURL(file); state.uploads[type] = { file, url };
  preview.src = url; card.classList.add('has-image');
  if (type === 'front') { $('#sourceThumb').src = url; $('#sourceChip').classList.remove('hidden'); updateProductsPage(); }
  $('#resultFrame').classList.remove('has-generated-result');
  updatePreview();
  toast('Rasm yuklandi');
}
['front', 'back', 'detail'].forEach(type => {
  const input = $('#' + type + 'Input'), card = $('#' + type + 'Card');
  input.addEventListener('change', () => setUpload(type, input.files?.[0]));
  ['dragenter', 'dragover'].forEach(name => card.addEventListener(name, event => { event.preventDefault(); card.classList.add('dragging'); }));
  ['dragleave', 'drop'].forEach(name => card.addEventListener(name, event => { event.preventDefault(); card.classList.remove('dragging'); }));
  card.addEventListener('drop', event => setUpload(type, event.dataTransfer.files?.[0]));
});
$$('.remove-image').forEach(button => button.addEventListener('click', event => {
  event.preventDefault(); event.stopPropagation(); const type = button.dataset.remove;
  if (state.uploads[type]?.url) URL.revokeObjectURL(state.uploads[type].url);
  state.uploads[type] = null; $('#' + type + 'Input').value = ''; $('#' + type + 'Preview').src = ''; $('#' + type + 'Card').classList.remove('has-image');
  if (type === 'front') { $('#sourceChip').classList.add('hidden'); updateProductsPage(); }
  $('#resultFrame').classList.remove('has-generated-result');
  updatePreview();
}));

let generating = false;
async function generateResult() {
  if (generating) return;
  if (!state.uploads.front) { toast('Avval kiyimning old rasmini yuklang', 'error'); $('#frontCard').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
  generating = true;
  const overlay = $('#generationOverlay'), button = $('#generateButton'), status = $('#resultStatus'), progress = $('#progressBar'), progressText = $('#progressText');
  overlay.classList.remove('hidden'); button.disabled = true; button.innerHTML = '<span>✦</span> AI ishlayapti...'; status.className = 'status-badge processing'; status.textContent = state.config.aiMode === 'catvton' ? 'CatVTON ishlayapti' : 'Lokal demo yaratilmoqda';
  let value = 8; progress.style.width = `${value}%`; progressText.textContent = `${value}%`;
  const timer = setInterval(() => { value = Math.min(92, value + Math.floor(Math.random() * 7) + 2); progress.style.width = `${value}%`; progressText.textContent = `${value}%`; }, 650);
  const form = new FormData();
  form.append('front', state.uploads.front.file);
  if (state.uploads.back) form.append('back', state.uploads.back.file);
  if (state.uploads.detail) form.append('detail', state.uploads.detail.file);
  form.append('modelId', state.modelId); form.append('studioId', state.studioId); form.append('poseId', state.poseId);
  form.append('category', $('#categorySelect').value); form.append('style', $('#styleSelect').value); form.append('quality', $('#qualitySelect').value.toLowerCase() === 'ultra' ? 'ultra' : 'high');
  try {
    const data = await api('/api/generate', { method: 'POST', body: form });
    clearInterval(timer); progress.style.width = '100%'; progressText.textContent = '100%';
    await new Promise(resolve => setTimeout(resolve, 350));
    $('#resultFrame').classList.add('has-generated-result'); $('#resultFrame').style.backgroundImage = 'none';
    $('#livePreview').classList.add('hidden');
    $('#resultImage').classList.remove('hidden');
    $('#resultImage').src = `${data.project.resultUrl}?v=${Date.now()}`; $('#resultImage').alt = 'Kiyimchi AI natijasi';
    status.className = 'status-badge ready'; status.textContent = data.project.provider === 'catvton-local' ? 'Haqiqiy lokal AI' : data.project.provider === 'local-demo' ? 'AI server demo' : 'Zaxira demo';
    $('#resultMeta').textContent = `${data.project.modelName} · ${data.project.studioName} · ${data.project.poseName}`;
    if (state.user.generationLimit != null) state.user.generationUsed = Number(state.user.generationUsed || 0) + 1;
    openAppFieldsOnly();
    toast(data.message);
  } catch (error) {
    clearInterval(timer); status.className = 'status-badge error'; status.textContent = 'Xato'; toast(error.message, 'error');
    if (error.status === 401 || error.status === 403) setTimeout(showLogin, 800);
  } finally {
    overlay.classList.add('hidden'); button.disabled = false; button.innerHTML = '<span>✦</span> AI bilan yaratish'; generating = false;
  }
}
function openAppFieldsOnly() {
  $('#creditCount').textContent = state.user.generationLimit == null ? '∞' : Math.max(0, state.user.generationLimit - Number(state.user.generationUsed || 0));
  $('#homeCredits').textContent = $('#creditCount').textContent;
  $('#limitSetting').value = state.user.generationLimit == null ? `Cheksiz (${state.user.generationUsed || 0} ishlatilgan)` : `${state.user.generationUsed || 0} / ${state.user.generationLimit}`;
}
$('#generateButton').addEventListener('click', generateResult);
$('#retryButton').addEventListener('click', generateResult);
$('#downloadButton').addEventListener('click', async () => {
  if (!$('#resultFrame').classList.contains('has-generated-result')) { toast('Avval AI natija yarating', 'error'); return; }
  const src = $('#resultImage').src;
  if (!src) return;
  try {
    const response = await fetch(src); const blob = await response.blob(); const url = URL.createObjectURL(blob); const link = document.createElement('a');
    link.href = url; link.download = `kiyimchi-${currentModel()?.name?.toLowerCase() || 'natija'}.${blob.type.includes('svg') ? 'svg' : 'jpg'}`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch { window.open(src, '_blank'); }
});
function updateProductsPage() {
  const container = $('#productList'), front = state.uploads.front;
  if (!front) { container.className = 'empty-panel'; container.innerHTML = '<strong>Mahsulot rasmi hali yuklanmagan</strong><span>AI Studio’da old rasmni yuklaganingizdan keyin shu yerda ko‘rinadi.</span><button class="primary-button go-studio">Rasm yuklash</button>'; $('.go-studio', container).addEventListener('click', () => openPage('studio')); return; }
  container.className = 'empty-panel product-preview-card'; container.innerHTML = `<img src="${front.url}" alt="Yuklangan kiyim"><div><span class="eyebrow dark">YUKLANGAN MAHSULOT</span><h2>${escapeHtml($('#categorySelect').value)}</h2><p>${escapeHtml(front.file.name)}</p><button class="primary-button go-studio">AI Studio’da ochish</button></div>`; $('.go-studio', container).addEventListener('click', () => openPage('studio'));
}

async function loadProjects() {
  try {
    const { projects } = await api('/api/projects'); state.projects = projects; renderProjectGrid($('#projectGallery'), projects);
  } catch (error) { toast(error.message, 'error'); }
}
function renderProjectGrid(container, projects) {
  if (!projects.length) { container.innerHTML = '<div class="empty-panel"><strong>Natija hali yaratilmagan</strong><span>AI Studio’da birinchi loyihani yarating.</span></div>'; return; }
  container.innerHTML = projects.map(project => `<article><img src="${escapeHtml(project.resultUrl)}" alt="AI natija"><div><strong>${escapeHtml(project.category)}</strong><span>${escapeHtml(project.modelName)} · ${escapeHtml(project.poseName)} · ${escapeHtml(project.studioName)}</span><small>${formatDate(project.createdAt)} · ${escapeHtml(project.provider || 'noma’lum')}${project.aiDuration ? ` · ${escapeHtml(project.aiDuration)}s` : ''}</small></div></article>`).join('');
}

function closeModals() { $$('.modal').forEach(modal => modal.classList.add('hidden')); }
$$('[data-close-modal]').forEach(button => button.addEventListener('click', closeModals));
$$('.modal').forEach(modal => modal.addEventListener('click', event => { if (event.target === modal) closeModals(); }));

async function loadAdmin() {
  if (state.user?.role !== 'admin') return;
  try {
    const [dashboard, users, logs, projects, settings] = await Promise.all([
      api('/api/admin/dashboard'), api('/api/admin/users'), api('/api/admin/login-logs?limit=250'), api('/api/admin/projects'), api('/api/admin/settings')
    ]);
    renderAdminStats(dashboard); state.adminUsers = users.users; renderAdminUsers(users.users); renderAdminLogs(logs.logs); renderProjectGrid($('#adminProjectsGrid'), projects.projects);
    $('#registrationToggle').checked = settings.settings.registrationEnabled;
    state.config.aiStatus = dashboard.aiStatus;
    renderAiStatus(dashboard.aiStatus);
    let jobs = [];
    try { jobs = (await api('/api/admin/ai/jobs?limit=150')).jobs || []; } catch {}
    renderAdminAi(dashboard.aiStatus, jobs);
  } catch (error) { toast(error.message, 'error'); }
}
function renderAdminStats(data) {
  const items = [ ['Jami foydalanuvchi', data.stats.users], ['Faol', data.stats.active], ['Tasdiq kutmoqda', data.stats.pending], ['Bloklangan', data.stats.blocked], ['Bugungi kirish', data.stats.loginsToday], ['AI loyihalar', data.stats.projects] ];
  const aiLabel = data.aiMode === 'catvton' ? 'CatVTON' : data.aiMode === 'mock' ? 'Local demo' : 'Offline';
  $('#adminStats').innerHTML = items.map(([label, value]) => `<article><span>${label}</span><strong>${value}</strong><small>AI: ${aiLabel}</small></article>`).join('');
}
function statusBadge(status) {
  const names = { active: 'Faol', pending: 'Kutilmoqda', blocked: 'Bloklangan' };
  return `<span class="user-status ${escapeHtml(status)}">${names[status] || status}</span>`;
}

function renderAdminAi(status, jobs) {
  const details = $('#aiHealthDetails');
  if (!details) return;
  const cells = [
    ['Ulanish', status?.online ? 'Online' : 'Offline'],
    ['Rejim', status?.mode || 'offline'],
    ['Tayyor', status?.ready ? 'Ha' : 'Yo‘q'],
    ['GPU', status?.gpu ? (status.gpuName || 'Bor') : 'Yo‘q'],
    ['Model yuklangan', status?.modelLoaded ? 'Ha' : 'Yo‘q'],
    ['Faol navbat', status?.activeJobs ?? 0]
  ];
  details.innerHTML = cells.map(([label, value]) => `<div><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`).join('');
  $('#modelLibraryCount').textContent = `${status?.library?.count || 0} ta surat`;
  $('#modelLibraryPath').textContent = status?.library?.directory || 'AI server offline';
  $('#adminAiJobsBody').innerHTML = jobs.length ? jobs.map(job => `<tr><td>${formatDate(job.createdAt)}</td><td><code>${escapeHtml(job.id || '—')}</code></td><td><span class="login-result ${job.status === 'completed' ? 'success' : job.status === 'failed' ? 'failed' : ''}">${escapeHtml(job.status || '—')}</span></td><td>${escapeHtml(job.model || '—')}<small>${escapeHtml(job.pose || '')}</small></td><td>${escapeHtml(job.studio || '—')}</td><td>${escapeHtml(job.provider || job.mode || '—')}</td><td>${job.durationSeconds != null ? `${escapeHtml(job.durationSeconds)}s` : '—'}</td></tr>`).join('') : '<tr><td colspan="7">AI joblar hali yo‘q yoki server offline.</td></tr>';
}
async function refreshAiAdmin() {
  try {
    const status = (await api('/api/admin/ai/status')).status;
    state.config.aiStatus = status; renderAiStatus(status);
    let jobs = [];
    try { jobs = (await api('/api/admin/ai/jobs?limit=150')).jobs || []; } catch {}
    renderAdminAi(status, jobs); toast('AI server holati yangilandi');
  } catch (error) { toast(error.message, 'error'); }
}

function renderAdminUsers(users) {
  $('#adminUsersBody').innerHTML = users.map(user => `<tr>
    <td><strong>${escapeHtml(user.name)}</strong><small>@${escapeHtml(user.username)} · ${user.role === 'admin' ? 'Admin' : 'Foydalanuvchi'}</small></td>
    <td>${statusBadge(user.status)}</td>
    <td>${user.accessUntil ? formatDate(user.accessUntil, false) : 'Cheksiz'}</td>
    <td>${user.generationUsed || 0} / ${user.generationLimit == null ? '∞' : user.generationLimit}</td>
    <td>${formatDate(user.lastLoginAt)}<small>${escapeHtml(user.lastIp || '')}</small></td>
    <td><div class="table-actions"><button data-edit-user="${user.id}">Tahrirlash</button><button data-password-user="${user.id}">Parol</button>${user.id !== state.user.id ? `<button class="${user.status === 'blocked' ? 'success-action' : 'danger-action'}" data-toggle-user="${user.id}">${user.status === 'blocked' ? 'Ochish' : 'Bloklash'}</button>` : ''}</div></td>
  </tr>`).join('');
  $$('[data-edit-user]').forEach(button => button.addEventListener('click', () => openUserModal(button.dataset.editUser)));
  $$('[data-password-user]').forEach(button => button.addEventListener('click', () => openPasswordModal(button.dataset.passwordUser)));
  $$('[data-toggle-user]').forEach(button => button.addEventListener('click', () => toggleUser(button.dataset.toggleUser)));
}
function renderAdminLogs(logs) {
  $('#adminLogsBody').innerHTML = logs.map(log => `<tr><td>${formatDate(log.createdAt)}</td><td><strong>@${escapeHtml(log.username || 'noma’lum')}</strong><small>${escapeHtml(log.action || '')}</small></td><td><span class="login-result ${log.success ? 'success' : 'failed'}">${log.success ? 'Muvaffaqiyatli' : 'Rad etildi'}</span><small>${escapeHtml(log.reason || '')}</small></td><td><code>${escapeHtml(log.ip)}</code></td><td>${escapeHtml(log.device)}</td><td>${escapeHtml(log.browser)}<small>${escapeHtml(log.os)}</small></td></tr>`).join('');
}
function openUserModal(userId = '') {
  const user = state.adminUsers.find(item => item.id === userId);
  $('#editUserId').value = user?.id || ''; $('#adminUserName').value = user?.name || ''; $('#adminUsername').value = user?.username || ''; $('#adminUsername').disabled = Boolean(user);
  $('#adminPassword').value = ''; $('#adminPassword').required = !user; $('#adminUserStatus').value = user?.status || 'active'; $('#adminAccessUntil').value = user?.accessUntil ? user.accessUntil.slice(0, 10) : ''; $('#adminGenerationLimit').value = user?.generationLimit ?? '';
  $('#userModal').classList.remove('hidden');
}
$('#newUserButton').addEventListener('click', () => openUserModal());
$('#userForm').addEventListener('submit', async event => {
  event.preventDefault(); const button = event.submitter, userId = $('#editUserId').value; button.disabled = true;
  const payload = { name: $('#adminUserName').value, username: $('#adminUsername').value, password: $('#adminPassword').value, status: $('#adminUserStatus').value, accessUntil: $('#adminAccessUntil').value || null, generationLimit: $('#adminGenerationLimit').value };
  try {
    if (userId) {
      await api(`/api/admin/users/${userId}`, { method: 'PATCH', body: JSON.stringify(payload) });
      if (payload.password) await api(`/api/admin/users/${userId}/reset-password`, { method: 'POST', body: JSON.stringify({ password: payload.password }) });
    } else await api('/api/admin/users', { method: 'POST', body: JSON.stringify(payload) });
    closeModals(); toast('Foydalanuvchi saqlandi'); await loadAdmin();
  } catch (error) { toast(error.message, 'error'); } finally { button.disabled = false; }
});
function openPasswordModal(userId) {
  const user = state.adminUsers.find(item => item.id === userId); $('#passwordUserId').value = userId; $('#newPasswordInput').value = ''; $('#passwordModalTitle').textContent = `${user?.name || 'Foydalanuvchi'} uchun yangi parol`; $('#passwordModal').classList.remove('hidden');
}
$('#passwordForm').addEventListener('submit', async event => {
  event.preventDefault(); const button = event.submitter; button.disabled = true;
  try { await api(`/api/admin/users/${$('#passwordUserId').value}/reset-password`, { method: 'POST', body: JSON.stringify({ password: $('#newPasswordInput').value }) }); closeModals(); toast('Parol yangilandi'); }
  catch (error) { toast(error.message, 'error'); } finally { button.disabled = false; }
});
async function toggleUser(userId) {
  const user = state.adminUsers.find(item => item.id === userId); if (!user) return;
  try { await api(`/api/admin/users/${userId}`, { method: 'PATCH', body: JSON.stringify({ status: user.status === 'blocked' ? 'active' : 'blocked' }) }); toast(user.status === 'blocked' ? 'Hisob ochildi' : 'Hisob bloklandi'); await loadAdmin(); }
  catch (error) { toast(error.message, 'error'); }
}
$('#registrationToggle').addEventListener('change', async event => {
  try { const data = await api('/api/admin/settings', { method: 'PATCH', body: JSON.stringify({ registrationEnabled: event.target.checked }) }); state.config.registrationEnabled = data.settings.registrationEnabled; toast('Ro‘yxatdan o‘tish sozlamasi saqlandi'); }
  catch (error) { event.target.checked = !event.target.checked; toast(error.message, 'error'); }
});
$('#refreshAdminButton').addEventListener('click', loadAdmin);
$('#refreshAiButton')?.addEventListener('click', refreshAiAdmin);
$$('.admin-tab').forEach(button => button.addEventListener('click', () => {
  $$('.admin-tab').forEach(item => item.classList.toggle('active', item === button));
  $$('.admin-panel').forEach(panel => panel.classList.toggle('active', panel.id === `admin${button.dataset.adminTab[0].toUpperCase() + button.dataset.adminTab.slice(1)}Panel`));
}));

async function bootstrap() {
  try { await loadConfig(); } catch (error) { toast(`Sozlama yuklanmadi: ${error.message}`, 'error'); }
  try { const data = await api('/api/auth/me'); openApp(data.user, data.user.role === 'admin' ? 'admin' : 'studio'); }
  catch { showLogin(); }
}
bootstrap();
