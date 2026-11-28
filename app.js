// ==========================================
// ESTADO GLOBAL & CONFIGURAÇÕES
// ==========================================
const STORAGE_KEY = 'caixapro_loja_data_v1';
const GIST_CFG_KEY = 'caixapro_gist_cfg_v1';
const USER_INDEX_GIST_KEY = 'caixapro_user_index_gist_id_v1';
const SESSION_USER_KEY = 'caixapro_username_v1';
const PIN_HASH_KEY = 'caixapro_pin_hash_v1';
const THEME_KEY = 'caixapro_theme_v1';

let appState = {
  transactions: [],
  categories: [],
  shortcuts: [],
  deletedIds: {},
  updatedAt: 0
};

let currentPeriod = 'month';
let currentTxType = 'income';
let pinBuffer = '';
let charts = { income: null, expense: null, evolution: null };

let isSyncingGist = false;
let hasPendingCloudPush = false;
let lastInteractionAt = Date.now();
let syncTimer = null;
let pollInterval = null;

// ==========================================
// INICIALIZAÇÃO
// ==========================================
document.addEventListener('DOMContentLoaded', async () => {
  initTheme();
  checkPinLock();
  loadLocalData();

  if (appState.categories.length === 0 && appState.transactions.length === 0) {
    loadDemoData(false);
  }

  setPeriod('month');
  updateHeaderUserBadge();
  lucide.createIcons();
  registerServiceWorker();

  const gistCfg = getGistConfig();
  if (gistCfg.token && gistCfg.gistId) {
    document.getElementById('btn-sync-now').classList.remove('hidden');
    await syncWithGist({ pushIfDirty: false, silent: true });
    startRealtimePolling();
  }
});

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./service-worker.js').catch(() => {});
  }
}

function updateHeaderUserBadge() {
  const username = getActiveUsername();
  const cfg = getGistConfig();
  const badge = document.getElementById('header-username-badge');
  const text = document.getElementById('header-username-text');
  if (!badge || !text) return;

  if (username && cfg.token && cfg.gistId) {
    text.textContent = `@${username}`;
    badge.classList.remove('hidden');
  } else {
    text.textContent = '';
    badge.classList.add('hidden');
  }
}

function updateAuthModalPanels() {
  const username = getActiveUsername();
  const cfg = getGistConfig();
  const isLogged = Boolean(username && cfg.token && cfg.gistId);

  const loginPanel = document.getElementById('auth-login-panel');
  const loggedPanel = document.getElementById('auth-logged-panel');
  const display = document.getElementById('logged-user-display');
  const gistInput = document.getElementById('cfg-gist-id');

  if (loginPanel) loginPanel.classList.toggle('hidden', isLogged);
  if (loggedPanel) loggedPanel.classList.toggle('hidden', !isLogged);
  if (display) display.textContent = `@${username}`;
  if (gistInput) gistInput.value = cfg.gistId || '';
}

function toggleFieldVisibility(inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input) return;

  const isPassword = input.type === 'password';
  input.type = isPassword ? 'text' : 'password';

  const icon = btn.querySelector('i, svg');
  if (icon) {
    icon.setAttribute('data-lucide', isPassword ? 'eye-off' : 'eye');
    lucide.createIcons();
  }
}

// ==========================================
// TEMA & PIN DE SEGURANÇA
// ==========================================
function initTheme() {
  const saved = localStorage.getItem(THEME_KEY) || 'dark';
  document.documentElement.classList.toggle('dark', saved === 'dark');
}

function toggleTheme() {
  const isDark = document.documentElement.classList.toggle('dark');
  localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
  renderCharts();
}

function simpleHash(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  return hash.toString();
}

