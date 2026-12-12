/**
 * SaldoKu - Common Helpers & Firestore Cloud Engine (common.js)
 * Pure Live Database - Starts strictly from ZERO (Rp 0) for new accounts.
 */

// --------------------------------------------------------------------------
// 1. Currency & Date Formatters
// --------------------------------------------------------------------------
function formatRupiah(number) {
  const val = Number(number) || 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(val);
}

function parseRupiah(inputStr) {
  if (typeof inputStr === 'number') return inputStr;
  if (!inputStr) return 0;
  const clean = String(inputStr).replace(/[^0-9]/g, '');
  return parseInt(clean, 10) || 0;
}

function formatDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

function getTodayString() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// --------------------------------------------------------------------------
// --------------------------------------------------------------------------
// 2. Toast Alert System (Clean Vector Icons)
// --------------------------------------------------------------------------
function showToast(message, type = 'success') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `toast toast-${type} flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-xs font-semibold`;

  let iconSvg = '';
  if (type === 'error') {
    iconSvg = '<svg class="w-4 h-4 text-rose-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>';
  } else if (type === 'warning') {
    iconSvg = '<svg class="w-4 h-4 text-amber-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>';
  } else if (type === 'info') {
    iconSvg = '<svg class="w-4 h-4 text-indigo-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>';
  } else {
    iconSvg = '<svg class="w-4 h-4 text-emerald-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>';
  }

  toast.innerHTML = `
    ${iconSvg}
    <span class="text-slate-100">${message}</span>
  `;

  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(8px)';
    toast.style.transition = 'all 0.25s ease';
    setTimeout(() => toast.remove(), 250);
  }, 3200);
}

// --------------------------------------------------------------------------
// Multi-Tenant Workspace & Household Partition Identifier
// Strictly isolates data between Iwan & Wadda and newly registered users.
// --------------------------------------------------------------------------
function isMasterJointUser(user) {
  if (!user) return false;
  const email = (user.email || '').toLowerCase().trim();
  return email === 'wadwan2219@gmail.com' || email === 'bersama@gmail.com' || user.uid === 'wadwan' || user.uid === 'bersama';
}

function getActiveWorkspaceId(user) {
  if (!user) user = getCurrentUser();
  if (!user) return 'guest_workspace';

  // Super Admin Workspace
  if (user.role === 'admin' || user.role === 'superadmin' || user.uid === 'admin_master') {
    return 'admin_workspace';
  }

  // Specific Personal Modes (Iwan & Wadda PIN Portals)
  if (user.memberId === 'iwan' || user.uid === 'iwan') return 'pribadi_iwan';
  if (user.memberId === 'wadda' || user.uid === 'wadda') return 'pribadi_wadda';

  // Iwan & Wadda Original Joint Account
  if (isMasterJointUser(user)) {
    return 'fam_wadwan_main';
  }

  // Any other registered user has their own unique custom groupId
  // STRICT GUARD: Non-master users must NEVER get fam_wadwan_main or group_default
  if (user.groupId && user.groupId !== 'fam_wadwan_main' && user.groupId !== 'group_default') {
    return user.groupId;
  }

  // Fallback for user with specific uid or clean email
  const fallbackId = user.uid || (user.email ? user.email.replace(/[^a-z0-9]/gi, '_') : 'usr_' + Date.now());
  return 'fam_' + fallbackId;
}

// --------------------------------------------------------------------------
// 3. User Session Guard & Local Cache Cleanup
// --------------------------------------------------------------------------
function getCurrentUser() {
  const session = localStorage.getItem('saldoku_user_session');
  if (!session) return null;
  try {
    const user = JSON.parse(session);
    if (!user) return null;

    // Super Admin Session Guard
    if (user.role === 'admin' || user.role === 'superadmin') {
      user.isAdmin = true;
      user.groupId = 'admin_workspace';
      return user;
    }

    const isExplicitPersonal = user.role === 'personal' || user.isPersonal === true || user.uid === 'iwan' || user.uid === 'wadda';
    if (!isExplicitPersonal) {
      user.isJoint = true;
      const isMaster = isMasterJointUser(user);
      user.groupId = getActiveWorkspaceId(user);
      user.memberId = user.memberId || (isMaster ? 'bersama' : (user.uid || 'usr'));
      if (!user.role) {
        user.role = isMaster ? 'partner' : 'user';
      }
    } else {
      user.groupId = user.uid === 'iwan' ? 'pribadi_iwan' : 'pribadi_wadda';
    }
    return user;
  } catch (e) {
    return null;
  }
}

async function fetchSupabaseUserProfile(uid, email) {
  const client = window.supabaseClient || (typeof window.ensureSupabaseReady === 'function' ? await window.ensureSupabaseReady(3000) : null);
  if (!client) return { row: null, checked: false, error: new Error('Supabase not connected') };

  const cleanUid = uid ? String(uid).trim() : '';
  const cleanEmail = email ? String(email).toLowerCase().trim() : '';

  try {
    // 1. Primary exact lookup by id (avoids PGRST116 when duplicate email rows exist)
    if (cleanUid) {
      const { data, error } = await client
        .from('users')
        .select('*')
        .eq('id', cleanUid)
        .maybeSingle();
      if (!error && data) {
        return { row: data, checked: true, error: null };
      }
    }

    // 2. Fallback lookup by email using limit(1) so multiple rows never throw PGRST116
    if (cleanEmail) {
      const { data: rows, error } = await client
        .from('users')
        .select('*')
        .eq('email', cleanEmail)
        .order('created_at', { ascending: false })
        .limit(1);
      if (error) {
        return { row: null, checked: false, error };
      }
      return { row: (rows && rows.length > 0) ? rows[0] : null, checked: true, error: null };
    }

    return { row: null, checked: true, error: null };
  } catch (err) {
    return { row: null, checked: false, error: err };
  }
}
window.fetchSupabaseUserProfile = fetchSupabaseUserProfile;

async function syncUserToSupabaseCloud(userData) {
  if (!userData || !userData.email) return { ok: false, error: new Error('Missing user email') };

  const client = window.supabaseClient || (typeof window.ensureSupabaseReady === 'function' ? await window.ensureSupabaseReady(4000) : null);
  if (!client) return { ok: false, error: new Error('Supabase client not ready') };

  const userFeatures = { ...(userData.features || {}) };
  if (userData.inviteCode && !userFeatures.invite_code) userFeatures.invite_code = userData.inviteCode;
  if (typeof userData.isOnboarded === 'boolean' && typeof userFeatures.is_onboarded !== 'boolean') userFeatures.is_onboarded = userData.isOnboarded;

  const fullPayload = {
    id: userData.uid || userData.email,
    nama: userData.nama || userData.email.split('@')[0],
    email: userData.email.toLowerCase().trim(),
    role: userData.role || 'user',
    workspace_id: userData.groupId || userData.workspace_id || ('fam_' + (userData.uid || 'usr')),
    status: userData.status || 'active',
    features: userFeatures
  };

  // Guard: Do not overwrite suspended status with active if already suspended in Supabase
  try {
    const existing = await fetchSupabaseUserProfile(fullPayload.id, fullPayload.email);
    if (existing.row && existing.row.status === 'suspended') {
      fullPayload.status = 'suspended';
    }
  } catch (checkErr) {}

  let lastError = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const { error } = await client.from('users').upsert([fullPayload], { onConflict: 'id' });
      if (!error) {
        return { ok: true, data: fullPayload };
      }
      lastError = error;

      // Fallback minimal columns if schema mismatch
      const { error: minError } = await client.from('users').upsert([{
        id: fullPayload.id,
        nama: fullPayload.nama,
        email: fullPayload.email,
        role: fullPayload.role
      }], { onConflict: 'id' });
      if (!minError) {
        return { ok: true, data: fullPayload };
      }
      lastError = minError;
    } catch (err) {
      lastError = err;
    }

    if (attempt < 3) {
      await new Promise(r => setTimeout(r, 400 * attempt));
    }
  }

  console.warn('[Supabase Sync] Failed to upsert user after retries:', lastError);
  return { ok: false, error: lastError };
}
window.syncUserToSupabaseCloud = syncUserToSupabaseCloud;

function setCurrentUser(userObj, options = {}) {
  localStorage.setItem('saldoku_user_session', JSON.stringify(userObj));
  if (!options.skipCloudSync && userObj && userObj.email && userObj.role !== 'admin') {
    syncUserToSupabaseCloud(userObj);
  }
}

async function logoutUser() {
  localStorage.removeItem('saldoku_user_session');
  localStorage.removeItem('saldoku_data_tabungan');
  localStorage.removeItem('saldoku_data_belanja');
  localStorage.removeItem('saldoku_debt_entries');

  if (window.firebaseAuth) {
    try { await window.firebaseAuth.signOut(); } catch (e) {}
  }
  if (window.supabaseClient && window.supabaseClient.auth) {
    try { await window.supabaseClient.auth.signOut(); } catch (e) {}
  }

  showToast('Sesi telah diakhiri.', 'info');
  setTimeout(() => {
    window.location.href = 'index.html';
  }, 300);
}