async function hashPasswordSHA256(password) {
  const cleanPass = String(password || '');
  if (window.crypto && window.crypto.subtle) {
    const encoder = new TextEncoder();
    const data = encoder.encode(cleanPass);
    const digest = await window.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return simpleHash(cleanPass);
}

function checkPinLock() {
  const savedHash = localStorage.getItem(PIN_HASH_KEY);
  if (savedHash) {
    document.getElementById('pin-lock-screen').classList.remove('hidden');
  }
}

function enterPinDigit(digit) {
  if (pinBuffer.length >= 4) return;
  pinBuffer += digit;
  updatePinDots();

  if (pinBuffer.length === 4) {
    const savedHash = localStorage.getItem(PIN_HASH_KEY);
    if (simpleHash(pinBuffer) === savedHash) {
      document.getElementById('pin-lock-screen').classList.add('hidden');
      pinBuffer = '';
      updatePinDots();
    } else {
      document.getElementById('pin-error').textContent = 'PIN incorreto';
      setTimeout(() => {
        pinBuffer = '';
        updatePinDots();
        document.getElementById('pin-error').textContent = '';
      }, 700);
    }
  }
}

function backspacePin() {
  pinBuffer = pinBuffer.slice(0, -1);
  updatePinDots();
}

function clearPinInput() {
  pinBuffer = '';
  updatePinDots();
}

function updatePinDots() {
  const dots = document.getElementById('pin-dots').children;
  for (let i = 0; i < 4; i++) {
    dots[i].className = i < pinBuffer.length
      ? 'w-4 h-4 rounded-full bg-emerald-400 border border-emerald-400 transition'
      : 'w-4 h-4 rounded-full border border-zinc-600 bg-transparent transition';
  }
}

function savePinConfig() {
  const val = document.getElementById('cfg-pin').value.trim();
  if (!/^\d{4}$/.test(val)) {
    showToast('O PIN deve conter 4 números.');
    return;
  }
  localStorage.setItem(PIN_HASH_KEY, simpleHash(val));
  document.getElementById('cfg-pin').value = '';
  showToast('PIN ativado com sucesso!');
}

function removePinConfig() {
  localStorage.removeItem(PIN_HASH_KEY);
  showToast('Bloqueio por PIN removido.');
}

// ==========================================
// METADADOS, MERGE & EXCLUSÃO RASTREADA
// ==========================================
function ensureSyncMeta(state) {
  const now = Date.now();
  return {
    transactions: (state.transactions || []).map(t => ({ ...t, updatedAt: t.updatedAt || now })),
    categories: (state.categories || []).map(c => ({ ...c, updatedAt: c.updatedAt || now })),
    shortcuts: (state.shortcuts || []).map(s => ({ ...s, updatedAt: s.updatedAt || now })),
    deletedIds: state.deletedIds || {},
    updatedAt: state.updatedAt || now
  };
}

function markDeleted(id) {
  appState.deletedIds = appState.deletedIds || {};
  appState.deletedIds[id] = Date.now();
}

function mergeEntityArray(localArr = [], remoteArr = [], deletedIds = {}) {
  const map = new Map();

  for (const item of localArr) {
    const itemTs = item.updatedAt || 0;
    const delTs = deletedIds[item.id] || 0;
    if (delTs > itemTs) continue;
    map.set(item.id, { ...item, updatedAt: itemTs });
  }

  for (const remoteItem of remoteArr) {
    const remoteTs = remoteItem.updatedAt || 0;
    const delTs = deletedIds[remoteItem.id] || 0;
    if (delTs > remoteTs) {
      map.delete(remoteItem.id);
      continue;
    }

    const existing = map.get(remoteItem.id);
    if (!existing || remoteTs > (existing.updatedAt || 0)) {
      map.set(remoteItem.id, { ...remoteItem, updatedAt: remoteTs });
    }
  }

  return Array.from(map.values());
}

function mergeAppStates(localState, remoteState) {
  const loc = ensureSyncMeta(localState);
  const rem = ensureSyncMeta(remoteState);

  const mergedDeleted = { ...loc.deletedIds };
  for (const [id, ts] of Object.entries(rem.deletedIds)) {
    if (!mergedDeleted[id] || ts > mergedDeleted[id]) {
      mergedDeleted[id] = ts;
    }
  }

  const cutoff = Date.now() - (90 * 24 * 60 * 60 * 1000);
  for (const [id, ts] of Object.entries(mergedDeleted)) {
    if (ts < cutoff) delete mergedDeleted[id];
  }

  return {
    transactions: mergeEntityArray(loc.transactions, rem.transactions, mergedDeleted),
    categories: mergeEntityArray(loc.categories, rem.categories, mergedDeleted),
    shortcuts: mergeEntityArray(loc.shortcuts, rem.shortcuts, mergedDeleted),
    deletedIds: mergedDeleted,
    updatedAt: Math.max(loc.updatedAt || 0, rem.updatedAt || 0)
  };
}

function statesAreEqual(a, b) {
  return JSON.stringify(ensureSyncMeta(a)) === JSON.stringify(ensureSyncMeta(b));
}

// ==========================================
// AUTENTICAÇÃO POR USUÁRIO + SENHA VIA GIST
// ==========================================
function githubHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    Accept: 'application/vnd.github+json'
  };
}

function getActiveUsername() {
  return localStorage.getItem(SESSION_USER_KEY) || '';
}

async function findOrCreateUserIndexGist(token) {
  let indexGistId = localStorage.getItem(USER_INDEX_GIST_KEY) || '';

  if (indexGistId) {
    const checkRes = await fetch(`https://api.github.com/gists/${indexGistId}?_t=${Date.now()}`, {
      headers: githubHeaders(token),
      cache: 'no-store'
    });
    if (checkRes.ok) {
      const data = await checkRes.json();
      const file = data.files && data.files['caixapro-users.json'];
      return {
        gistId: indexGistId,
        usersMap: file && file.content ? JSON.parse(file.content) : {}
      };
    }
  }

  const listRes = await fetch(`https://api.github.com/gists?per_page=100&_t=${Date.now()}`, {
    headers: githubHeaders(token),
    cache: 'no-store'
  });

  if (listRes.ok) {
    const gists = await listRes.json();
    const found = gists.find(g => g.files && g.files['caixapro-users.json']);
    if (found) {
      localStorage.setItem(USER_INDEX_GIST_KEY, found.id);
      const content = found.files['caixapro-users.json'].content;
      return {
        gistId: found.id,
        usersMap: content ? JSON.parse(content) : {}
      };
    }
  }

  const createRes = await fetch('https://api.github.com/gists', {
    method: 'POST',
    headers: githubHeaders(token),
    body: JSON.stringify({
      description: 'CaixaPro - Índice de Usuários',
      public: false,
      files: {
        'caixapro-users.json': {
          content: JSON.stringify({}, null, 2)
        }
      }
    })
  });

  if (!createRes.ok) throw new Error('Não foi possível criar o índice de usuários.');
  const created = await createRes.json();
  localStorage.setItem(USER_INDEX_GIST_KEY, created.id);
  return { gistId: created.id, usersMap: {} };
}

async function authenticateOrRegisterUser({ token, username, password, mode = 'login' }) {
  const cleanUser = String(username || '').trim().toLowerCase();
  const cleanPass = String(password || '').trim();

  if (!token) throw new Error('Informe o Access Token do GitHub.');
  if (!cleanUser || cleanUser.length < 3) {
    throw new Error('O nome de usuário deve ter pelo menos 3 caracteres.');
  }
  if (!cleanPass || cleanPass.length < 4) {
    throw new Error('A senha deve ter pelo menos 4 caracteres.');
  }

  const passHash = await hashPasswordSHA256(cleanPass);
  const { gistId: indexGistId, usersMap } = await findOrCreateUserIndexGist(token);
  const existingRecord = usersMap[cleanUser];

  if (mode === 'register') {
    if (existingRecord) {
      throw new Error('Esse nome de usuário já existe. Use a opção Entrar.');
    }

    const dataGistRes = await fetch('https://api.github.com/gists', {
      method: 'POST',
      headers: githubHeaders(token),
      body: JSON.stringify({
        description: `CaixaPro - Dados de ${cleanUser}`,
        public: false,
        files: {
          'financeiro-loja.json': {
            content: JSON.stringify(ensureSyncMeta(appState), null, 2)
          }
        }
      })
    });

    if (!dataGistRes.ok) throw new Error('Falha ao criar o Gist de dados do usuário.');
    const createdDataGist = await dataGistRes.json();

    usersMap[cleanUser] = {
      gistId: createdDataGist.id,
      passHash,
      createdAt: Date.now()
    };

    const patchIndexRes = await fetch(`https://api.github.com/gists/${indexGistId}`, {
      method: 'PATCH',
      headers: githubHeaders(token),
      body: JSON.stringify({
        description: 'CaixaPro - Índice de Usuários',
        public: false,
        files: {
          'caixapro-users.json': {
            content: JSON.stringify(usersMap, null, 2)
          }
        }
      })
    });

    if (!patchIndexRes.ok) throw new Error('Falha ao salvar usuário no índice.');

    localStorage.setItem(SESSION_USER_KEY, cleanUser);
    localStorage.setItem(GIST_CFG_KEY, JSON.stringify({ token, gistId: createdDataGist.id }));
    return { username: cleanUser, gistId: createdDataGist.id };
  }

  if (!existingRecord) {
    throw new Error('Usuário não encontrado. Cadastre-o primeiro.');
  }
  if (existingRecord.passHash !== passHash) {
    throw new Error('Senha incorreta para este usuário.');
  }

  localStorage.setItem(SESSION_USER_KEY, cleanUser);
  localStorage.setItem(GIST_CFG_KEY, JSON.stringify({ token, gistId: existingRecord.gistId }));
  return { username: cleanUser, gistId: existingRecord.gistId };
}