// Global Universal Logout Delegation
// Automatically captures clicks on any #btn-logout or .btn-logout across all pages and views
document.addEventListener('click', (e) => {
  const logoutBtn = e.target.closest('#btn-logout') || e.target.closest('.btn-logout');
  if (logoutBtn) {
    e.preventDefault();
    logoutUser();
  }
});

/**
 * Realtime Remote Kill-Switch & Dynamic Feature Sync Guard
 * Monitors user status directly in Supabase public.users.
 * If Admin suspends or deletes the account, immediately purges session and redirects to index.html.
 */
let isSessionGuardInitialized = false;

function initActiveSessionGuard(user) {
  if (!user || user.role === 'admin' || user.role === 'superadmin' || isSessionGuardInitialized) return;
  const isMaster = user.email === 'wadwan2219@gmail.com' || user.email === 'bersama@gmail.com' || user.uid === 'iwan' || user.uid === 'wadda';
  if (isMaster) return;

  isSessionGuardInitialized = true;

  const terminateSession = async (reasonMessage) => {
    localStorage.removeItem('saldoku_user_session');
    localStorage.removeItem('saldoku_data_tabungan');
    localStorage.removeItem('saldoku_data_belanja');
    localStorage.removeItem('saldoku_debt_entries');
    if (window.firebaseAuth) {
      try { await window.firebaseAuth.signOut(); } catch (e) {}
    }
    if (window.supabaseClient && window.supabaseClient.auth) {
      try { await window.supabaseClient.auth.signOut(); } catch (e) {}
    }
    showToast(reasonMessage || 'Sesi Anda telah dinonaktifkan oleh Administrator.', 'error');
    setTimeout(() => {
      window.location.href = 'index.html';
    }, 1200);
  };

  const checkLiveStatus = async () => {
    if (typeof window.supabaseClient === 'undefined' || !window.supabaseClient) return;
    if (typeof window.isSupabaseConnected === 'function' && !window.isSupabaseConnected()) return;

    try {
      const { row, checked, error } = await fetchSupabaseUserProfile(user.uid, user.email);

      if (!checked || error) {
        return; // Temporary network glitch, avoid false ejection
      }

      // 1. Account purged / deleted by Admin
      if (!row) {
        terminateSession('Akun Anda telah dihapus oleh Administrator.');
        return;
      }

      // 2. Account suspended / frozen by Admin
      if (row.status === 'suspended') {
        terminateSession('Akun Anda telah dinonaktifkan oleh Administrator.');
        return;
      }

      // 3. Dynamic Feature Flag synchronization
      if (row.features && JSON.stringify(row.features) !== JSON.stringify(user.features)) {
        user.features = row.features;
        localStorage.setItem('saldoku_user_session', JSON.stringify(user));
        window.dispatchEvent(new CustomEvent('saldoku_features_updated', { detail: row.features }));
        if (typeof window.applyDashboardFeatureFlags === 'function') {
          window.applyDashboardFeatureFlags(user);
        }
      }
    } catch (e) {}
  };

  // Initial check (gives fresh registrations & slow networks ample settle time)
  setTimeout(checkLiveStatus, 1500);

  // Background Heartbeat Poller (Every 5 seconds for absolute cross-device guarantee)
  setInterval(checkLiveStatus, 5000);

  // Supabase Realtime Channel for instantaneous sub-second kickout
  const initRealtimeChannel = () => {
    if (typeof window.supabaseClient === 'undefined' || !window.supabaseClient) return;
    try {
      window.supabaseClient
        .channel(`guard_user_${user.uid}`)
        .on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'users',
          filter: `id=eq.${user.uid}`
        }, (payload) => {
          if (payload.eventType === 'DELETE') {
            terminateSession('Akun Anda telah dihapus oleh Administrator.');
          } else if (payload.new && payload.new.status === 'suspended') {
            terminateSession('Akun Anda telah dinonaktifkan oleh Administrator.');
          } else if (payload.new && payload.new.features) {
            user.features = payload.new.features;
            localStorage.setItem('saldoku_user_session', JSON.stringify(user));
            window.dispatchEvent(new CustomEvent('saldoku_features_updated', { detail: payload.new.features }));
            if (typeof window.applyDashboardFeatureFlags === 'function') {
              window.applyDashboardFeatureFlags(user);
            }
          }
        })
        .subscribe();
    } catch (rtErr) {}
  };

  setTimeout(initRealtimeChannel, 800);
}

function requireAuth() {
  const user = getCurrentUser();
  if (!user) {
    window.location.href = 'index.html';
    return null;
  }
  if (user.status === 'suspended') {
    localStorage.removeItem('saldoku_user_session');
    showToast('Akun Anda dinonaktifkan oleh Administrator.', 'error');
    setTimeout(() => {
      window.location.href = 'index.html';
    }, 500);
    return null;
  }

  // Activate Realtime Remote Kill-Switch on all authenticated pages
  initActiveSessionGuard(user);

  return user;
}

// --------------------------------------------------------------------------
// 4. Data Storage Engine (Strict Zero Baseline)
// --------------------------------------------------------------------------
const STORAGE_KEY_TABUNGAN = 'saldoku_data_tabungan';
const STORAGE_KEY_BELANJA = 'saldoku_data_belanja';

function cleanDummySeedData(list) {
  // Filters out old dummy seed items (e.g. tab_seed_1 or 1.000.000 dummy initial item)
  return list.filter(item => item.id !== 'tab_seed_1' && item.id !== 'bel_seed_1' && !String(item.id).includes('_seed_'));
}

function getRawTabungan() {
  const raw = localStorage.getItem(STORAGE_KEY_TABUNGAN);
  if (!raw) return [];
  const list = JSON.parse(raw);
  const cleaned = cleanDummySeedData(list);
  if (cleaned.length !== list.length) {
    saveRawTabungan(cleaned);
  }
  return cleaned;
}

function saveRawTabungan(list) {
  localStorage.setItem(STORAGE_KEY_TABUNGAN, JSON.stringify(list));
}

function getRawBelanja() {
  const raw = localStorage.getItem(STORAGE_KEY_BELANJA);
  if (!raw) return [];
  const list = JSON.parse(raw);
  const cleaned = cleanDummySeedData(list);
  if (cleaned.length !== list.length) {
    saveRawBelanja(cleaned);
  }
  return cleaned;
}

function saveRawBelanja(list) {
  localStorage.setItem(STORAGE_KEY_BELANJA, JSON.stringify(list));
}

/**
 * Real-time Firestore Cloud Sync:
 * Subscribes to Cloud Firestore Database collections `tabungan` and `belanja`.
 * Updates UI dynamically whenever any device inputs new data!
 */
/**
 * Real-time Database Cloud Sync:
 * Supports Supabase Realtime (Priority) and Firebase Firestore.
 */
function mergeRemoteData(remoteList, localList) {
  if (!Array.isArray(remoteList)) return localList || [];
  const map = new Map();
  // 1. Authoritative remote data from Supabase
  remoteList.forEach(item => {
    if (item && item.id) map.set(item.id, item);
  });
  // 2. Keep local items created within the last 15 seconds (likely in-flight inserts)
  if (Array.isArray(localList)) {
    localList.forEach(item => {
      if (item && item.id && !map.has(item.id)) {
        const ts = Number(String(item.id).replace(/\D/g, '')) || 0;
        if (Date.now() - ts < 15000) {
          map.set(item.id, item);
        }
      }
    });
  }
  return Array.from(map.values());
}

async function syncSupabaseData(onUpdateCallback) {
  try {
    const user = getCurrentUser();
    if (!user) {
      if (onUpdateCallback) onUpdateCallback();
      return;
    }

    const workspace = getActiveWorkspaceId(user);
    if (workspace === 'admin_workspace' || workspace === 'guest_workspace') {
      if (onUpdateCallback) onUpdateCallback();
      return;
    }

    let savings = null;
    let expenses = null;

    // 1. Try Supabase SDK first with strictly workspace-scoped queries
    if (window.supabaseClient && window.isSupabaseConnected()) {
      try {
        let tabQuery = window.supabaseClient.from('tabungan').select('*');
        let belQuery = window.supabaseClient.from('belanja').select('*');

        if (workspace === 'fam_wadwan_main') {
          tabQuery = tabQuery.or('group_id.like.fam_wadwan_main%,group_id.like.group_default%,group_id.is.null');
          belQuery = belQuery.or('group_id.like.fam_wadwan_main%,group_id.like.group_default%,group_id.is.null');
        } else if (workspace.startsWith('pribadi_')) {
          tabQuery = tabQuery.or(`group_id.like.${workspace}%,user_id.eq.${user.uid}`);
          belQuery = belQuery.or(`group_id.like.${workspace}%,user_id.eq.${user.uid}`);
        } else {
          tabQuery = tabQuery.like('group_id', `${workspace}%`);
          belQuery = belQuery.like('group_id', `${workspace}%`);
        }

        const [{ data: s }, { data: e }] = await Promise.all([tabQuery, belQuery]);
        if (s) savings = s;
        if (e) expenses = e;
      } catch (errSDK) {
        console.warn('Supabase SDK query warning:', errSDK);
      }
    }

    // 2. Guaranteed REST API fallback if SDK is still initializing or returned null
    if ((!savings || !expenses) && typeof window.fetchSupabaseRest === 'function') {
      let filterParam = '';
      if (workspace === 'fam_wadwan_main') {
        filterParam = 'or=(group_id.like.fam_wadwan_main*,group_id.like.group_default*,group_id.is.null)';
      } else if (workspace.startsWith('pribadi_')) {
        filterParam = `or=(group_id.like.${workspace}*,user_id.eq.${user.uid})`;
      } else {
        filterParam = `group_id=like.${workspace}*`;
      }
      if (!savings) savings = await window.fetchSupabaseRest('tabungan', filterParam);
      if (!expenses) expenses = await window.fetchSupabaseRest('belanja', filterParam);
    }

    // 3. Save authoritative data strictly scoped to this workspace
    if (savings && Array.isArray(savings)) {
      const filteredSavings = workspace === 'fam_wadwan_main'
        ? savings.filter(item => isItemMatchingGroup(item.group_id, 'fam_wadwan_main') || isItemMatchingGroup(item.group_id, 'group_default') || (!item.group_id && (!item.user_id || item.user_id === 'bersama' || item.user_id === 'wadwan')))
        : savings.filter(item => isItemMatchingGroup(item.group_id, workspace));

      const merged = mergeRemoteData(filteredSavings, getUserTabungan());
      saveRawTabungan(merged);
    }

    if (expenses && Array.isArray(expenses)) {
      const filteredExpenses = workspace === 'fam_wadwan_main'
        ? expenses.filter(item => isItemMatchingGroup(item.group_id, 'fam_wadwan_main') || isItemMatchingGroup(item.group_id, 'group_default') || (!item.group_id && (!item.user_id || item.user_id === 'bersama' || item.user_id === 'wadwan')))
        : expenses.filter(item => isItemMatchingGroup(item.group_id, workspace));

      const merged = mergeRemoteData(filteredExpenses, getUserBelanja());
      saveRawBelanja(merged);
    }

    if (onUpdateCallback) onUpdateCallback();

    // 4. Attach Realtime listener channel if Supabase client is connected
    if (window.supabaseClient && !window._supabaseChannelSubscribed) {
      window._supabaseChannelSubscribed = true;
      window.supabaseClient
        .channel('saldoku_cash_channel')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'tabungan' }, async () => {
          await syncSupabaseData(onUpdateCallback);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'belanja' }, async () => {
          await syncSupabaseData(onUpdateCallback);
        })
        .subscribe();
    }
  } catch (err) {
    console.warn('Supabase sync error:', err);
    if (onUpdateCallback) onUpdateCallback();
  }
}

function syncFirestoreData(onUpdateCallback) {
  // Always trigger Supabase sync immediately (SDK or direct REST fallback)
  syncSupabaseData(onUpdateCallback);

  // Hook if Supabase SDK completes background loading
  window.onSupabaseReady = () => {
    syncSupabaseData(onUpdateCallback);
  };

  // Secondary Firebase Firestore support if active
  if (window.firebaseDb && window.isFirebaseConnected && window.isFirebaseConnected()) {
    try {
      const user = getCurrentUser();
      const workspace = user ? getActiveWorkspaceId(user) : 'guest_workspace';
      if (workspace === 'admin_workspace' || workspace === 'guest_workspace') return;

      window.firebaseDb.collection('tabungan').onSnapshot((snapshot) => {
        const cloudSavings = [];
        snapshot.forEach(doc => {
          const d = { id: doc.id, ...doc.data() };
          if (workspace === 'fam_wadwan_main') {
            if (isItemMatchingGroup(d.group_id, 'fam_wadwan_main') || isItemMatchingGroup(d.group_id, 'group_default') || (!d.group_id && (!d.user_id || d.user_id === 'bersama' || d.user_id === 'wadwan'))) {
              cloudSavings.push(d);
            }
          } else if (isItemMatchingGroup(d.group_id, workspace)) {
            cloudSavings.push(d);
          }
        });
        if (cloudSavings.length > 0) {
          const merged = mergeRemoteData(cloudSavings, getUserTabungan());
          saveRawTabungan(merged);
          if (onUpdateCallback) onUpdateCallback();
        }
      }, () => {});

      window.firebaseDb.collection('belanja').onSnapshot((snapshot) => {
        const cloudExpenses = [];
        snapshot.forEach(doc => {
          const d = { id: doc.id, ...doc.data() };
          if (workspace === 'fam_wadwan_main') {
            if (isItemMatchingGroup(d.group_id, 'fam_wadwan_main') || isItemMatchingGroup(d.group_id, 'group_default') || (!d.group_id && (!d.user_id || d.user_id === 'bersama' || d.user_id === 'wadwan'))) {
              cloudExpenses.push(d);
            }
          } else if (isItemMatchingGroup(d.group_id, workspace)) {
            cloudExpenses.push(d);
          }
        });
        if (cloudExpenses.length > 0) {
          const merged = mergeRemoteData(cloudExpenses, getUserBelanja());
          saveRawBelanja(merged);
          if (onUpdateCallback) onUpdateCallback();
        }
      }, () => {});
    } catch (e) {}
  }
}

// --------------------------------------------------------------------------
// Joint vs Personal Data Partitioning Helper & Debt Feature Visibility
// --------------------------------------------------------------------------
function isJointAccount() {
  const user = getCurrentUser();
  if (!user) return false;
  // Personal mode is strictly when entering via 4-digit PIN for Iwan or Wadda
  if (user.role === 'personal' || user.isPersonal === true || user.isJoint === false) {
    return false;
  }
  return true;
}

// --------------------------------------------------------------------------
// Modular Feature Flag Inspector
// --------------------------------------------------------------------------
function isFeatureEnabled(featureName, user = null) {
  if (!user) user = getCurrentUser();
  if (!user) return true;
  // Super Admin and Iwan & Wadda always have all features enabled
  if (user.role === 'admin' || user.role === 'superadmin') return true;
  if (user.memberId === 'iwan' || user.memberId === 'wadda' || user.uid === 'wadwan' || user.uid === 'bersama') {
    return true;
  }
  if (window.AdminService && typeof window.AdminService.getAccountFeatures === 'function') {
    const f = window.AdminService.getAccountFeatures(user);
    if (f && typeof f[featureName] === 'boolean') return f[featureName];
  }
  if (user.features && typeof user.features[featureName] === 'boolean') {
    return user.features[featureName];
  }
  return true;
}

function setupDebtVisibility() {
  const user = getCurrentUser();
  const hasDebtAccess = isJointAccount() && isFeatureEnabled('debt_ledger', user);
  if (!hasDebtAccess) {
    // Hide navigation links to hutang.html
    document.querySelectorAll('a[href="hutang.html"]').forEach(el => {
      el.style.display = 'none';
    });
    // Hide all elements marked with data-debt-feature
    document.querySelectorAll('[data-debt-feature]').forEach(el => {
      el.style.display = 'none';
    });
  } else {
    // Ensure all navigation links and debt feature cards are visible
    document.querySelectorAll('a[href="hutang.html"]').forEach(el => {
      el.style.removeProperty('display');
    });
    document.querySelectorAll('[data-debt-feature]').forEach(el => {
      el.style.removeProperty('display');
    });
  }
}
document.addEventListener('DOMContentLoaded', setupDebtVisibility);

// Dynamic Dashboard URL Resolver
function getDashboardUrl() {
  const user = getCurrentUser();
  if (user && (user.role === 'admin' || user.role === 'superadmin')) return 'admin.html';
  if (user && user.memberId === 'iwan') return 'dashboard-iwan.html';
  if (user && user.memberId === 'wadda') return 'dashboard-wadda.html';
  return 'dashboard.html';
}

function syncDashboardNavigationLinks() {
  const user = getCurrentUser();
  if (!user) return;
  const dashUrl = getDashboardUrl();
  if (user.role === 'admin' || user.role === 'superadmin' || user.memberId === 'iwan' || user.memberId === 'wadda') {
    document.querySelectorAll('a[href="dashboard.html"]').forEach(el => {
      el.setAttribute('href', dashUrl);
    });
  }
}
document.addEventListener('DOMContentLoaded', syncDashboardNavigationLinks);

function isItemMatchingGroup(itemGroupId, targetGroup) {
  if (!itemGroupId) return false;
  return itemGroupId === targetGroup || itemGroupId.startsWith(targetGroup + ':');
}

function getItemPocket(item, defaultPocket) {
  if (item.kantong === 'kas' || item.kantong === 'tabungan') return item.kantong;
  if (item.sumber_dana === 'kas' || item.sumber_dana === 'tabungan') return item.sumber_dana;
  if (item.group_id) {
    const parts = item.group_id.split(':');
    if (parts.includes('kas')) return 'kas';
    if (parts.includes('tabungan')) return 'tabungan';
    if (item.group_id.endsWith(':kas')) return 'kas';
    if (item.group_id.endsWith(':tabungan')) return 'tabungan';
  }
  return defaultPocket;
}