async function handleUserAuthSubmit(mode = 'login') {
  const tokenEl = document.getElementById('cfg-gist-token');
  const userEl = document.getElementById('cfg-username');
  const passEl = document.getElementById('cfg-password');

  const token = tokenEl ? tokenEl.value.trim() : getGistConfig().token;
  const username = userEl ? userEl.value.trim() : '';
  const password = passEl ? passEl.value : '';

  try {
    setSyncStatus('syncing', 'Autenticando...');
    const session = await authenticateOrRegisterUser({ token, username, password, mode });

    if (passEl) passEl.value = '';
    updateHeaderUserBadge();
    updateAuthModalPanels();

    document.getElementById('btn-sync-now').classList.remove('hidden');
    hasPendingCloudPush = false;

    await syncWithGist({ pushIfDirty: false, silent: false });
    startRealtimePolling();
    closeModal('modal-settings');
    showToast(`Conectado como @${session.username}!`);
  } catch (err) {
    setSyncStatus('error', 'Falha no login');
    showToast(err.message || 'Erro ao autenticar.');
  }
}

function logoutGistSession() {
  stopRealtimePolling();
  hasPendingCloudPush = false;
  localStorage.removeItem(SESSION_USER_KEY);
  localStorage.removeItem(GIST_CFG_KEY);

  const tokenEl = document.getElementById('cfg-gist-token');
  const userEl = document.getElementById('cfg-username');
  const passEl = document.getElementById('cfg-password');
  if (tokenEl) tokenEl.value = '';
  if (userEl) userEl.value = '';
  if (passEl) passEl.value = '';

  updateHeaderUserBadge();
  updateAuthModalPanels();
  document.getElementById('btn-sync-now').classList.add('hidden');
  setSyncStatus('local', 'Armazenamento Local');
  showToast('Sessão encerrada.');
}

// ==========================================
// PERSISTÊNCIA LOCAL & SYNC ADAPTATIVO
// ==========================================
function touchUserActivity() {
  lastInteractionAt = Date.now();
  if (document.visibilityState === 'visible') {
    const cfg = getGistConfig();
    if (cfg.token && cfg.gistId && !isSyncingGist) {
      startRealtimePolling();
    }
  }
}

['pointerdown', 'keydown', 'scroll'].forEach(evt => {
  window.addEventListener(evt, touchUserActivity, { passive: true });
});

function loadLocalData() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try {
      appState = ensureSyncMeta(JSON.parse(raw));
    } catch (e) {
      console.error('Erro ao ler localStorage', e);
      appState = ensureSyncMeta({});
    }
  } else {
    appState = ensureSyncMeta({});
  }
}

function saveLocalOnly() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
}

async function persistData(syncCloud = true) {
  appState.updatedAt = Date.now();
  saveLocalOnly();
  renderAll();

  if (syncCloud) {
    hasPendingCloudPush = true;
    const cfg = getGistConfig();
    if (cfg.token && cfg.gistId) {
      scheduleGistSync(1200);
    }
  }
}

function scheduleGistSync(delayMs = 1200) {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncWithGist({ pushIfDirty: true, silent: true });
  }, delayMs);
}

function getCurrentPollIntervalMs() {
  const idleMs = Date.now() - lastInteractionAt;
  return idleMs > 120000 ? 30000 : 10000;
}

function startRealtimePolling() {
  stopRealtimePolling();
  const cfg = getGistConfig();
  if (!cfg.token || !cfg.gistId) return;

  const intervalMs = getCurrentPollIntervalMs();
  pollInterval = setInterval(() => {
    const hasOpenModal = document.querySelector(
      '#modal-transaction:not(.hidden), #modal-categories:not(.hidden), #modal-shortcuts:not(.hidden), #modal-settings:not(.hidden)'
    );
    if (document.visibilityState === 'visible' && !hasOpenModal && !isSyncingGist) {
      syncWithGist({ pushIfDirty: hasPendingCloudPush, silent: true });
    }
  }, intervalMs);
}

function stopRealtimePolling() {
  if (pollInterval) {
    clearInterval(pollInterval);
    pollInterval = null;
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    lastInteractionAt = Date.now();
    const cfg = getGistConfig();
    if (cfg.token && cfg.gistId && !isSyncingGist) {
      syncWithGist({ pushIfDirty: hasPendingCloudPush, silent: true });
      startRealtimePolling();
    }
  } else {
    stopRealtimePolling();
  }
});

window.addEventListener('focus', () => {
  lastInteractionAt = Date.now();
  const cfg = getGistConfig();
  if (cfg.token && cfg.gistId && !isSyncingGist) {
    syncWithGist({ pushIfDirty: hasPendingCloudPush, silent: true });
    startRealtimePolling();
  }
});