function getItemWadah(item, defaultWadah = 'rekening') {
  if (item.wadah === 'tunai' || item.wadah === 'cash') return 'tunai';
  if (item.wadah === 'rekening' || item.wadah === 'bank') return 'rekening';
  if (item.group_id) {
    const parts = item.group_id.split(':');
    if (parts.includes('tunai') || parts.includes('cash')) return 'tunai';
    if (parts.includes('rekening') || parts.includes('bank')) return 'rekening';
  }
  const text = ((item.keterangan || '') + ' ' + (item.nama_item || '') + ' ' + (item.catatan || '')).toLowerCase();
  if (text.includes('cash') || text.includes('tunai') || text.includes('uang fisik') || text.includes('dompet')) {
    return 'tunai';
  }
  if (text.includes('seabank') || text.includes('bca') || text.includes('bri') || text.includes('bni') || text.includes('mandiri') || text.includes('bank') || text.includes('transfer') || text.includes('tf') || text.includes('qris') || text.includes('gopay') || text.includes('ovo') || text.includes('dana')) {
    return 'rekening';
  }
  return defaultWadah;
}

function getUserTabungan(userId) {
  const all = getRawTabungan();
  const currentUser = getCurrentUser();

  // Jika dipanggil dengan userId spesifik (misal 'wadda' atau 'iwan')
  if (userId && (userId === 'iwan' || userId === 'wadda')) {
    const personalGroup = 'pribadi_' + userId;
    return all.filter(item => isItemMatchingGroup(item.group_id, personalGroup) || (!item.group_id && item.user_id === userId));
  }

  const workspace = getActiveWorkspaceId(currentUser);

  // If this is Iwan & Wadda's original Joint Account ('fam_wadwan_main')
  // We maintain backwards compatibility with existing 'group_default' & legacy entries
  if (workspace === 'fam_wadwan_main') {
    return all.filter(item => 
      isItemMatchingGroup(item.group_id, 'fam_wadwan_main') || 
      isItemMatchingGroup(item.group_id, 'group_default') || 
      (!item.group_id && (!item.user_id || item.user_id === 'bersama' || item.user_id === 'wadwan'))
    );
  }

  // Any other registered user: STRICT MULTI-TENANT ISOLATION!
  // Only returns items belonging to this specific workspace.
  // They will NEVER see Iwan & Wadda's data!
  return all.filter(item => isItemMatchingGroup(item.group_id, workspace));
}

function getUserBelanja(userId) {
  const all = getRawBelanja();
  const currentUser = getCurrentUser();

  // Jika dipanggil dengan userId spesifik (misal 'wadda' atau 'iwan')
  if (userId && (userId === 'iwan' || userId === 'wadda')) {
    const personalGroup = 'pribadi_' + userId;
    return all.filter(item => isItemMatchingGroup(item.group_id, personalGroup) || (!item.group_id && item.user_id === userId));
  }

  const workspace = getActiveWorkspaceId(currentUser);

  // If this is Iwan & Wadda's original Joint Account ('fam_wadwan_main')
  // We maintain backwards compatibility with existing 'group_default' & legacy entries
  if (workspace === 'fam_wadwan_main') {
    return all.filter(item => 
      isItemMatchingGroup(item.group_id, 'fam_wadwan_main') || 
      isItemMatchingGroup(item.group_id, 'group_default') || 
      (!item.group_id && (!item.user_id || item.user_id === 'bersama' || item.user_id === 'wadwan'))
    );
  }

  // Any other registered user: STRICT MULTI-TENANT ISOLATION!
  return all.filter(item => isItemMatchingGroup(item.group_id, workspace));
}

// Compute Balances dynamically from active database (Dual-Pocket + Dual-Wadah: Rekening vs Tunai)
function calculateUserBalance(userId) {
  const savings = getUserTabungan(userId);
  const expenses = getUserBelanja(userId);

  // Income by pocket & wadah
  let kasMasuk = 0;
  let tabunganMasuk = 0;
  let kasMasukRekening = 0;
  let kasMasukTunai = 0;
  let tabunganMasukRekening = 0;
  let tabunganMasukTunai = 0;

  savings.forEach(item => {
    const amt = Number(item.jumlah || 0);
    const pocket = getItemPocket(item, 'tabungan');
    const wadah = getItemWadah(item, 'rekening');

    if (pocket === 'kas') {
      kasMasuk += amt;
      if (wadah === 'tunai') {
        kasMasukTunai += amt;
      } else {
        kasMasukRekening += amt;
      }
    } else {
      tabunganMasuk += amt;
      if (wadah === 'tunai') {
        tabunganMasukTunai += amt;
      } else {
        tabunganMasukRekening += amt;
      }
    }
  });

  // Expense by pocket & wadah
  let kasKeluar = 0;
  let tabunganKeluar = 0;
  let kasKeluarRekening = 0;
  let kasKeluarTunai = 0;
  let tabunganKeluarRekening = 0;
  let tabunganKeluarTunai = 0;

  expenses.forEach(item => {
    const amt = Number(item.jumlah || 0);
    const pocket = getItemPocket(item, 'kas');
    const wadah = getItemWadah(item, 'rekening');

    if (pocket === 'tabungan') {
      tabunganKeluar += amt;
      if (wadah === 'tunai') {
        tabunganKeluarTunai += amt;
      } else {
        tabunganKeluarRekening += amt;
      }
    } else {
      kasKeluar += amt;
      if (wadah === 'tunai') {
        kasKeluarTunai += amt;
      } else {
        kasKeluarRekening += amt;
      }
    }
  });

  const saldoKas = kasMasuk - kasKeluar;
  const saldoTabungan = tabunganMasuk - tabunganKeluar;
  const totalAset = saldoKas + saldoTabungan;
  const totalTabungan = tabunganMasuk + kasMasuk;
  const totalBelanja = kasKeluar + tabunganKeluar;
  const sisaSaldo = totalAset;

  // Breakdown Wadah (Rekening Bank/Digital vs Uang Tunai/Cash)
  const kasRekening = kasMasukRekening - kasKeluarRekening;
  const kasTunai = kasMasukTunai - kasKeluarTunai;
  const tabunganRekening = tabunganMasukRekening - tabunganKeluarRekening;
  const tabunganTunai = tabunganMasukTunai - tabunganKeluarTunai;
  const totalRekening = (kasMasukRekening + tabunganMasukRekening) - (kasKeluarRekening + tabunganKeluarRekening);
  const totalTunai = (kasMasukTunai + tabunganMasukTunai) - (kasKeluarTunai + tabunganKeluarTunai);

  return {
    totalTabungan,
    totalBelanja,
    sisaSaldo,
    countTabungan: savings.length,
    countBelanja: expenses.length,
    // Dual-pocket extensions (Opsi A)
    saldoKas,
    saldoTabungan,
    totalAset,
    kasMasuk,
    tabunganMasuk,
    kasKeluar,
    tabunganKeluar,
    // Dual-wadah extensions (Rekening vs Tunai)
    kasRekening,
    kasTunai,
    tabunganRekening,
    tabunganTunai,
    totalRekening,
    totalTunai
  };
}

// Add Tabungan / Pemasukan directly to Supabase / Firebase / Local with pocket & wadah selector
async function addTabunganTransaction(userId, jumlah, keterangan, tanggal, kantong = 'tabungan', wadah = 'rekening') {
  const currentUser = getCurrentUser();
  const isPersonal = userId === 'wadda' || userId === 'iwan' || (currentUser && !isJointAccount());
  const baseGroupId = isPersonal ? ('pribadi_' + (userId || (currentUser ? currentUser.uid : 'iwan'))) : getActiveWorkspaceId(currentUser);
  const pocket = kantong === 'kas' ? 'kas' : 'tabungan';
  const wadahClean = wadah === 'tunai' ? 'tunai' : 'rekening';
  const fullGroupId = `${baseGroupId}:${pocket}:${wadahClean}`;

  const newItem = {
    id: 'tab_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    user_id: userId || (currentUser ? currentUser.uid : 'bersama'),
    group_id: fullGroupId,
    jumlah: Number(jumlah),
    keterangan: keterangan || (pocket === 'kas' ? 'Pemasukan Kas Siap Pakai' : 'Tabungan Masuk'),
    tanggal: tanggal || getTodayString(),
    kantong: pocket,
    wadah: wadahClean,
    created_at: new Date().toISOString()
  };

  // 1. Try Supabase if connected (PostgreSQL Schema Strict Columns: id, user_id, group_id, jumlah, keterangan, tanggal)
  if (window.isSupabaseConnected && window.isSupabaseConnected()) {
    try {
      const dbRow = {
        id: newItem.id,
        user_id: newItem.user_id,
        group_id: newItem.group_id,
        jumlah: newItem.jumlah,
        keterangan: newItem.keterangan,
        tanggal: newItem.tanggal
      };
      const { data, error } = await window.supabaseClient.from('tabungan').insert([dbRow]);
      if (error) {
        console.error('[Supabase] Tabungan insert error:', error);
      } else {
        console.log('[Supabase] Tabungan insert success:', newItem.id);
      }
    } catch (e) {
      console.warn('Supabase write tabungan fallback:', e);
    }
  } else if (window.firebaseDb && window.isFirebaseConnected()) {
    try {
      const docRef = await window.firebaseDb.collection('tabungan').add(newItem);
      newItem.id = docRef.id;
    } catch (e) {
      console.warn('Firestore write tabungan fallback:', e);
    }
  }

  // 2. Update Local Storage Cache
  const list = getRawTabungan();
  const existingIdx = list.findIndex(i => i.id === newItem.id);
  if (existingIdx >= 0) {
    list[existingIdx] = newItem;
  } else {
    list.unshift(newItem);
  }
  saveRawTabungan(list);

  return newItem;
}

// Add Belanja / Pengeluaran directly to Supabase / Firebase / Local with pocket & wadah source
async function addBelanjaTransaction(userId, nama_item, jumlah, kategori, tanggal, sumber_dana = 'kas', wadah = 'rekening') {
  const currentUser = getCurrentUser();
  const isPersonal = userId === 'wadda' || userId === 'iwan' || (currentUser && !isJointAccount());
  const baseGroupId = isPersonal ? ('pribadi_' + (userId || (currentUser ? currentUser.uid : 'iwan'))) : getActiveWorkspaceId(currentUser);
  const pocketSource = sumber_dana === 'tabungan' ? 'tabungan' : 'kas';
  const wadahClean = wadah === 'tunai' ? 'tunai' : 'rekening';
  const fullGroupId = `${baseGroupId}:${pocketSource}:${wadahClean}`;

  const newItem = {
    id: 'bel_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    user_id: userId || (currentUser ? currentUser.uid : 'bersama'),
    group_id: fullGroupId,
    nama_item: nama_item,
    jumlah: Number(jumlah),
    kategori: kategori || 'Umum',
    tanggal: tanggal || getTodayString(),
    sumber_dana: pocketSource,
    wadah: wadahClean,
    created_at: new Date().toISOString()
  };

  // 1. Try Supabase if connected (PostgreSQL Schema Strict Columns: id, user_id, group_id, nama_item, jumlah, kategori, tanggal)
  if (window.isSupabaseConnected && window.isSupabaseConnected()) {
    try {
      const dbRow = {
        id: newItem.id,
        user_id: newItem.user_id,
        group_id: newItem.group_id,
        nama_item: newItem.nama_item,
        jumlah: newItem.jumlah,
        kategori: newItem.kategori,
        tanggal: newItem.tanggal
      };
      const { data, error } = await window.supabaseClient.from('belanja').insert([dbRow]);
      if (error) {
        console.error('[Supabase] Belanja insert error:', error);
      } else {
        console.log('[Supabase] Belanja insert success:', newItem.id);
      }
    } catch (e) {
      console.warn('Supabase write belanja fallback:', e);
    }
  } else if (window.firebaseDb && window.isFirebaseConnected()) {
    try {
      const docRef = await window.firebaseDb.collection('belanja').add(newItem);
      newItem.id = docRef.id;
    } catch (e) {
      console.warn('Firestore write belanja fallback:', e);
    }
  }

  // 2. Update Local Storage Cache
  const list = getRawBelanja();
  const existingIdx = list.findIndex(i => i.id === newItem.id);
  if (existingIdx >= 0) {
    list[existingIdx] = newItem;
  } else {
    list.unshift(newItem);
  }
  saveRawBelanja(list);

  return newItem;
}

// Transfer funds between pockets or wadah (Kas Siap Pakai <-> Tabungan & Rekening <-> Tunai)
async function transferAntarKantong(userId, dariKantong, keKantong, jumlah, catatan, tanggal, dariWadah = 'rekening', keWadah = 'rekening') {
  const tgl = tanggal || getTodayString();
  const amt = Number(jumlah);
  if (!amt || amt <= 0) throw new Error('Nominal transfer tidak valid');

  const labelDariK = dariKantong === 'kas' ? 'Kas Siap Pakai' : 'Tabungan';
  const labelKeK = keKantong === 'tabungan' ? 'Tabungan' : 'Kas Siap Pakai';
  const labelDariW = dariWadah === 'tunai' ? 'Tunai' : 'Rekening';
  const labelKeW = keWadah === 'tunai' ? 'Tunai' : 'Rekening';

  // Build clear, clean description
  let descTransfer = `Pindah ke ${labelKeK}`;
  let descReceive = `Terima dari ${labelDariK}`;
  if (dariWadah !== keWadah) {
    descTransfer = `Pindah (${labelDariW} ➔ ${labelKeW})`;
    descReceive = `Terima (${labelDariW} ➔ ${labelKeW})`;
  }
  if (catatan) {
    descTransfer += `: ${catatan}`;
    descReceive += `: ${catatan}`;
  }

  // Deduct from source pocket & wadah
  await addBelanjaTransaction(userId, descTransfer, amt, 'Pindah Dana', tgl, dariKantong, dariWadah);
  // Add to destination pocket & wadah
  await addTabunganTransaction(userId, amt, descReceive, tgl, keKantong, keWadah);

  return true;
}

// Get All Transactions Merged & Sorted
function getAllTransactions(userId) {
  const savings = getUserTabungan(userId).map(t => ({
    ...t,
    type: 'tabungan',
    title: t.keterangan || 'Pemasukan',
    amount: Number(t.jumlah || 0),
    pocket: getItemPocket(t, 'tabungan'),
    wadah: getItemWadah(t, 'rekening')
  }));

  const expenses = getUserBelanja(userId).map(b => ({
    ...b,
    type: 'belanja',
    title: b.nama_item || 'Pengeluaran',
    amount: Number(b.jumlah || 0),
    pocket: getItemPocket(b, 'kas'),
    wadah: getItemWadah(b, 'rekening')
  }));

  const combined = [...savings, ...expenses];
  combined.sort((a, b) => {
    const timeA = a.created_at || a.createdAt || '';
    const timeB = b.created_at || b.createdAt || '';
    const dateComp = (b.tanggal || '').localeCompare(a.tanggal || '');
    if (dateComp !== 0) return dateComp;
    return timeB.localeCompare(timeA);
  });
  return combined;
}

// Delete Transaction from Cloud & Local
async function deleteTransactionItem(id, type) {
  if (type === 'tabungan') {
    let list = getRawTabungan();
    list = list.filter(item => item.id !== id);
    saveRawTabungan(list);
  } else if (type === 'belanja') {
    let list = getRawBelanja();
    list = list.filter(item => item.id !== id);
    saveRawBelanja(list);
  }

  // Delete from Supabase
  if (window.isSupabaseConnected && window.isSupabaseConnected()) {
    try {
      const { error } = await window.supabaseClient.from(type).delete().eq('id', id);
      if (error) {
        console.error('[Supabase] Delete error:', error);
      } else {
        console.log('[Supabase] Delete success:', id);
      }
    } catch (e) {
      console.warn('Supabase delete error:', e);
    }
  } else if (window.firebaseDb && window.isFirebaseConnected()) {
    try {
      await window.firebaseDb.collection(type).doc(id).delete();
    } catch (e) {}
  }
}