function getGistConfig() {
  try {
    return JSON.parse(localStorage.getItem(GIST_CFG_KEY)) || { token: '', gistId: '' };
  } catch {
    return { token: '', gistId: '' };
  }
}

function setSyncStatus(state, text) {
  const dot = document.getElementById('sync-dot');
  const label = document.getElementById('sync-text');
  label.textContent = text;
  dot.className = 'w-2 h-2 rounded-full ' + (
    state === 'ok' ? 'bg-emerald-500' :
    state === 'syncing' ? 'bg-amber-400 animate-pulse' :
    state === 'error' ? 'bg-red-500' : 'bg-zinc-400'
  );
}

async function manualSyncGist() {
  clearTimeout(syncTimer);
  await syncWithGist({ pushIfDirty: true, silent: false });
}

async function syncWithGist({ pushIfDirty = false, silent = false } = {}) {
  const cfg = getGistConfig();
  if (!cfg.token || !cfg.gistId || isSyncingGist) return;

  isSyncingGist = true;
  if (!silent) setSyncStatus('syncing', 'Sincronizando...');

  try {
    let remoteState = null;

    const res = await fetch(`https://api.github.com/gists/${cfg.gistId}?_t=${Date.now()}`, {
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        Accept: 'application/vnd.github+json'
      },
      cache: 'no-store'
    });

    if (!res.ok) throw new Error('Falha ao buscar Gist');

    const data = await res.json();
    const file = data.files && data.files['financeiro-loja.json'];

    if (file && file.content) {
      remoteState = ensureSyncMeta(JSON.parse(file.content));
      const merged = mergeAppStates(appState, remoteState);
      const changedLocally = !statesAreEqual(merged, appState);

      appState = merged;
      saveLocalOnly();

      if (changedLocally) {
        renderAll();
        if (silent) showToast('Extrato e gráficos atualizados!');
      }
    }

    const differsFromRemote = !remoteState || !statesAreEqual(appState, remoteState);
    const shouldPush = pushIfDirty && differsFromRemote;

    if (shouldPush) {
      appState.updatedAt = Date.now();
      saveLocalOnly();

      const activeUser = getActiveUsername();
      const payload = {
        description: activeUser
          ? `CaixaPro - Backup de ${activeUser}`
          : 'CaixaPro - Backup Financeiro da Loja',
        public: false,
        files: {
          'financeiro-loja.json': {
            content: JSON.stringify(appState, null, 2)
          }
        }
      };

      const pushRes = await fetch(`https://api.github.com/gists/${cfg.gistId}`, {
        method: 'PATCH',
        headers: githubHeaders(cfg.token),
        body: JSON.stringify(payload)
      });

      if (!pushRes.ok) throw new Error('Erro na API GitHub');
    }

    hasPendingCloudPush = false;
    const activeUser = getActiveUsername();
    setSyncStatus('ok', activeUser ? `Sincronizado (${activeUser})` : 'Sincronizado (Gist)');
  } catch (err) {
    setSyncStatus('error', navigator.onLine ? 'Erro Gist' : 'Offline (Local)');
    if (!silent) showToast('Salvo localmente. Tentaremos sincronizar novamente.');
  } finally {
    isSyncingGist = false;
  }
}

// ==========================================
// DADOS DE EXEMPLO & BACKUP MANUAL
// ==========================================
function loadDemoData(notify = true) {
  const now = new Date();
  const ts = Date.now();
  const iso = (daysAgo) => {
    const d = new Date(now);
    d.setDate(d.getDate() - daysAgo);
    return d.toISOString().slice(0, 16);
  };

  appState = ensureSyncMeta({
    updatedAt: ts,
    deletedIds: {},
    categories: [
      { id: 'cat-1', name: 'iFood', type: 'income', fee: 27, updatedAt: ts },
      { id: 'cat-2', name: '99Food', type: 'income', fee: 18, updatedAt: ts },
      { id: 'cat-3', name: 'Balcão / Pix', type: 'income', fee: 0, updatedAt: ts },
      { id: 'cat-4', name: 'Mercado / Insumos', type: 'expense', fee: 0, updatedAt: ts },
      { id: 'cat-5', name: 'Motoboy', type: 'expense', fee: 0, updatedAt: ts },
      { id: 'cat-6', name: 'Taxas & Descontos', type: 'expense', fee: 0, updatedAt: ts }
    ],
    shortcuts: [
      { id: 'sc-1', label: '+ Venda iFood', categoryId: 'cat-1', amount: null, updatedAt: ts },
      { id: 'sc-2', label: '+ Pix Balcão', categoryId: 'cat-3', amount: null, updatedAt: ts },
      { id: 'sc-3', label: '- Diária Motoboy R$ 60', categoryId: 'cat-5', amount: 60, updatedAt: ts }
    ],
    transactions: [
      { id: 'tx-1', type: 'income', categoryId: 'cat-3', amount: 420.00, desc: 'Vendas balcão turno noite', date: iso(0), paid: true, updatedAt: ts },
      { id: 'tx-2', type: 'income', categoryId: 'cat-1', amount: 300.00, desc: 'Pedidos iFood (Bruto)', date: iso(0), paid: false, updatedAt: ts },
      { id: 'tx-3', type: 'expense', categoryId: 'cat-6', amount: 81.00, desc: 'Taxa automática iFood (27%)', date: iso(0), paid: false, updatedAt: ts },
      { id: 'tx-4', type: 'expense', categoryId: 'cat-4', amount: 152.50, desc: 'Compra de embalagens e refrigerantes', date: iso(1), paid: true, updatedAt: ts },
      { id: 'tx-5', type: 'expense', categoryId: 'cat-5', amount: 60.00, desc: 'Diária motoboy entrega', date: iso(1), paid: true, updatedAt: ts },
      { id: 'tx-6', type: 'income', categoryId: 'cat-2', amount: 250.00, desc: 'Repasse 99Food', date: iso(2), paid: true, updatedAt: ts }
    ]
  });

  persistData(false);
  if (notify) showToast('Dados de exemplo restaurados.');
}