// Update Transaction in Cloud & Local (Dynamic, Fast & Real-time)
async function updateTransactionItem(id, type, updatedData) {
  const pocket = updatedData.pocket === 'tabungan' ? 'tabungan' : 'kas';
  const wadah = updatedData.wadah === 'tunai' ? 'tunai' : 'rekening';
  const jumlah = Number(updatedData.jumlah) || 0;
  const tanggal = updatedData.tanggal || getTodayString();

  if (type === 'tabungan') {
    let list = getRawTabungan();
    const idx = list.findIndex(item => item.id === id);
    if (idx === -1) return null;

    const currentItem = list[idx];
    const currentUser = getCurrentUser();
    const userId = currentItem.user_id || (currentUser ? currentUser.uid : 'bersama');
    const isPersonal = userId === 'wadda' || userId === 'iwan' || (currentUser && !isJointAccount());
    let baseGroupId = isPersonal ? ('pribadi_' + userId) : getActiveWorkspaceId(currentUser);
    if (currentItem.group_id) {
      const existingPrefix = currentItem.group_id.split(':')[0];
      if (existingPrefix) baseGroupId = existingPrefix;
    }
    const fullGroupId = `${baseGroupId}:${pocket}:${wadah}`;
    const keterangan = updatedData.title || updatedData.keterangan || currentItem.keterangan;

    const updatedItem = {
      ...currentItem,
      group_id: fullGroupId,
      jumlah: jumlah,
      keterangan: keterangan,
      tanggal: tanggal,
      kantong: pocket,
      wadah: wadah,
      updated_at: new Date().toISOString()
    };

    list[idx] = updatedItem;
    saveRawTabungan(list);

    // Update in Supabase
    if (window.isSupabaseConnected && window.isSupabaseConnected()) {
      try {
        const dbRow = {
          group_id: fullGroupId,
          jumlah: updatedItem.jumlah,
          keterangan: updatedItem.keterangan,
          tanggal: updatedItem.tanggal
        };
        const { error } = await window.supabaseClient.from('tabungan').update(dbRow).eq('id', id);
        if (error) {
          console.error('[Supabase] Tabungan update error:', error);
        } else {
          console.log('[Supabase] Tabungan update success:', id);
        }
      } catch (e) {
        console.warn('Supabase update tabungan fallback:', e);
      }
    } else if (window.firebaseDb && window.isFirebaseConnected()) {
      try {
        await window.firebaseDb.collection('tabungan').doc(id).update({
          group_id: fullGroupId,
          jumlah: updatedItem.jumlah,
          keterangan: updatedItem.keterangan,
          tanggal: updatedItem.tanggal,
          kantong: pocket,
          wadah: wadah
        });
      } catch (e) {}
    }

    return updatedItem;
  } else if (type === 'belanja') {
    let list = getRawBelanja();
    const idx = list.findIndex(item => item.id === id);
    if (idx === -1) return null;

    const currentItem = list[idx];
    const currentUser = getCurrentUser();
    const userId = currentItem.user_id || (currentUser ? currentUser.uid : 'bersama');
    const isPersonal = userId === 'wadda' || userId === 'iwan' || (currentUser && !isJointAccount());
    let baseGroupId = isPersonal ? ('pribadi_' + userId) : getActiveWorkspaceId(currentUser);
    if (currentItem.group_id) {
      const existingPrefix = currentItem.group_id.split(':')[0];
      if (existingPrefix) baseGroupId = existingPrefix;
    }
    const fullGroupId = `${baseGroupId}:${pocket}:${wadah}`;
    const namaItem = updatedData.title || updatedData.nama_item || currentItem.nama_item;
    const kategori = updatedData.kategori || currentItem.kategori || 'Umum';

    const updatedItem = {
      ...currentItem,
      group_id: fullGroupId,
      nama_item: namaItem,
      jumlah: jumlah,
      kategori: kategori,
      tanggal: tanggal,
      sumber_dana: pocket,
      wadah: wadah,
      updated_at: new Date().toISOString()
    };

    list[idx] = updatedItem;
    saveRawBelanja(list);

    // Update in Supabase
    if (window.isSupabaseConnected && window.isSupabaseConnected()) {
      try {
        const dbRow = {
          group_id: fullGroupId,
          nama_item: updatedItem.nama_item,
          jumlah: updatedItem.jumlah,
          kategori: updatedItem.kategori,
          tanggal: updatedItem.tanggal
        };
        const { error } = await window.supabaseClient.from('belanja').update(dbRow).eq('id', id);
        if (error) {
          console.error('[Supabase] Belanja update error:', error);
        } else {
          console.log('[Supabase] Belanja update success:', id);
        }
      } catch (e) {
        console.warn('Supabase update belanja fallback:', e);
      }
    } else if (window.firebaseDb && window.isFirebaseConnected()) {
      try {
        await window.firebaseDb.collection('belanja').doc(id).update({
          group_id: fullGroupId,
          nama_item: updatedItem.nama_item,
          jumlah: updatedItem.jumlah,
          kategori: updatedItem.kategori,
          tanggal: updatedItem.tanggal,
          sumber_dana: pocket,
          wadah: wadah
        });
      } catch (e) {}
    }

    return updatedItem;
  }
  return null;
}

// --------------------------------------------------------------------------
// 9. Personal Accounting Cycle Engine (Tutup Buku & Auto-Reset Siklus)
// --------------------------------------------------------------------------

function getUserCycleConfig(userId) {
  if (!userId) {
    const u = getCurrentUser();
    userId = u ? (u.memberId || u.uid) : 'default';
  }

  const storageKey = 'saldoku_cycle_config_' + userId;
  let config = null;

  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) config = JSON.parse(raw);
  } catch (e) {}

  // Check if session user has features.personal_cycle
  const currentUser = getCurrentUser();
  if (currentUser && currentUser.features && currentUser.features.personal_cycle) {
    config = { ...currentUser.features.personal_cycle, ...(config || {}) };
  }

  const now = new Date();
  const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

  if (!config) {
    config = {
      auto_reset_enabled: true,
      cutoff_day: 1, // 1 to 31
      current_cycle_id: 'cycle_' + now.getFullYear() + '_' + String(now.getMonth() + 1).padStart(2, '0'),
      current_cycle_start: currentMonthStart,
      last_reset_at: currentMonthStart,
      history_checkpoints: []
    };
    try {
      localStorage.setItem(storageKey, JSON.stringify(config));
    } catch (e) {}
  }

  if (!Array.isArray(config.history_checkpoints)) {
    config.history_checkpoints = [];
  }

  return config;
}

function saveUserCycleConfig(userId, config) {
  if (!userId) {
    const u = getCurrentUser();
    userId = u ? (u.memberId || u.uid) : 'default';
  }

  const storageKey = 'saldoku_cycle_config_' + userId;
  try {
    localStorage.setItem(storageKey, JSON.stringify(config));
  } catch (e) {}

  // Update current session user features
  const currentUser = getCurrentUser();
  if (currentUser) {
    if (!currentUser.features) currentUser.features = {};
    currentUser.features.personal_cycle = config;
    localStorage.setItem('saldoku_user_session', JSON.stringify(currentUser));

    if (typeof window.syncUserToSupabaseCloud === 'function' && currentUser.role !== 'admin') {
      window.syncUserToSupabaseCloud(currentUser);
    }
  }

  window.dispatchEvent(new CustomEvent('saldoku_cycle_updated', { detail: config }));
  return config;
}

function filterTransactionsByCycle(transactions, config, selectedPeriod = 'current') {
  if (!Array.isArray(transactions)) return [];
  if (selectedPeriod === 'all' || selectedPeriod === 'semua') {
    return transactions;
  }

  // If a historical cycle ID is requested
  if (selectedPeriod && selectedPeriod !== 'current') {
    const checkpoint = (config.history_checkpoints || []).find(c => c.cycle_id === selectedPeriod);
    if (checkpoint) {
      const startDate = (checkpoint.start_date || '').slice(0, 10);
      const endDate = (checkpoint.end_date || '').slice(0, 10);
      const startIso = checkpoint.start_date || '';
      const endIso = checkpoint.end_date || '';

      return transactions.filter(t => {
        const tIso = t.created_at || t.createdAt || '';
        if (tIso && startIso && endIso && startIso.length > 10 && endIso.length > 10) {
          return tIso >= startIso && tIso <= endIso;
        }
        const itemDate = (t.tanggal || '').slice(0, 10);
        return (!startDate || itemDate >= startDate) && (!endDate || itemDate <= endDate);
      });
    }
  }

  // Active / Current cycle (default)
  const cycleStartIso = config.current_cycle_start || '';
  const cycleStartDate = cycleStartIso.slice(0, 10);
  if (!cycleStartDate) return transactions;

  return transactions.filter(t => {
    const tIso = t.created_at || t.createdAt || '';
    if (tIso && cycleStartIso.length > 10) {
      return tIso >= cycleStartIso;
    }
    const itemDate = (t.tanggal || '').slice(0, 10);
    return itemDate >= cycleStartDate;
  });
}

async function closeCurrentCycle(userId, customNote = '', balanceAction = 'rollover') {
  if (!userId) {
    const u = getCurrentUser();
    userId = u ? (u.memberId || u.uid) : 'default';
  }

  const config = getUserCycleConfig(userId);
  const allList = getAllTransactions(userId);
  const activeTransactions = filterTransactionsByCycle(allList, config, 'current');

  let totalMasuk = 0;
  let totalKeluar = 0;

  activeTransactions.forEach(t => {
    const amt = Number(t.amount || t.jumlah || 0);
    if (t.type === 'tabungan') {
      totalMasuk += amt;
    } else {
      totalKeluar += amt;
    }
  });

  const stats = calculateUserBalance(userId);
  const sisaKasAwal = stats.saldoKas;
  const now = new Date();
  const nowIso = now.toISOString();
  const today = getTodayString();

  let actionNote = '';
  // Apply Balance Action if Cash balance is positive
  if (sisaKasAwal > 0) {
    if (balanceAction === 'transfer_to_savings') {
      await transferAntarKantong(
        userId,
        'kas',
        'tabungan',
        sisaKasAwal,
        `Sisa kas siklus dialihkan ke tabungan`,
        today,
        'rekening',
        'rekening'
      );
      actionNote = `Sisa kas ${formatRupiah(sisaKasAwal)} dialihkan ke tabungan`;
    } else if (balanceAction === 'reset_kas_zero') {
      await addBelanjaTransaction(
        userId,
        `Penyesuaian Tutup Buku: Reset Kas ke Rp 0`,
        sisaKasAwal,
        'Penyesuaian Saldo',
        today,
        'kas',
        'rekening'
      );
      actionNote = `Sisa kas ${formatRupiah(sisaKasAwal)} di-reset ke Rp 0`;
    }
  }

  const updatedStats = calculateUserBalance(userId);

  const checkpoint = {
    cycle_id: config.current_cycle_id || ('cycle_' + Date.now()),
    start_date: config.current_cycle_start,
    end_date: nowIso,
    total_masuk: totalMasuk,
    total_keluar: totalKeluar,
    saldo_akhir_kas: balanceAction === 'rollover' ? stats.saldoKas : updatedStats.saldoKas,
    saldo_akhir_total: updatedStats.totalAset,
    closed_at: nowIso,
    balance_action: balanceAction,
    note: customNote || (actionNote || 'Tutup buku manual')
  };

  config.history_checkpoints.unshift(checkpoint);
  config.current_cycle_id = 'cycle_' + (Date.now() + 100);
  // Start the new cycle 1 second into future so any closing transfer entries remain in past/closed checkpoint
  config.current_cycle_start = new Date(Date.now() + 1000).toISOString();
  config.last_reset_at = nowIso;

  saveUserCycleConfig(userId, config);
  return checkpoint;
}

function checkAndApplyAutoReset(userId) {
  const config = getUserCycleConfig(userId);
  if (!config.auto_reset_enabled) return null;

  const now = new Date();
  const todayDay = now.getDate();
  const cutoffDay = Math.min(Math.max(1, Number(config.cutoff_day) || 1), 31);

  const lastReset = config.last_reset_at ? new Date(config.last_reset_at) : new Date(0);
  
  // Calculate if a cutoff has arrived since last reset
  // Case A: Last reset happened in a previous month, and today is on or past the cutoff day
  const isDifferentMonth = (now.getFullYear() > lastReset.getFullYear()) || 
                           (now.getFullYear() === lastReset.getFullYear() && now.getMonth() > lastReset.getMonth());

  let shouldTrigger = false;
  if (isDifferentMonth && todayDay >= cutoffDay) {
    shouldTrigger = true;
  }

  if (shouldTrigger) {
    console.log(`[Auto-Reset] Tanggal cut-off (${cutoffDay}) tercapai. Melakukan tutup buku otomatis...`);
    const cp = closeCurrentCycle(userId, `Tutup buku otomatis (Cut-off tgl ${cutoffDay})`);
    return cp;
  }

  return null;
}

// Global exports
window.getUserCycleConfig = getUserCycleConfig;
window.saveUserCycleConfig = saveUserCycleConfig;
window.filterTransactionsByCycle = filterTransactionsByCycle;
window.closeCurrentCycle = closeCurrentCycle;
window.checkAndApplyAutoReset = checkAndApplyAutoReset;

// --------------------------------------------------------------------------
// 9. Shared Negative Balance & Real-Time Expense Deficit Simulation Helpers
// --------------------------------------------------------------------------
function applyBalanceVisual(el, value, positiveColorClass = 'text-white', negativeColorClass = 'text-rose-400') {
  if (!el) return;
  const num = Number(value) || 0;
  el.textContent = formatRupiah(num);
  const posTokens = String(positiveColorClass || '').split(' ').filter(Boolean);
  const negTokens = String(negativeColorClass || '').split(' ').filter(Boolean);
  if (num < 0) {
    if (posTokens.length) el.classList.remove(...posTokens);
    if (negTokens.length) el.classList.add(...negTokens);
  } else {
    if (negTokens.length) el.classList.remove(...negTokens);
    if (posTokens.length) el.classList.add(...posTokens);
  }
}

function updateBalanceStatusBadge(badgeEl, value, positiveLabel, positiveClassName) {
  if (!badgeEl) return;
  const num = Number(value) || 0;
  if (num < 0) {
    badgeEl.className = 'px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30';
    badgeEl.textContent = 'Defisit / Minus';
  } else {
    badgeEl.className = positiveClassName;
    badgeEl.textContent = positiveLabel;
  }
}

function updateExpenseSimulationUI({ stats, nominal = 0, kantong = 'kas', wadah = 'rekening', els = {} }) {
  if (!stats) return;
  const amt = Math.max(0, Number(nominal) || 0);
  const isTabungan = kantong === 'tabungan';
  const isTunai = wadah === 'tunai';

  const pocketName = isTabungan ? 'Tabungan' : 'Kas Siap Pakai';
  const wadahName = isTunai ? 'Tunai' : 'Bank';

  const availPocket = isTabungan ? Number(stats.saldoTabungan || 0) : Number(stats.saldoKas || 0);
  const afterPocket = availPocket - amt;

  const availWadah = isTabungan
    ? (isTunai ? Number(stats.tabunganTunai || 0) : Number(stats.tabunganRekening || 0))
    : (isTunai ? Number(stats.kasTunai || 0) : Number(stats.kasRekening || 0));
  const afterWadah = availWadah - amt;

  if (els.pocketLabelEl) els.pocketLabelEl.textContent = pocketName;
  if (els.wadahLabelEl) els.wadahLabelEl.textContent = `${pocketName} (${wadahName})`;

  applyBalanceVisual(els.curPocketEl, availPocket, 'text-slate-300', 'text-rose-400');
  applyBalanceVisual(els.afterPocketEl, afterPocket, 'text-white', 'text-rose-400');
  applyBalanceVisual(els.curWadahEl, availWadah, 'text-slate-400', 'text-rose-400');
  applyBalanceVisual(els.afterWadahEl, afterWadah, 'text-slate-200', 'text-rose-400');

  if (els.box) {
    if (afterPocket < 0) {
      els.box.className = 'p-3 rounded-xl bg-rose-500/10 border border-rose-500/35 space-y-2 transition-all';
    } else if (afterWadah < 0) {
      els.box.className = 'p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 space-y-2 transition-all';
    } else {
      els.box.className = 'p-3 rounded-xl bg-[#080d1a] border border-slate-800 space-y-2 transition-all';
    }
  }

  if (els.statusBadgeEl) {
    if (afterPocket < 0) {
      els.statusBadgeEl.className = 'px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 border border-rose-500/40 text-rose-300';
      els.statusBadgeEl.textContent = 'Saldo Minus';
    } else if (afterWadah < 0) {
      els.statusBadgeEl.className = 'px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 border border-amber-500/40 text-amber-300';
      els.statusBadgeEl.textContent = `${wadahName} Minus`;
    } else if (afterPocket === 0 && amt > 0) {
      els.statusBadgeEl.className = 'px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 border border-amber-500/30 text-amber-300';
      els.statusBadgeEl.textContent = 'Saldo Habis (Rp 0)';
    } else {
      els.statusBadgeEl.className = 'px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 border border-emerald-500/30 text-emerald-300';
      els.statusBadgeEl.textContent = 'Aman';
    }
  }

  if (els.warningEl) {
    if (amt > 0 && afterPocket < 0) {
      els.warningEl.classList.remove('hidden');
      els.warningEl.textContent = `Perhatian: Saldo ${pocketName} akan menjadi minus (${formatRupiah(afterPocket)}). Transaksi tetap bisa disimpan dan akan otomatis tertutup saat pemasukan baru masuk.`;
    } else if (amt > 0 && afterWadah < 0) {
      els.warningEl.classList.remove('hidden');
      els.warningEl.textContent = `Perhatian: Saldo wadah ${wadahName} pada ${pocketName} akan menjadi minus (${formatRupiah(afterWadah)}). Transaksi tetap bisa disimpan.`;
    } else {
      els.warningEl.classList.add('hidden');
    }
  }

  return { availPocket, afterPocket, availWadah, afterWadah };
}

window.applyBalanceVisual = applyBalanceVisual;
window.updateBalanceStatusBadge = updateBalanceStatusBadge;
window.updateExpenseSimulationUI = updateExpenseSimulationUI;

// --------------------------------------------------------------------------
// 10. Dynamic Workspace Context & Narrative Engine (Solo vs Partner / Joint)
// --------------------------------------------------------------------------
function getShortDisplayName(fullName, email) {
  const raw = String(fullName || '').trim();
  if (raw) {
    // Remove legacy "(Akun Bersama)" suffix if present
    const cleaned = raw.replace(/\s*\(Akun Bersama\)\s*/gi, '').trim();
    if (cleaned) return cleaned;
  }
  if (email) return String(email).split('@')[0];
  return 'Pengguna';
}