function clearAllData() {
  if (!confirm('Tem certeza que deseja apagar TODOS os lançamentos?')) return;
  appState.transactions.forEach(t => markDeleted(t.id));
  appState.transactions = [];
  persistData();
  closeModal('modal-settings');
  showToast('Todos os lançamentos foram apagados.');
}

function exportBackup() {
  const blob = new Blob([JSON.stringify(appState, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `backup-loja-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function importBackup(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      if (parsed.transactions && parsed.categories) {
        appState = mergeAppStates(appState, ensureSyncMeta(parsed));
        persistData();
        closeModal('modal-settings');
        showToast('Backup importado e mesclado com sucesso!');
      } else {
        alert('Arquivo JSON inválido.');
      }
    } catch {
      alert('Erro ao ler o arquivo.');
    }
  };
  reader.readAsText(file);
}

// ==========================================
// FORMATAÇÃO & HELPERS
// ==========================================
function formatBRL(value) {
  return Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function parseBRLInput(str) {
  const clean = str.replace(/\D/g, '');
  return (parseInt(clean || '0', 10)) / 100;
}

function handleAmountInput(input) {
  const val = parseBRLInput(input.value);
  input.value = val > 0 ? formatBRL(val) : '';
  updateFeePreview();
}

function getCategoryById(id) {
  return appState.categories.find(c => c.id === id) || { name: 'Sem Categoria', type: 'income', fee: 0 };
}

function showToast(msg) {
  const toast = document.getElementById('toast');
  document.getElementById('toast-msg').textContent = msg;
  toast.classList.remove('opacity-0');
  setTimeout(() => toast.classList.add('opacity-0'), 2500);
}

// ==========================================
// FILTRO DE PERÍODO
// ==========================================
function setPeriod(period) {
  currentPeriod = period;
  document.querySelectorAll('.period-btn').forEach(btn => {
    const active = btn.dataset.period === period;
    btn.className = active
      ? 'period-btn px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap bg-emerald-500 text-zinc-950 transition'
      : 'period-btn px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition';
  });

  const customRange = document.getElementById('custom-date-range');
  if (period === 'custom') {
    customRange.classList.remove('hidden');
    customRange.classList.add('grid');
  } else {
    customRange.classList.add('hidden');
    customRange.classList.remove('grid');
  }
  renderAll();
}

function getFilteredTransactions() {
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  return appState.transactions.filter(tx => {
    const txDate = new Date(tx.date);

    if (currentPeriod === 'today') {
      return txDate >= startOfDay;
    }
    if (currentPeriod === 'week') {
      const weekAgo = new Date(startOfDay);
      weekAgo.setDate(weekAgo.getDate() - 7);
      return txDate >= weekAgo;
    }
    if (currentPeriod === 'month') {
      return txDate.getMonth() === now.getMonth() && txDate.getFullYear() === now.getFullYear();
    }
    if (currentPeriod === 'last_month') {
      const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      return txDate.getMonth() === lastMonth.getMonth() && txDate.getFullYear() === lastMonth.getFullYear();
    }
    if (currentPeriod === 'custom') {
      const s = document.getElementById('filter-start-date').value;
      const e = document.getElementById('filter-end-date').value;
      if (s && txDate < new Date(s + 'T00:00:00')) return false;
      if (e && txDate > new Date(e + 'T23:59:59')) return false;
    }
    return true;
  });
}

// ==========================================
// RENDERIZAÇÃO PRINCIPAL (KPIs, LOG, GRÁFICOS)
// ==========================================
function renderAll() {
  const filtered = getFilteredTransactions();
  renderKPIs(filtered);
  renderLog(filtered);
  renderShortcutsBar();
  renderCharts(filtered);
  lucide.createIcons();
}

function renderKPIs(txs) {
  let income = 0, expense = 0;
  let pendingIncome = 0, pendingExpense = 0;
  let cashIn = 0, cashOut = 0;

  txs.forEach(tx => {
    const val = Number(tx.amount);
    if (tx.type === 'income') {
      income += val;
      if (tx.paid) cashIn += val;
      else pendingIncome += val;
    } else {
      expense += val;
      if (tx.paid) cashOut += val;
      else pendingExpense += val;
    }
  });

  const profit = income - expense;
  const margin = income > 0 ? ((profit / income) * 100).toFixed(1) : '0.0';
  const cashBalance = cashIn - cashOut;

  document.getElementById('kpi-income').textContent = formatBRL(income);
  document.getElementById('kpi-income-pending').textContent = `A receber (pendente): ${formatBRL(pendingIncome)}`;

  document.getElementById('kpi-expense').textContent = formatBRL(expense);
  document.getElementById('kpi-expense-pending').textContent = `A pagar (pendente): ${formatBRL(pendingExpense)}`;

  const profitEl = document.getElementById('kpi-profit');
  const profitCard = document.getElementById('kpi-profit-card');
  const marginBadge = document.getElementById('kpi-margin-badge');

  profitEl.textContent = formatBRL(profit);
  marginBadge.textContent = `${margin}%`;

  if (profit >= 0) {
    profitEl.className = 'text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-2';
    profitCard.className = 'bg-white dark:bg-darkcard p-4 rounded-2xl border-2 border-emerald-500/40 shadow-sm';
    marginBadge.className = 'px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-500';
  } else {
    profitEl.className = 'text-2xl font-extrabold text-red-600 dark:text-red-400 mt-2';
    profitCard.className = 'bg-white dark:bg-darkcard p-4 rounded-2xl border-2 border-red-500/40 shadow-sm';
    marginBadge.className = 'px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-500/15 text-red-500';
  }

  document.getElementById('kpi-cash-balance').textContent = `Em caixa (efetivado): ${formatBRL(cashBalance)}`;
}

function renderLog(baseTxs = null) {
  const txs = baseTxs || getFilteredTransactions();
  const search = document.getElementById('search-log').value.toLowerCase();
  const typeFilter = document.getElementById('filter-log-type').value;
  const statusFilter = document.getElementById('filter-log-status').value;

  const filtered = txs
    .filter(tx => {
      const cat = getCategoryById(tx.categoryId);
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (statusFilter === 'paid' && !tx.paid) return false;
      if (statusFilter === 'pending' && tx.paid) return false;
      if (search) {
        const hay = `${cat.name} ${tx.desc || ''}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    })
    .sort((a, b) => new Date(b.date) - new Date(a.date));

  document.getElementById('log-count').textContent = `${filtered.length} registro(s)`;
  const container = document.getElementById('transactions-list');

  if (filtered.length === 0) {
    container.innerHTML = `<div class="p-8 text-center text-sm text-zinc-500">Nenhuma movimentação encontrada neste período.</div>`;
    return;
  }

  container.innerHTML = filtered.map(tx => {
    const cat = getCategoryById(tx.categoryId);
    const isIncome = tx.type === 'income';
    const colorClass = isIncome ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400';
    const sign = isIncome ? '+' : '-';
    const formattedDate = new Date(tx.date).toLocaleString('pt-BR', {
      day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
    });

    const statusBadge = tx.paid
      ? `<button type="button" onclick="toggleTxPaid('${tx.id}')" title="Marcar como pendente" class="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-emerald-400">Efetivado</button>`
      : `<button type="button" onclick="toggleTxPaid('${tx.id}')" title="Marcar como pago/recebido" class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-500 border border-amber-500/30">Pendente</button>`;

    return `
      <div class="p-4 flex items-center justify-between gap-3 hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="font-bold text-sm ${colorClass}">${cat.name}</span>
            <span class="font-extrabold text-sm ${colorClass}">${sign} ${formatBRL(tx.amount)}</span>
            ${statusBadge}
          </div>
          <p class="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
            ${tx.desc ? tx.desc : '<span class="italic opacity-60">Sem detalhamento</span>'}
          </p>
          <span class="text-[10px] text-zinc-400 block mt-0.5">${formattedDate}</span>
        </div>

        <div class="flex items-center gap-1 shrink-0">
          <button type="button" onclick="editTransaction('${tx.id}')" class="p-2 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200 dark:hover:bg-zinc-800">
            <i data-lucide="pencil" class="w-4 h-4"></i>
          </button>
          <button type="button" onclick="deleteTransaction('${tx.id}')" class="p-2 rounded-lg text-zinc-400 hover:text-red-500 hover:bg-red-500/10">
            <i data-lucide="trash-2" class="w-4 h-4"></i>
          </button>
        </div>
      </div>
    `;
  }).join('');

  lucide.createIcons();
}

// ==========================================
// GRÁFICOS (CHART.JS)
// ==========================================
function renderCharts(baseTxs = null) {
  const txs = baseTxs || getFilteredTransactions();
  const isDark = document.documentElement.classList.contains('dark');
  const textColor = isDark ? '#a1a1aa' : '#52525b';
  const gridColor = isDark ? '#27272a' : '#e4e4e7';

  const incMap = {}, expMap = {};
  const dailyMap = {};

  txs.forEach(tx => {
    const cat = getCategoryById(tx.categoryId).name;
    const val = Number(tx.amount);
    const day = tx.date.slice(0, 10);

    if (!dailyMap[day]) dailyMap[day] = { in: 0, out: 0 };

    if (tx.type === 'income') {
      incMap[cat] = (incMap[cat] || 0) + val;
      dailyMap[day].in += val;
    } else {
      expMap[cat] = (expMap[cat] || 0) + val;
      dailyMap[day].out += val;
    }
  });

  if (charts.income) charts.income.destroy();
  charts.income = new Chart(document.getElementById('chart-income'), {
    type: 'doughnut',
    data: {
      labels: Object.keys(incMap),
      datasets: [{
        data: Object.values(incMap),
        backgroundColor: ['#10b981', '#34d399', '#059669', '#6ee7b7', '#047857'],
        borderWidth: 0
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom', labels: { color: textColor, boxWidth: 10, font: { size: 11 } } } }
    }
  });

  if (charts.expense) charts.expense.destroy();
  charts.expense = new Chart(document.getElementById('chart-expense'), {
    type: 'doughnut',
    data: {
      labels: Object.keys(expMap),
      datasets: [{
        data: Object.values(expMap),
        backgroundColor: ['#ef4444', '#f87171', '#dc2626', '#fca5a5', '#b91c1c'],
        borderWidth: 0
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom', labels: { color: textColor, boxWidth: 10, font: { size: 11 } } } }
    }
  });

  const sortedDays = Object.keys(dailyMap).sort();
  if (charts.evolution) charts.evolution.destroy();
  charts.evolution = new Chart(document.getElementById('chart-evolution'), {
    type: 'bar',
    data: {
      labels: sortedDays.map(d => d.slice(8, 10) + '/' + d.slice(5, 7)),
      datasets: [
        { label: 'Entradas', data: sortedDays.map(d => dailyMap[d].in), backgroundColor: '#10b981', borderRadius: 4 },
        { label: 'Saídas', data: sortedDays.map(d => dailyMap[d].out), backgroundColor: '#ef4444', borderRadius: 4 }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { ticks: { color: textColor, font: { size: 10 } }, grid: { display: false } },
        y: { ticks: { color: textColor, font: { size: 10 } }, grid: { color: gridColor } }
      },
      plugins: { legend: { position: 'bottom', labels: { color: textColor, boxWidth: 10, font: { size: 11 } } } }
    }
  });
}

// ==========================================
// MODAL DE LANÇAMENTO, TAXAS E LOTE
// ==========================================
function openTransactionModal(preset = null) {
  document.getElementById('tx-form').reset();
  document.getElementById('tx-id').value = '';
  document.getElementById('modal-tx-title').textContent = 'Novo Lançamento';
  document.getElementById('btn-save-another').classList.remove('hidden');

  const nowLocal = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  document.getElementById('tx-date').value = nowLocal;
  document.getElementById('tx-paid').checked = true;
  updateStatusToggleText();

  if (preset) {
    const cat = getCategoryById(preset.categoryId);
    setTxType(cat.type);
    document.getElementById('tx-category').value = cat.id;
    if (preset.amount) {
      document.getElementById('tx-amount').value = formatBRL(preset.amount);
    }
    if (preset.desc) {
      document.getElementById('tx-desc').value = preset.desc;
    }
  } else {
    setTxType('income');
  }

  updateFeePreview();
  openModal('modal-transaction');
  setTimeout(() => document.getElementById('tx-amount').focus(), 100);
}

function setTxType(type) {
  currentTxType = type;
  const btnInc = document.getElementById('btn-type-income');
  const btnExp = document.getElementById('btn-type-expense');

  if (type === 'income') {
    btnInc.className = 'py-2.5 rounded-lg text-sm font-bold transition flex items-center justify-center gap-1.5 bg-emerald-500 text-zinc-950 shadow-sm';
    btnExp.className = 'py-2.5 rounded-lg text-sm font-semibold transition flex items-center justify-center gap-1.5 text-zinc-500';
  } else {
    btnExp.className = 'py-2.5 rounded-lg text-sm font-bold transition flex items-center justify-center gap-1.5 bg-red-500 text-white shadow-sm';
    btnInc.className = 'py-2.5 rounded-lg text-sm font-semibold transition flex items-center justify-center gap-1.5 text-zinc-500';
  }

  populateCategorySelect();
  updateFeePreview();
}

function populateCategorySelect() {
  const select = document.getElementById('tx-category');
  const cats = appState.categories.filter(c => c.type === currentTxType);
  select.innerHTML = cats.map(c => `<option value="${c.id}">${c.name}${c.fee > 0 ? ` (Taxa ${c.fee}%)` : ''}</option>`).join('');
}

function updateFeePreview() {
  const catId = document.getElementById('tx-category').value;
  const cat = getCategoryById(catId);
  const amount = parseBRLInput(document.getElementById('tx-amount').value);
  const box = document.getElementById('fee-preview-box');

  if (cat && cat.fee > 0 && amount > 0 && currentTxType === 'income') {
    const discount = (amount * (cat.fee / 100));
    const net = amount - discount;
    document.getElementById('fee-gross').textContent = formatBRL(amount);
    document.getElementById('fee-label').textContent = `Taxa (${cat.fee}%):`;
    document.getElementById('fee-discount').textContent = `- ${formatBRL(discount)}`;
    document.getElementById('fee-net').textContent = formatBRL(net);
    box.classList.remove('hidden');
  } else {
    box.classList.add('hidden');
  }
}

function updateStatusToggleText() {
  const paid = document.getElementById('tx-paid').checked;
  document.getElementById('status-label-title').textContent = paid ? 'Status: Pago / Recebido' : 'Status: Pendente / A Receber';
  document.getElementById('status-label-sub').textContent = paid ? 'Valor já efetivado no caixa' : 'Ficará separado como saldo futuro';
}

function handleSaveTransaction(e, keepOpenForBatch = false) {
  if (e && e.preventDefault) e.preventDefault();

  const id = document.getElementById('tx-id').value;
  const amount = parseBRLInput(document.getElementById('tx-amount').value);
  const categoryId = document.getElementById('tx-category').value;
  const desc = document.getElementById('tx-desc').value.trim();
  const date = document.getElementById('tx-date').value;
  const paid = document.getElementById('tx-paid').checked;
  const now = Date.now();

  if (!amount || amount <= 0) {
    showToast('Digite um valor maior que zero.');
    return;
  }

  if (id) {
    const idx = appState.transactions.findIndex(t => t.id === id);
    if (idx !== -1) {
      appState.transactions[idx] = { id, type: currentTxType, categoryId, amount, desc, date, paid, updatedAt: now };
    }
  } else {
    appState.transactions.push({
      id: 'tx-' + now,
      type: currentTxType,
      categoryId,
      amount,
      desc,
      date,
      paid,
      updatedAt: now
    });

    const cat = getCategoryById(categoryId);
    const autoDeduct = document.getElementById('tx-auto-deduct-fee').checked;
    if (currentTxType === 'income' && cat.fee > 0 && autoDeduct) {
      const feeVal = Number((amount * (cat.fee / 100)).toFixed(2));
      let taxCat = appState.categories.find(c => c.type === 'expense' && c.name.toLowerCase().includes('taxa'));
      if (!taxCat) {
        taxCat = { id: 'cat-tax-' + now, name: 'Taxas & Descontos', type: 'expense', fee: 0, updatedAt: now };
        appState.categories.push(taxCat);
      }
      appState.transactions.push({
        id: 'tx-fee-' + (now + 1),
        type: 'expense',
        categoryId: taxCat.id,
        amount: feeVal,
        desc: `Taxa automática ${cat.name} (${cat.fee}%)`,
        date,
        paid,
        updatedAt: now + 1
      });
    }
  }

  persistData();
  showToast('Lançamento salvo!');

  if (keepOpenForBatch) {
    document.getElementById('tx-amount').value = '';
    document.getElementById('tx-desc').value = '';
    updateFeePreview();
    document.getElementById('tx-amount').focus();
  } else {
    closeModal('modal-transaction');
  }
}

function editTransaction(id) {
  const tx = appState.transactions.find(t => t.id === id);
  if (!tx) return;

  document.getElementById('tx-id').value = tx.id;
  document.getElementById('modal-tx-title').textContent = 'Editar Lançamento';
  document.getElementById('btn-save-another').classList.add('hidden');

  setTxType(tx.type);
  document.getElementById('tx-category').value = tx.categoryId;
  document.getElementById('tx-amount').value = formatBRL(tx.amount);
  document.getElementById('tx-desc').value = tx.desc || '';
  document.getElementById('tx-date').value = tx.date;
  document.getElementById('tx-paid').checked = tx.paid;
  updateStatusToggleText();
  updateFeePreview();

  openModal('modal-transaction');
}

function deleteTransaction(id) {
  if (!confirm('Deseja excluir este lançamento?')) return;
  markDeleted(id);
  appState.transactions = appState.transactions.filter(t => t.id !== id);
  persistData();
  showToast('Lançamento excluído.');
}

function toggleTxPaid(id) {
  const tx = appState.transactions.find(t => t.id === id);
  if (tx) {
    tx.paid = !tx.paid;
    tx.updatedAt = Date.now();
    persistData();
    showToast(tx.paid ? 'Marcado como efetivado!' : 'Marcado como pendente.');
  }
}

// ==========================================
// CATEGORIAS & ATALHOS DE 1 TOQUE
// ==========================================
function toggleQuickCategory() {
  document.getElementById('quick-cat-box').classList.toggle('hidden');
}

function saveQuickCategory() {
  const name = document.getElementById('quick-cat-name').value.trim();
  const fee = parseFloat(document.getElementById('quick-cat-fee').value) || 0;
  if (!name) return;

  const newCat = { id: 'cat-' + Date.now(), name, type: currentTxType, fee, updatedAt: Date.now() };
  appState.categories.push(newCat);
  persistData();
  populateCategorySelect();
  document.getElementById('tx-category').value = newCat.id;
  document.getElementById('quick-cat-name').value = '';
  document.getElementById('quick-cat-fee').value = '';
  document.getElementById('quick-cat-box').classList.add('hidden');
  updateFeePreview();
}

function renderCategoriesModal() {
  const list = document.getElementById('categories-list');
  list.innerHTML = appState.categories.map(c => `
    <div class="py-2.5 flex items-center justify-between text-xs">
      <div>
        <span class="font-bold ${c.type === 'income' ? 'text-emerald-500' : 'text-red-500'}">${c.name}</span>
        ${c.fee > 0 ? `<span class="ml-2 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500">Taxa: ${c.fee}%</span>` : ''}
      </div>
      <button type="button" onclick="deleteCategory('${c.id}')" class="text-zinc-400 hover:text-red-500 p-1"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
    </div>
  `).join('');
  lucide.createIcons();
}

function addCategoryFromModal(e) {
  e.preventDefault();
  const type = document.getElementById('cat-type').value;
  const name = document.getElementById('cat-name').value.trim();
  const fee = parseFloat(document.getElementById('cat-fee').value) || 0;
  if (!name) return;

  appState.categories.push({ id: 'cat-' + Date.now(), name, type, fee, updatedAt: Date.now() });
  persistData();
  e.target.reset();
  renderCategoriesModal();
}

function deleteCategory(id) {
  if (appState.categories.length <= 1) return;
  markDeleted(id);
  appState.categories = appState.categories.filter(c => c.id !== id);
  persistData();
  renderCategoriesModal();
}

function renderShortcutsBar() {
  const bar = document.getElementById('shortcuts-bar');
  bar.innerHTML = appState.shortcuts.map(sc => {
    const cat = getCategoryById(sc.categoryId);
    const isInc = cat.type === 'income';
    return `
      <button type="button" onclick="triggerShortcut('${sc.id}')" class="shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold border transition active:scale-95 flex items-center gap-1.5 ${
        isInc
          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
          : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
      }">
        <span>${sc.label}</span>
      </button>
    `;
  }).join('');
}

function triggerShortcut(id) {
  const sc = appState.shortcuts.find(s => s.id === id);
  if (!sc) return;

  if (sc.amount && sc.amount > 0) {
    if (confirm(`Lançar "${sc.label}" no valor de ${formatBRL(sc.amount)} agora?`)) {
      const cat = getCategoryById(sc.categoryId);
      const nowLocal = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      const now = Date.now();
      appState.transactions.push({
        id: 'tx-' + now,
        type: cat.type,
        categoryId: cat.id,
        amount: Number(sc.amount),
        desc: `Atalho: ${sc.label}`,
        date: nowLocal,
        paid: true,
        updatedAt: now
      });
      persistData();
      showToast(`${sc.label} lançado!`);
    }
  } else {
    openTransactionModal({ categoryId: sc.categoryId, desc: sc.label });
  }
}

function renderShortcutsModal() {
  const sel = document.getElementById('sc-category');
  sel.innerHTML = appState.categories.map(c => `<option value="${c.id}">${c.name} (${c.type === 'income' ? '+' : '-'})</option>`).join('');

  const list = document.getElementById('shortcuts-manage-list');
  list.innerHTML = appState.shortcuts.map(sc => `
    <div class="py-2.5 flex items-center justify-between text-xs">
      <span class="font-semibold">${sc.label} ${sc.amount ? `(${formatBRL(sc.amount)})` : ''}</span>
      <button type="button" onclick="deleteShortcut('${sc.id}')" class="text-zinc-400 hover:text-red-500 p-1"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
    </div>
  `).join('');
  lucide.createIcons();
}

function addShortcut(e) {
  e.preventDefault();
  const label = document.getElementById('sc-label').value.trim();
  const categoryId = document.getElementById('sc-category').value;
  const amount = parseFloat(document.getElementById('sc-amount').value) || null;
  if (!label) return;

  appState.shortcuts.push({ id: 'sc-' + Date.now(), label, categoryId, amount, updatedAt: Date.now() });
  persistData();
  e.target.reset();
  renderShortcutsModal();
}

function deleteShortcut(id) {
  markDeleted(id);
  appState.shortcuts = appState.shortcuts.filter(s => s.id !== id);
  persistData();
  renderShortcutsModal();
}

// ==========================================
// CONTROLE DE MODAIS
// ==========================================
function openModal(id) {
  if (id === 'modal-categories') renderCategoriesModal();
  if (id === 'modal-shortcuts') renderShortcutsModal();
  if (id === 'modal-settings') {
    const cfg = getGistConfig();
    const tokenEl = document.getElementById('cfg-gist-token');
    const userEl = document.getElementById('cfg-username');
    const passEl = document.getElementById('cfg-password');

    if (tokenEl) {
      tokenEl.type = 'password';
      tokenEl.value = cfg.token || '';
    }
    if (userEl) userEl.value = getActiveUsername();
    if (passEl) {
      passEl.type = 'password';
      passEl.value = '';
    }
    updateAuthModalPanels();
  }

  const el = document.getElementById(id);
  el.classList.remove('hidden');
  el.classList.add('flex');
  lucide.createIcons();
}

function closeModal(id) {
  const el = document.getElementById(id);
  el.classList.add('hidden');
  el.classList.remove('flex');
}