function getWorkspaceNarrative(user, membersList = null) {
  if (!user) user = getCurrentUser() || {};
  const isMaster = isMasterJointUser(user);
  const displayName = getShortDisplayName(user.nama, user.email);
  const initial = (displayName.charAt(0) || 'U').toUpperCase();

  // Determine member list: explicit membersList from cloud is authoritative over cached flags
  const hasExplicitMembers = Array.isArray(membersList);
  const members = hasExplicitMembers
    ? membersList
    : (Array.isArray(user.workspaceMembers) ? user.workspaceMembers : []);

  const hasPartner = isMaster
    || (hasExplicitMembers ? members.length >= 2 : (members.length >= 2 || user.hasPartner === true));

  if (hasPartner) {
    let pairLabel = 'Iwan & Wadda';
    if (!isMaster && members.length >= 2) {
      const names = members
        .map(m => getShortDisplayName(m.nama, m.email))
        .filter(Boolean);
      if (names.length === 2) {
        pairLabel = `${names[0]} & ${names[1]}`;
      } else if (names.length > 2) {
        pairLabel = `${names[0]}, ${names[1]} & ${names.length - 2} Lainnya`;
      } else {
        pairLabel = `${displayName} & Pasangan`;
      }
    } else if (!isMaster) {
      pairLabel = `${displayName} & Pasangan`;
    }

    return {
      isJointActive: true,
      isMaster,
      displayName,
      avatarInitial: isMaster ? 'B' : initial,
      pairLabel,
      pageTitle: `SaldoKu - Dashboard Bersama (${pairLabel})`,
      headerName: isMaster ? (user.nama || 'Akun Bersama') : displayName,
      headerSub: isMaster ? 'Iwan & Wadda' : (user.email || pairLabel),
      roleLabel: 'Akun Bersama',
      heroBadge: `Akun Bersama (${pairLabel})`,
      heroTitle: 'Manajemen Kas Bersama',
      heroSubtitle: `Pencatatan kas operasional bersama ${pairLabel}, simpanan bersama, dan pos pengeluaran.`,
      kasSubtitle: 'Kas operasional bersama',
      tabunganTitle: 'Tabungan Bersama',
      tabunganSubtitle: 'Simpanan jangka panjang bersama',
      asetTitle: 'Total Aset Bersama',
      komposisiTitle: 'Komposisi Dana Bersama',
      komposisiSubtitle: 'Perbandingan alokasi Kas Siap Pakai vs Tabungan Bersama.',
      kategoriSubtitle: 'Rincian pemakaian dana bersama (Bensin, Makanan, Tagihan, Belanja, dll).',
      transaksiTitle: 'Aktivitas Transaksi Bersama',
      transaksiSubtitle: 'Daftar mutasi arus kas siap pakai dan tabungan bersama.',
      transaksiEmptySubtitle: 'Catatan mutasi kas dan simpanan bersama akan tampil di sini.',
      modalInTitle: 'Catat Pemasukan Bersama',
      modalInTabunganLabel: 'Tabungan Bersama',
      modalInKasHint: 'Dana masuk langsung menambah Kas Siap Pakai bersama.',
      modalInTabunganHint: 'Dana masuk langsung dialokasikan ke Tabungan Bersama aman.',
      modalInPlaceholder: 'Contoh: Iuran bersama, pembagian kas, tabungan bulanan',
      modalInDefaultNote: 'Pemasukan Kas Bersama',
      modalOutTitle: 'Catat Pengeluaran Bersama',
      modalOutTabunganLabel: 'Tabungan Bersama',
      modalOutKasHint: 'Pengeluaran bersama dipotong dari Kas Siap Pakai.',
      modalOutTabunganHint: 'Pengeluaran khusus yang diambil langsung dari Tabungan Bersama.',
      modalTransferKasToTab: 'Kas Siap Pakai → Tabungan Bersama',
      modalTransferTabToKas: 'Tabungan Bersama → Kas Siap Pakai',
      modalEditTabunganLabel: 'Tabungan Bersama',
      modalEditExpenseTitle: 'Edit Pengeluaran Bersama',
      modalEditIncomeTitle: 'Edit Pemasukan Bersama',
      confirmDeleteText: 'Hapus transaksi bersama ini?',
      debtWidgetTitle: `Posisi Hutang Bersih (${pairLabel})`
    };
  }

  // Individual / Solo Account Narrative (user hasn't paired with a partner yet)
  return {
    isJointActive: false,
    isMaster: false,
    displayName,
    avatarInitial: initial,
    pairLabel: displayName,
    pageTitle: `SaldoKu - Dashboard ${displayName}`,
    headerName: displayName,
    headerSub: user.email || 'Akun Pribadi',
    roleLabel: 'Akun Pribadi',
    heroBadge: 'Dompet Pribadi',
    heroTitle: `Halo, ${displayName}`,
    heroSubtitle: 'Kelola kas harian, tabungan pribadi, dan catatan pengeluaran Anda dengan rapi.',
    kasSubtitle: 'Kas operasional harian Anda',
    tabunganTitle: 'Tabungan Pribadi',
    tabunganSubtitle: 'Simpanan jangka panjang Anda',
    asetTitle: 'Total Aset Anda',
    komposisiTitle: 'Komposisi Dana Anda',
    komposisiSubtitle: 'Perbandingan alokasi Kas Siap Pakai vs Tabungan Pribadi.',
    kategoriSubtitle: 'Rincian pemakaian dana Anda (Bensin, Makanan, Tagihan, Belanja, dll).',
    transaksiTitle: 'Aktivitas Transaksi Anda',
    transaksiSubtitle: 'Daftar mutasi arus kas siap pakai dan tabungan Anda.',
    transaksiEmptySubtitle: 'Catatan mutasi kas dan simpanan Anda akan tampil di sini.',
    modalInTitle: 'Catat Pemasukan',
    modalInTabunganLabel: 'Tabungan',
    modalInKasHint: 'Dana masuk langsung menambah Kas Siap Pakai Anda.',
    modalInTabunganHint: 'Dana masuk langsung dialokasikan ke Tabungan aman Anda.',
    modalInPlaceholder: 'Contoh: Gaji, uang saku, pemasukan harian, bonus',
    modalInDefaultNote: 'Pemasukan Kas',
    modalOutTitle: 'Catat Pengeluaran',
    modalOutTabunganLabel: 'Tabungan',
    modalOutKasHint: 'Pengeluaran harian dipotong dari Kas Siap Pakai Anda.',
    modalOutTabunganHint: 'Pengeluaran khusus yang diambil langsung dari Tabungan Anda.',
    modalTransferKasToTab: 'Kas Siap Pakai → Tabungan',
    modalTransferTabToKas: 'Tabungan → Kas Siap Pakai',
    modalEditTabunganLabel: 'Tabungan',
    modalEditExpenseTitle: 'Edit Pengeluaran',
    modalEditIncomeTitle: 'Edit Pemasukan',
    confirmDeleteText: 'Hapus transaksi ini?',
    debtWidgetTitle: 'Posisi Hutang Bersih'
  };
}

async function resolveWorkspaceMembers(user) {
  if (!user) user = getCurrentUser();
  if (!user) return { members: [], hasPartner: false };

  if (isMasterJointUser(user)) {
    return {
      members: [
        { id: 'iwan', nama: 'Iwan', email: 'iwan@pribadi.com' },
        { id: 'wadda', nama: 'Wadda', email: 'wadda@pribadi.com' }
      ],
      hasPartner: true
    };
  }

  // Personal PIN modes (Iwan/Wadda) are strictly individual
  if (user.role === 'personal' || user.uid === 'iwan' || user.uid === 'wadda' || user.memberId === 'iwan' || user.memberId === 'wadda') {
    return { members: [{ id: user.uid, nama: user.nama, email: user.email }], hasPartner: false };
  }

  const workspaceId = getActiveWorkspaceId(user);
  const client = window.supabaseClient || (typeof window.ensureSupabaseReady === 'function' ? await window.ensureSupabaseReady(3000) : null);

  if (client && workspaceId && workspaceId !== 'guest_workspace' && workspaceId !== 'admin_workspace') {
    try {
      const { data: rows, error } = await client
        .from('users')
        .select('id, nama, email, status, created_at')
        .eq('workspace_id', workspaceId);

      if (!error && Array.isArray(rows)) {
        // Sort by created_at ascending so workspace creator appears first consistently
        const sortedRows = [...rows].sort((a, b) => {
          const ta = a && a.created_at ? Date.parse(a.created_at) || 0 : 0;
          const tb = b && b.created_at ? Date.parse(b.created_at) || 0 : 0;
          return ta - tb;
        });

        // Deduplicate by lowercase email and exclude suspended accounts
        const seen = new Map();
        sortedRows.forEach(r => {
          if (r && r.status !== 'suspended') {
            const key = (r.email || r.id || '').toLowerCase().trim();
            if (key && !seen.has(key)) {
              seen.set(key, { id: r.id, nama: r.nama, email: r.email, created_at: r.created_at });
            }
          }
        });
        const uniqueMembers = Array.from(seen.values());
        const hasPartner = uniqueMembers.length >= 2;

        // Cache on session so subsequent page transitions render instantly without flicker
        const sess = getCurrentUser();
        if (sess && sess.uid === user.uid) {
          sess.workspaceMembers = uniqueMembers;
          sess.hasPartner = hasPartner;
          localStorage.setItem('saldoku_user_session', JSON.stringify(sess));
        }

        return { members: uniqueMembers, hasPartner };
      }
    } catch (e) {}
  }

  // Fallback to cached session members if offline
  const cachedMembers = Array.isArray(user.workspaceMembers) ? user.workspaceMembers : [];
  return {
    members: cachedMembers,
    hasPartner: cachedMembers.length >= 2 || user.hasPartner === true
  };
}

window.getShortDisplayName = getShortDisplayName;
window.getWorkspaceNarrative = getWorkspaceNarrative;
window.resolveWorkspaceMembers = resolveWorkspaceMembers;
