/**
 * SaldoKu - Authentication Logic (js/auth.js)
 * Primary Authentication Engine: Supabase Auth (Email/Password, Verification, Password Recovery)
 * Single Source of Truth Database: Supabase public.users
 * Preserves seamless legacy login bridge for Master Joint Accounts & Personal PIN Mode.
 */

document.addEventListener('DOMContentLoaded', () => {
  // Inspect URL for Supabase Auth callback parameters (email confirmation or password recovery)
  const rawHash = window.location.hash || '';
  const rawSearch = window.location.search || '';
  const hashParams = new URLSearchParams(rawHash.replace(/^#/, ''));
  const queryParams = new URLSearchParams(rawSearch);

  const callbackType = hashParams.get('type') || queryParams.get('type') || '';
  const hasAccessToken = hashParams.has('access_token') || queryParams.has('code');
  const isRecoveryCallback = callbackType === 'recovery';
  const isAuthCallback = hasAccessToken || callbackType === 'signup' || callbackType === 'email' || callbackType === 'magiclink';

  const authCallbackError = hashParams.get('error_description') || queryParams.get('error_description');
  if (authCallbackError) {
    const cleanErr = decodeURIComponent(authCallbackError.replace(/\+/g, ' '));
    showToast(`Verifikasi tautan gagal: ${cleanErr}`, 'error');
    try {
      window.history.replaceState(null, '', window.location.pathname);
    } catch (e) {}
  }

  // If user is already logged in (and NOT returning from password recovery), redirect to respective dashboard
  const currentUser = getCurrentUser();
  if (currentUser && !isRecoveryCallback && (window.location.pathname.endsWith('index.html') || window.location.pathname.endsWith('/'))) {
    if (currentUser.role === 'admin' || currentUser.role === 'superadmin') {
      window.location.href = 'admin.html';
      return;
    }
    if (currentUser.memberId === 'iwan') {
      window.location.href = 'dashboard-iwan.html';
      return;
    }
    if (currentUser.memberId === 'wadda') {
      window.location.href = 'dashboard-wadda.html';
      return;
    }
    window.location.href = 'dashboard.html';
    return;
  }

  const tabLoginBtn = document.getElementById('tab-login');
  const tabRegisterBtn = document.getElementById('tab-register');
  const formLogin = document.getElementById('form-login');
  const formRegister = document.getElementById('form-register');
  const panelEmailVerification = document.getElementById('panel-email-verification');
  const verifyTargetEmailElem = document.getElementById('verify-target-email');
  const btnResendVerification = document.getElementById('btn-resend-verification');
  const btnBackToLogin = document.getElementById('btn-back-to-login');

  let pendingVerificationEmail = '';
  let resendCooldownTimer = null;

  // ------------------------------------------------------------------------
  // Helper: Resolve Safe Redirect URL for Supabase Auth Emails
  // ------------------------------------------------------------------------
  function getAuthRedirectUrl() {
    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      return window.location.origin + window.location.pathname;
    }
    return 'https://wadwan2219-dot.github.io/Catatan-Keuangan/';
  }

  // ------------------------------------------------------------------------
  // Helper: Translate Supabase Auth Errors to Clear Indonesian Messages
  // ------------------------------------------------------------------------
  function translateAuthError(err, fallback = 'Terjadi kesalahan autentikasi.') {
    const msg = String(err?.message || err?.msg || '').toLowerCase();
    const code = String(err?.code || err?.error_code || '').toLowerCase();

    if (code === 'user_already_exists' || msg.includes('already registered') || msg.includes('already exists')) {
      return 'Email ini sudah terdaftar. Silakan masuk di tab Masuk.';
    }
    if (code === 'email_not_confirmed' || msg.includes('email not confirmed')) {
      return 'Email belum diverifikasi. Cek kotak masuk/Spam atau kirim ulang tautan verifikasi.';
    }
    if (code === 'invalid_credentials' || msg.includes('invalid login credentials')) {
      return 'Email atau kata sandi tidak sesuai.';
    }
    if (code === 'weak_password' || msg.includes('at least 6') || msg.includes('password should be')) {
      return 'Kata sandi minimal 6 karakter.';
    }
    if (code === 'email_address_invalid' || code === 'validation_failed' || msg.includes('invalid email') || msg.includes('unable to validate email')) {
      return 'Format email tidak valid.';
    }
    if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || msg.includes('rate limit') || err?.status === 429) {
      return 'Terlalu banyak permintaan dalam waktu singkat. Tunggu 1 menit lalu coba lagi.';
    }
    if (msg.includes('signup is disabled') || code === 'signup_disabled') {
      return 'Pendaftaran akun baru sedang dinonaktifkan di server.';
    }
    if (msg.includes('failed to fetch') || msg.includes('network')) {
      return 'Koneksi ke server Supabase terputus. Periksa jaringan internet Anda lalu coba lagi.';
    }
    return err?.message ? `${fallback} (${err.message})` : fallback;
  }

  // ------------------------------------------------------------------------
  // Helper: UI Tab & Panel Switching
  // ------------------------------------------------------------------------
  function showLoginTab(prefillEmail = '') {
    if (tabLoginBtn && tabRegisterBtn) {
      tabLoginBtn.className = 'flex-1 py-2 text-xs font-bold rounded-lg transition-all bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25 cursor-pointer';
      tabRegisterBtn.className = 'flex-1 py-2 text-xs font-bold rounded-lg transition-all text-slate-400 hover:text-white cursor-pointer';
    }
    if (panelEmailVerification) panelEmailVerification.classList.add('hidden');
    if (formRegister) formRegister.classList.add('hidden');
    if (formLogin) formLogin.classList.remove('hidden');

    if (prefillEmail) {
      const loginEmailInput = document.getElementById('login-email');
      if (loginEmailInput) loginEmailInput.value = prefillEmail;
    }
  }

  function showRegisterTab() {
    if (tabLoginBtn && tabRegisterBtn) {
      tabRegisterBtn.className = 'flex-1 py-2 text-xs font-bold rounded-lg transition-all bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25 cursor-pointer';
      tabLoginBtn.className = 'flex-1 py-2 text-xs font-bold rounded-lg transition-all text-slate-400 hover:text-white cursor-pointer';
    }
    if (panelEmailVerification) panelEmailVerification.classList.add('hidden');
    if (formLogin) formLogin.classList.add('hidden');
    if (formRegister) formRegister.classList.remove('hidden');
  }

  function showEmailVerificationPanel(email) {
    pendingVerificationEmail = email;
    if (verifyTargetEmailElem) verifyTargetEmailElem.textContent = email;
    if (formLogin) formLogin.classList.add('hidden');
    if (formRegister) formRegister.classList.add('hidden');
    if (panelEmailVerification) panelEmailVerification.classList.remove('hidden');
  }

  if (tabLoginBtn && tabRegisterBtn) {
    tabLoginBtn.addEventListener('click', () => showLoginTab());
    tabRegisterBtn.addEventListener('click', () => showRegisterTab());
  }

  if (btnBackToLogin) {
    btnBackToLogin.addEventListener('click', () => {
      showLoginTab(pendingVerificationEmail);
    });
  }

  if (btnResendVerification) {
    btnResendVerification.addEventListener('click', async () => {
      if (!pendingVerificationEmail) {
        showToast('Email tujuan verifikasi tidak ditemukan.', 'error');
        return;
      }

      const sbClient = await window.ensureSupabaseReady(5000);
      if (!sbClient) {
        showToast('Koneksi ke server Supabase belum siap. Coba lagi sebentar.', 'error');
        return;
      }

      btnResendVerification.disabled = true;
      btnResendVerification.textContent = 'Mengirim ulang...';

      try {
        const { error } = await sbClient.auth.resend({
          type: 'signup',
          email: pendingVerificationEmail,
          options: { emailRedirectTo: getAuthRedirectUrl() }
        });

        if (error) {
          showToast(translateAuthError(error, 'Gagal mengirim ulang email verifikasi'), 'error');
          btnResendVerification.disabled = false;
          btnResendVerification.textContent = 'Kirim Ulang Email Verifikasi';
          return;
        }

        showToast(`Email verifikasi dikirim ulang ke ${pendingVerificationEmail}.`, 'success');

        // 60-second cooldown to prevent rate-limit lockout
        let remaining = 60;
        btnResendVerification.textContent = `Kirim Ulang (${remaining}d)`;
        if (resendCooldownTimer) clearInterval(resendCooldownTimer);
        resendCooldownTimer = setInterval(() => {
          remaining--;
          if (remaining <= 0) {
            clearInterval(resendCooldownTimer);
            btnResendVerification.disabled = false;
            btnResendVerification.textContent = 'Kirim Ulang Email Verifikasi';
          } else {
            btnResendVerification.textContent = `Kirim Ulang (${remaining}d)`;
          }
        }, 1000);
      } catch (err) {
        showToast(translateAuthError(err, 'Gagal mengirim ulang email verifikasi'), 'error');
        btnResendVerification.disabled = false;
        btnResendVerification.textContent = 'Kirim Ulang Email Verifikasi';
      }
    });
  }

  // ------------------------------------------------------------------------
  // Helper: Setup Password Visibility Toggle
  // ------------------------------------------------------------------------
  function setupPasswordToggle(btnId, inputId, eyeOpenId, eyeClosedId) {
    const btn = document.getElementById(btnId);
    const input = document.getElementById(inputId);
    const eyeOpen = document.getElementById(eyeOpenId);
    const eyeClosed = document.getElementById(eyeClosedId);

    if (btn && input) {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const isPassword = input.type === 'password';
        input.type = isPassword ? 'text' : 'password';
        if (eyeOpen && eyeClosed) {
          eyeOpen.classList.toggle('hidden', !isPassword);
          eyeClosed.classList.toggle('hidden', isPassword);
        }
      });
    }
  }

  setupPasswordToggle('btn-toggle-password', 'login-password', 'icon-eye-open', 'icon-eye-closed');
  setupPasswordToggle('btn-toggle-reg-password', 'reg-password', 'icon-reg-eye-open', 'icon-reg-eye-closed');
  setupPasswordToggle('btn-toggle-reg-confirm-password', 'reg-confirm-password', 'icon-reg-confirm-eye-open', 'icon-reg-confirm-eye-closed');

  // ------------------------------------------------------------------------
  // Helper: Real-Time Password Validation Feedback
  // ------------------------------------------------------------------------
  const SVG_ICON_CHECK = `<svg class="w-3.5 h-3.5 text-emerald-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7" /></svg>`;
  const SVG_ICON_CROSS = `<svg class="w-3.5 h-3.5 text-rose-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M6 18L18 6M6 6l12 12" /></svg>`;
  const SVG_ICON_DOT = `<span class="w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0"></span>`;

  function initRegisterRealtimeValidation() {
    const regPass = document.getElementById('reg-password');
    const regConfirm = document.getElementById('reg-confirm-password');
    const ruleLength = document.getElementById('rule-length');
    const ruleMatch = document.getElementById('rule-match');
    const iconLength = document.getElementById('icon-rule-length');
    const iconMatch = document.getElementById('icon-rule-match');

    if (!regPass || !regConfirm || !ruleLength || !ruleMatch) return;

    function evaluateRules() {
      const p = regPass.value;
      const c = regConfirm.value;

      if (p.length >= 6) {
        ruleLength.className = 'flex items-center gap-2 text-[11px] text-emerald-400 font-medium transition-colors';
        if (iconLength) iconLength.innerHTML = SVG_ICON_CHECK;
      } else {
        ruleLength.className = 'flex items-center gap-2 text-[11px] text-slate-400 transition-colors';
        if (iconLength) iconLength.innerHTML = SVG_ICON_DOT;
      }

      if (c.length > 0) {
        if (p === c && p.length >= 6) {
          ruleMatch.className = 'flex items-center gap-2 text-[11px] text-emerald-400 font-medium transition-colors';
          if (iconMatch) iconMatch.innerHTML = SVG_ICON_CHECK;
        } else {
          ruleMatch.className = 'flex items-center gap-2 text-[11px] text-rose-400 font-medium transition-colors';
          if (iconMatch) iconMatch.innerHTML = SVG_ICON_CROSS;
        }
      } else {
        ruleMatch.className = 'flex items-center gap-2 text-[11px] text-slate-400 transition-colors';
        if (iconMatch) iconMatch.innerHTML = SVG_ICON_DOT;
      }
    }

    regPass.addEventListener('input', evaluateRules);
    regConfirm.addEventListener('input', evaluateRules);
  }

  initRegisterRealtimeValidation();

  // ------------------------------------------------------------------------
  // Helper: Button Loading States
  // ------------------------------------------------------------------------
  function setLoginLoading(isLoading) {
    const btn = document.getElementById('btn-submit-login');
    const spinner = document.getElementById('btn-login-spinner');
    const text = document.getElementById('btn-login-text');
    if (!btn) return;

    if (isLoading) {
      btn.disabled = true;
      btn.classList.add('opacity-75', 'cursor-not-allowed');
      btn.classList.remove('active:scale-[0.98]');
      if (spinner) spinner.classList.remove('hidden');
      if (text) text.textContent = 'Memverifikasi...';
    } else {
      btn.disabled = false;
      btn.classList.remove('opacity-75', 'cursor-not-allowed');
      btn.classList.add('active:scale-[0.98]');
      if (spinner) spinner.classList.add('hidden');
      if (text) text.textContent = 'Masuk';
    }
  }

  function setRegisterLoading(isLoading) {
    const btn = document.getElementById('btn-submit-register');
    const spinner = document.getElementById('btn-reg-spinner');
    const text = document.getElementById('btn-reg-text');
    if (!btn) return;

    if (isLoading) {
      btn.disabled = true;
      btn.classList.add('opacity-75', 'cursor-not-allowed');
      btn.classList.remove('active:scale-[0.98]');
      if (spinner) spinner.classList.remove('hidden');
      if (text) text.textContent = 'Mendaftarkan Akun...';
    } else {
      btn.disabled = false;
      btn.classList.remove('opacity-75', 'cursor-not-allowed');
      btn.classList.add('active:scale-[0.98]');
      if (spinner) spinner.classList.add('hidden');
      if (text) text.textContent = 'Daftar Akun';
    }
  }

  // ------------------------------------------------------------------------
  // Helper: Resolve Workspace & Invite Code Pairing
  // ------------------------------------------------------------------------
  async function resolveRegistrationWorkspace(inviteCodeInput, newUid) {
    const cleanCode = (inviteCodeInput || '').trim().toUpperCase();

    if (cleanCode) {
      // 1. Lookup in Supabase public.users
      const sbClient = await window.ensureSupabaseReady(4000);
      if (sbClient) {
        try {
          const { data: partnerRows } = await sbClient
            .from('users')
            .select('workspace_id, nama, features')
            .or(`features->>invite_code.eq.${cleanCode},workspace_id.eq.${cleanCode}`)
            .limit(1);
          if (partnerRows && partnerRows.length > 0) {
            const partner = partnerRows[0];
            if (partner.workspace_id && partner.workspace_id !== 'fam_wadwan_main' && partner.workspace_id !== 'admin_workspace') {
              return {
                workspaceId: partner.workspace_id,
                inviteCode: cleanCode,
                partnerName: partner.nama || 'Pasangan'
              };
            }
          }
        } catch (e) {}
      }

      // 2. Fallback check local registry
      try {
        const localUsers = JSON.parse(localStorage.getItem('saldoku_registered_accounts') || '[]');
        const partner = localUsers.find(u => (u.inviteCode === cleanCode || u.features?.invite_code === cleanCode));
        if (partner) {
          return {
            workspaceId: partner.groupId || partner.workspace_id,
            inviteCode: cleanCode,
            partnerName: partner.nama || 'Pasangan'
          };
        }
      } catch (e) {}

      return { error: 'Kode Undangan Pasangan tidak ditemukan. Periksa kembali atau kosongkan untuk membuat dompet baru.' };
    }

    const generatedWorkspaceId = 'fam_' + (newUid || ('usr_' + Date.now().toString(36)));
    const generatedInviteCode = 'SLD-' + Math.random().toString(36).substring(2, 6).toUpperCase();
    return {
      workspaceId: generatedWorkspaceId,
      inviteCode: generatedInviteCode,
      partnerName: null
    };
  }

  // ------------------------------------------------------------------------
  // Helper: Build Standardized Session User Object from Supabase Auth + Profile
  // ------------------------------------------------------------------------
  function buildSessionUser(authUser, sbRow) {
    const emailClean = (authUser.email || '').toLowerCase().trim();
    const isMasterPartner = emailClean === 'wadwan2219@gmail.com' || emailClean === 'bersama@gmail.com';
    const meta = authUser.user_metadata || {};

    const defaultGroupId = isMasterPartner
      ? 'fam_wadwan_main'
      : (meta.workspace_id || ('fam_' + authUser.id));

    const userObj = {
      uid: authUser.id,
      email: emailClean,
      nama: sbRow?.nama || meta.nama || emailClean.split('@')[0].toUpperCase(),
      role: sbRow?.role || (isMasterPartner ? 'partner' : 'user'),
      status: sbRow?.status || 'active',
      isJoint: true,
      groupId: sbRow?.workspace_id || defaultGroupId,
      memberId: 'bersama'
    };

    if (sbRow?.features && typeof sbRow.features === 'object') {
      userObj.features = sbRow.features;
      if (sbRow.features.invite_code) userObj.inviteCode = sbRow.features.invite_code;
      if (typeof sbRow.features.is_onboarded === 'boolean') userObj.isOnboarded = sbRow.features.is_onboarded;
    } else if (!isMasterPartner) {
      const inviteCode = meta.invite_code || ('SLD-' + authUser.id.substring(0, 4).toUpperCase());
      userObj.inviteCode = inviteCode;
      userObj.isOnboarded = false;
      userObj.features = {
        debt_ledger: false,
        dual_pocket: false,
        cash_bank_split: true,
        export_reports: false,
        invite_code: inviteCode,
        is_onboarded: false
      };
    }

    // Strict Multi-Tenant Isolation Guard
    if (!isMasterPartner && (userObj.groupId === 'fam_wadwan_main' || userObj.groupId === 'group_default') && meta.partner_joined !== true) {
      userObj.groupId = 'fam_' + authUser.id;
      userObj.role = 'user';
    }

    if (typeof getActiveWorkspaceId === 'function') {
      userObj.groupId = getActiveWorkspaceId(userObj);
    }

    return { userObj, isMasterPartner };
  }

  // ------------------------------------------------------------------------
  // 1. SUPABASE AUTH REGISTRATION FLOW (Single Source of Truth)
  // ------------------------------------------------------------------------
  if (formRegister) {
    formRegister.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nama = (document.getElementById('reg-nama')?.value || '').trim();
      const email = (document.getElementById('reg-email')?.value || '').trim().toLowerCase();
      const password = document.getElementById('reg-password')?.value || '';
      const confirmPassword = document.getElementById('reg-confirm-password')?.value || '';
      const inviteCodeInput = (document.getElementById('reg-invite-code')?.value || '').trim().toUpperCase();

      if (!nama || !email || !password) {
        showToast('Semua bidang formulir harus diisi!', 'error');
        return;
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showToast('Format email tidak valid!', 'error');
        return;
      }

      if (password.length < 6) {
        showToast('Kata sandi minimal 6 karakter!', 'error');
        return;
      }

      if (password !== confirmPassword) {
        showToast('Konfirmasi kata sandi tidak cocok!', 'error');
        return;
      }

      setRegisterLoading(true);

      const sbClient = await window.ensureSupabaseReady(5000);
      if (!sbClient) {
        setRegisterLoading(false);
        showToast('Tidak dapat terhubung ke server Supabase. Periksa koneksi internet Anda lalu muat ulang halaman.', 'error');
        return;
      }

      try {
        // 1. Validate optional partner invite code BEFORE creating auth account
        const workspaceRes = await resolveRegistrationWorkspace(inviteCodeInput, null);
        if (workspaceRes.error) {
          setRegisterLoading(false);
          showToast(workspaceRes.error, 'error');
          return;
        }

        // 2. Register user in Supabase Auth
        const { data, error } = await sbClient.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: getAuthRedirectUrl(),
            data: {
              nama,
              role: 'user',
              invite_code: workspaceRes.inviteCode,
              workspace_id: workspaceRes.partnerName ? workspaceRes.workspaceId : null,
              partner_joined: Boolean(workspaceRes.partnerName)
            }
          }
        });

        if (error) {
          setRegisterLoading(false);
          console.error('[Register] Supabase Auth signUp error:', error);
          showToast(translateAuthError(error, 'Gagal mendaftarkan akun'), 'error');
          return;
        }

        const sbUser = data?.user;
        if (!sbUser) {
          setRegisterLoading(false);
          showToast('Pendaftaran gagal diproses oleh server. Silakan coba lagi.', 'error');
          return;
        }

        // Detect Supabase silent duplicate email response (empty identities array when Confirm Email is ON)
        if (Array.isArray(sbUser.identities) && sbUser.identities.length === 0) {
          setRegisterLoading(false);
          showToast('Email ini sudah terdaftar. Silakan masuk di tab Masuk.', 'error');
          showLoginTab(email);
          return;
        }

        // 3. Build authoritative profile & synchronize to Supabase public.users with verification
        const finalWorkspaceId = workspaceRes.partnerName ? workspaceRes.workspaceId : ('fam_' + sbUser.id);
        const starterFeatures = {
          debt_ledger: false,
          dual_pocket: false,
          cash_bank_split: true,
          export_reports: false,
          invite_code: workspaceRes.inviteCode,
          is_onboarded: false
        };

        const initialMembers = workspaceRes.partnerName
          ? [
              { id: 'partner', nama: workspaceRes.partnerName, email: '' },
              { id: sbUser.id, nama: nama, email: email }
            ]
          : [{ id: sbUser.id, nama: nama, email: email }];

        const userData = {
          uid: sbUser.id,
          email: email,
          nama: nama,
          role: 'user',
          status: 'active',
          isJoint: true,
          hasPartner: Boolean(workspaceRes.partnerName),
          workspaceMembers: initialMembers,
          groupId: finalWorkspaceId,
          memberId: 'bersama',
          inviteCode: workspaceRes.inviteCode,
          isOnboarded: false,
          features: starterFeatures,
          createdAt: new Date().toISOString()
        };

        const syncRes = await window.syncUserToSupabaseCloud(userData);
        if (!syncRes || !syncRes.ok) {
          setRegisterLoading(false);
          console.error('[Register] Failed to sync profile to Supabase public.users:', syncRes?.error);
          showToast('Akun auth dibuat, namun sinkronisasi profil ke database gagal. Coba masuk kembali beberapa saat lagi.', 'warning');
          return;
        }

        // Mirror metadata locally (no raw password stored for cloud users)
        try {
          const reg = JSON.parse(localStorage.getItem('saldoku_registered_accounts') || '[]');
          if (!reg.some(u => (u.email || '').toLowerCase() === email)) {
            reg.push(userData);
            localStorage.setItem('saldoku_registered_accounts', JSON.stringify(reg));
          }
        } catch (e) {}

        // 4. Branch cleanly depending on whether Supabase Confirm Email is ON or OFF
        if (data.session) {
          // Confirm Email is OFF -> instant login
          setCurrentUser(userData, { skipCloudSync: true });
          const successMsg = workspaceRes.partnerName
            ? `Berhasil terhubung ke dompet pasangan (${workspaceRes.partnerName})!`
            : 'Pendaftaran akun berhasil! Membuka Dashboard...';
          showToast(successMsg, 'success');
          setTimeout(() => { window.location.href = 'dashboard.html'; }, 500);
        } else {
          // Confirm Email is ON -> show guided verification panel
          setRegisterLoading(false);
          formRegister.reset();
          showEmailVerificationPanel(email);
          const successMsg = workspaceRes.partnerName
            ? `Akun siap terhubung ke ${workspaceRes.partnerName}. Cek email untuk konfirmasi!`
            : 'Pendaftaran berhasil! Cek email Anda untuk verifikasi sebelum masuk.';
          showToast(successMsg, 'success');
        }
      } catch (err) {
        setRegisterLoading(false);
        console.error('[Register] Unexpected error:', err);
        showToast(translateAuthError(err, 'Gagal mendaftarkan akun'), 'error');
      }
    });
  }

  // ------------------------------------------------------------------------
  // 2. LOGIN FLOW (Supabase Auth Primary + Seamless Legacy Master Bridge)
  // ------------------------------------------------------------------------
  if (formLogin) {
    formLogin.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = (document.getElementById('login-email')?.value || '').trim();
      const password = document.getElementById('login-password')?.value || '';

      if (!email || !password) {
        showToast('Email dan kata sandi wajib diisi.', 'error');
        return;
      }

      const emailLower = email.toLowerCase();

      // 0. Super Admin Immediate Verification
      if (emailLower === 'admin@saldoku.id' && password === 'admin123') {
        const adminUser = {
          uid: 'admin_master',
          email: 'admin@saldoku.id',
          nama: 'Super Administrator',
          role: 'admin',
          status: 'active',
          isJoint: false,
          groupId: 'admin_workspace'
        };
        setCurrentUser(adminUser, { skipCloudSync: true });
        showToast('Autentikasi Administrator Berhasil.', 'success');
        setTimeout(() => { window.location.href = 'admin.html'; }, 400);
        return;
      }

      setLoginLoading(true);

      // 1. Primary Authentication: Supabase Auth
      const sbClient = await window.ensureSupabaseReady(5000);
      let supabaseAuthError = null;

      if (sbClient) {
        try {
          const { data, error } = await sbClient.auth.signInWithPassword({
            email: emailLower,
            password
          });

          if (!error && data?.user) {
            const sbUser = data.user;
            const { row: sbRow, checked: sbChecked } = await window.fetchSupabaseUserProfile(sbUser.id, sbUser.email);
            const { userObj, isMasterPartner } = buildSessionUser(sbUser, sbRow);

            // Strict Cloud Gatekeeper (Admin Suspend / Delete Enforcement)
            if (!isMasterPartner && userObj.role !== 'admin') {
              if (sbRow && sbRow.status === 'suspended') {
                setLoginLoading(false);
                await sbClient.auth.signOut();
                showToast('Akun Anda dinonaktifkan oleh Administrator.', 'error');
                return;
              }
              if (sbChecked && !sbRow) {
                setLoginLoading(false);
                await sbClient.auth.signOut();
                showToast('Akun tidak terdaftar atau telah dihapus oleh Administrator.', 'error');
                return;
              }
            }

            // Ensure master/first-time row is up to date in public.users
            if (isMasterPartner) {
              await window.syncUserToSupabaseCloud(userObj);
            }

            // Pre-resolve workspace members (solo vs partner) so dashboard renders without flicker
            if (typeof window.resolveWorkspaceMembers === 'function') {
              try {
                const ws = await window.resolveWorkspaceMembers(userObj);
                if (ws && Array.isArray(ws.members)) {
                  userObj.workspaceMembers = ws.members;
                  userObj.hasPartner = ws.hasPartner;
                }
              } catch (e) {}
            }

            setCurrentUser(userObj, { skipCloudSync: true });
            showToast('Autentikasi berhasil. Membuka Dashboard.', 'success');
            setTimeout(() => { window.location.href = 'dashboard.html'; }, 500);
            return;
          }

          supabaseAuthError = error;

          // If user exists in Supabase Auth but hasn't clicked their verification link yet
          const errCode = String(error?.code || '').toLowerCase();
          const errMsg = String(error?.message || '').toLowerCase();
          if (errCode === 'email_not_confirmed' || errMsg.includes('email not confirmed')) {
            setLoginLoading(false);
            showEmailVerificationPanel(emailLower);
            showToast('Email Anda belum diverifikasi. Silakan cek kotak masuk/Spam atau kirim ulang tautan.', 'warning');
            return;
          }
        } catch (err) {
          supabaseAuthError = err;
        }
      }

      // 2. Seamless Legacy Bridge for Pre-Existing Firebase Auth Accounts (e.g. wadwan2219@gmail.com)
      if (window.firebaseAuth && typeof window.isFirebaseConnected === 'function' && window.isFirebaseConnected()) {
        try {
          const userCred = await window.firebaseAuth.signInWithEmailAndPassword(emailLower, password);
          const fbUser = userCred.user;
          const fbEmail = (fbUser.email || '').toLowerCase().trim();
          const isMasterPartner = fbEmail === 'wadwan2219@gmail.com' || fbEmail === 'bersama@gmail.com';

          const { row: sbRow, checked: sbChecked } = await window.fetchSupabaseUserProfile(fbUser.uid, fbEmail);

          if (!isMasterPartner) {
            if (sbRow && sbRow.status === 'suspended') {
              setLoginLoading(false);
              try { await window.firebaseAuth.signOut(); } catch (e) {}
              showToast('Akun Anda dinonaktifkan oleh Administrator.', 'error');
              return;
            }
            if (sbChecked && !sbRow) {
              setLoginLoading(false);
              try { await window.firebaseAuth.signOut(); } catch (e) {}
              showToast('Akun tidak terdaftar atau telah dihapus oleh Administrator.', 'error');
              return;
            }
          }

          const defaultGroupId = isMasterPartner ? 'fam_wadwan_main' : ('fam_' + fbUser.uid);
          const userObj = {
            uid: sbRow?.id || fbUser.uid,
            email: fbEmail,
            nama: sbRow?.nama || fbUser.displayName || fbEmail.split('@')[0].toUpperCase(),
            role: sbRow?.role || (isMasterPartner ? 'partner' : 'user'),
            status: sbRow?.status || 'active',
            isJoint: true,
            groupId: sbRow?.workspace_id || defaultGroupId,
            memberId: 'bersama'
          };

          if (sbRow?.features) {
            userObj.features = sbRow.features;
            if (sbRow.features.invite_code) userObj.inviteCode = sbRow.features.invite_code;
            if (typeof sbRow.features.is_onboarded === 'boolean') userObj.isOnboarded = sbRow.features.is_onboarded;
          }

          if (!isMasterPartner && (userObj.groupId === 'fam_wadwan_main' || userObj.groupId === 'group_default')) {
            userObj.groupId = 'fam_' + fbUser.uid;
            userObj.role = 'user';
          }
          if (typeof getActiveWorkspaceId === 'function') {
            userObj.groupId = getActiveWorkspaceId(userObj);
          }

          await window.syncUserToSupabaseCloud(userObj);
          if (typeof window.resolveWorkspaceMembers === 'function') {
            try {
              const ws = await window.resolveWorkspaceMembers(userObj);
              if (ws && Array.isArray(ws.members)) {
                userObj.workspaceMembers = ws.members;
                userObj.hasPartner = ws.hasPartner;
              }
            } catch (e) {}
          }
          setCurrentUser(userObj, { skipCloudSync: true });
          showToast(isMasterPartner ? 'Autentikasi berhasil. Membuka Akun Bersama.' : 'Autentikasi berhasil. Membuka Dashboard.', 'success');
          setTimeout(() => { window.location.href = 'dashboard.html'; }, 500);
          return;
        } catch (fbErr) {
          // Fall through to check legacy local master accounts if needed
        }
      }

      // 3. Legacy Offline Master Account Fallback (Strictly Master Partner Accounts Only)
      const MASTER_FALLBACKS = [
        { uid: 'wadwan', email: 'wadwan2219@gmail.com', pass: 'wadwan123', nama: 'WADWAN2219 (Akun Bersama)' },
        { uid: 'bersama', email: 'bersama@gmail.com', pass: '123456', nama: 'Iwan & Wadda (Akun Bersama)' }
      ];
      const masterMatch = MASTER_FALLBACKS.find(m => m.email === emailLower && m.pass === password);
      if (masterMatch) {
        const jointUser = {
          uid: masterMatch.uid,
          email: masterMatch.email,
          nama: masterMatch.nama,
          memberId: 'bersama',
          role: 'partner',
          status: 'active',
          inviteCode: 'SLD-MAIN',
          isOnboarded: true,
          features: {
            debt_ledger: true,
            dual_pocket: true,
            cash_bank_split: true,
            export_reports: true,
            invite_code: 'SLD-MAIN',
            is_onboarded: true
          },
          isJoint: true,
          groupId: 'fam_wadwan_main'
        };
        await window.syncUserToSupabaseCloud(jointUser);
        setCurrentUser(jointUser, { skipCloudSync: true });
        showToast('Berhasil masuk ke Akun Bersama.', 'success');
        setTimeout(() => { window.location.href = 'dashboard.html'; }, 500);
        return;
      }

      setLoginLoading(false);
      showToast(translateAuthError(supabaseAuthError, 'Email atau kata sandi tidak valid'), 'error');
    });
  }

  // ------------------------------------------------------------------------
  // 3. SUPABASE AUTH CALLBACKS (Email Verification Redirect & Password Reset)
  // ------------------------------------------------------------------------
  const modalForgot = document.getElementById('modal-forgot-password');
  const formForgot = document.getElementById('form-forgot-password');
  const btnOpenForgot = document.getElementById('btn-open-forgot-password');
  const btnCloseForgot = document.getElementById('btn-close-forgot-modal');
  const forgotEmailInput = document.getElementById('forgot-email');
  const btnSubmitForgot = document.getElementById('btn-submit-forgot');

  const modalReset = document.getElementById('modal-reset-password');
  const formReset = document.getElementById('form-reset-password');
  const btnCloseReset = document.getElementById('btn-close-reset-modal');
  const btnSubmitReset = document.getElementById('btn-submit-reset');

  function toggleSimpleModal(modalEl, open) {
    if (!modalEl) return;
    if (open) {
      modalEl.classList.remove('hidden');
      modalEl.classList.add('flex');
    } else {
      modalEl.classList.add('hidden');
      modalEl.classList.remove('flex');
    }
  }

  if (btnOpenForgot) {
    btnOpenForgot.addEventListener('click', () => {
      const existingEmail = (document.getElementById('login-email')?.value || '').trim();
      if (forgotEmailInput && existingEmail) forgotEmailInput.value = existingEmail;
      toggleSimpleModal(modalForgot, true);
      setTimeout(() => { if (forgotEmailInput) forgotEmailInput.focus(); }, 80);
    });
  }

  if (btnCloseForgot) {
    btnCloseForgot.addEventListener('click', () => toggleSimpleModal(modalForgot, false));
  }
  if (modalForgot) {
    modalForgot.addEventListener('click', (e) => {
      if (e.target === modalForgot) toggleSimpleModal(modalForgot, false);
    });
  }

  if (formForgot) {
    formForgot.addEventListener('submit', async (e) => {
      e.preventDefault();
      const targetEmail = (forgotEmailInput?.value || '').trim().toLowerCase();
      if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
        showToast('Masukkan alamat email yang valid.', 'error');
        return;
      }

      const sbClient = await window.ensureSupabaseReady(5000);
      if (!sbClient) {
        showToast('Server Supabase belum siap. Coba lagi.', 'error');
        return;
      }

      if (btnSubmitForgot) {
        btnSubmitForgot.disabled = true;
        btnSubmitForgot.textContent = 'Mengirim...';
      }

      try {
        const { error } = await sbClient.auth.resetPasswordForEmail(targetEmail, {
          redirectTo: getAuthRedirectUrl()
        });
        if (error) {
          showToast(translateAuthError(error, 'Gagal mengirim tautan reset'), 'error');
        } else {
          showToast(`Tautan reset kata sandi telah dikirim ke ${targetEmail}. Cek kotak masuk/Spam.`, 'success');
          toggleSimpleModal(modalForgot, false);
          formForgot.reset();
        }
      } catch (err) {
        showToast(translateAuthError(err, 'Gagal mengirim tautan reset'), 'error');
      } finally {
        if (btnSubmitForgot) {
          btnSubmitForgot.disabled = false;
          btnSubmitForgot.textContent = 'Kirim Tautan Reset';
        }
      }
    });
  }

  if (btnCloseReset) {
    btnCloseReset.addEventListener('click', () => toggleSimpleModal(modalReset, false));
  }

  if (formReset) {
    formReset.addEventListener('submit', async (e) => {
      e.preventDefault();
      const newPass = document.getElementById('reset-new-password')?.value || '';
      const confirmPass = document.getElementById('reset-confirm-password')?.value || '';

      if (newPass.length < 6) {
        showToast('Kata sandi baru minimal 6 karakter.', 'error');
        return;
      }
      if (newPass !== confirmPass) {
        showToast('Konfirmasi kata sandi baru tidak cocok.', 'error');
        return;
      }

      const sbClient = await window.ensureSupabaseReady(5000);
      if (!sbClient) {
        showToast('Server Supabase belum siap.', 'error');
        return;
      }

      if (btnSubmitReset) {
        btnSubmitReset.disabled = true;
        btnSubmitReset.textContent = 'Menyimpan...';
      }

      try {
        const { error } = await sbClient.auth.updateUser({ password: newPass });
        if (error) {
          showToast(translateAuthError(error, 'Gagal memperbarui kata sandi'), 'error');
        } else {
          showToast('Kata sandi berhasil diperbarui! Silakan masuk dengan sandi baru Anda.', 'success');
          toggleSimpleModal(modalReset, false);
          formReset.reset();
          try { await sbClient.auth.signOut(); } catch (e) {}
          try { window.history.replaceState(null, '', window.location.pathname); } catch (e) {}
          showLoginTab();
        }
      } catch (err) {
        showToast(translateAuthError(err, 'Gagal memperbarui kata sandi'), 'error');
      } finally {
        if (btnSubmitReset) {
          btnSubmitReset.disabled = false;
          btnSubmitReset.textContent = 'Simpan Sandi Baru';
        }
      }
    });
  }

  // Subscribe to Supabase Auth callback events (Email Verification / Password Recovery)
  (async function initSupabaseAuthCallbackListener() {
    const sbClient = await window.ensureSupabaseReady(5000);
    if (!sbClient || !sbClient.auth) return;

    let callbackHandled = false;

    const completeVerifiedCallbackLogin = async (session) => {
      if (callbackHandled || !session || !session.user) return;
      callbackHandled = true;

      const sbUser = session.user;
      const { row: sbRow, checked: sbChecked } = await window.fetchSupabaseUserProfile(sbUser.id, sbUser.email);
      const { userObj, isMasterPartner } = buildSessionUser(sbUser, sbRow);

      if (!isMasterPartner && sbRow && sbRow.status === 'suspended') {
        await sbClient.auth.signOut();
        showToast('Akun Anda dinonaktifkan oleh Administrator.', 'error');
        return;
      }

      // If row wasn't saved earlier during signup, hydrate it from user_metadata right now
      if (!sbRow && sbChecked) {
        await window.syncUserToSupabaseCloud(userObj);
      }

      try {
        window.history.replaceState(null, '', window.location.pathname);
      } catch (e) {}

      setCurrentUser(userObj, { skipCloudSync: true });
      showToast('Email berhasil diverifikasi! Membuka Dashboard...', 'success');
      setTimeout(() => { window.location.href = 'dashboard.html'; }, 600);
    };

    sbClient.auth.onAuthStateChange(async (event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        toggleSimpleModal(modalReset, true);
        return;
      }
      if (event === 'SIGNED_IN' && isAuthCallback && !isRecoveryCallback && session) {
        await completeVerifiedCallbackLogin(session);
      }
    });

    if (isRecoveryCallback) {
      toggleSimpleModal(modalReset, true);
    } else if (isAuthCallback) {
      try {
        const { data } = await sbClient.auth.getSession();
        if (data?.session) {
          await completeVerifiedCallbackLogin(data.session);
        }
      } catch (e) {}
    }
  })();

  // ------------------------------------------------------------------------
  // 4. PIN AUTHENTICATION MODAL FOR PERSONAL MODE: IWAN (1912) & WADDA (2206)
  // ------------------------------------------------------------------------
  const PIN_CREDENTIALS = {
    iwan: '1912',
    wadda: '2206'
  };

  let activePinTarget = 'iwan';

  const modalPinAuth = document.getElementById('modal-pin-auth');
  const pinModalTitle = document.getElementById('pin-modal-title');
  const inputPinCode = document.getElementById('input-pin-code');
  const formPinAuth = document.getElementById('form-pin-auth');
  const btnClosePinModal = document.getElementById('btn-close-pin-modal');

  const demoIwanBtn = document.getElementById('btn-demo-iwan') || document.getElementById('btn-demo-budi');
  const demoWaddaBtn = document.getElementById('btn-demo-wadda') || document.getElementById('btn-demo-ani');

  function openPinModal(target) {
    activePinTarget = target;
    const isIwan = target === 'iwan';
    if (pinModalTitle) {
      pinModalTitle.textContent = isIwan ? 'PIN Pribadi Iwan' : 'PIN Pribadi Wadda';
    }
    if (inputPinCode) {
      inputPinCode.value = '';
    }
    if (modalPinAuth) {
      modalPinAuth.classList.remove('hidden');
      modalPinAuth.classList.add('flex');
      setTimeout(() => {
        if (inputPinCode) inputPinCode.focus();
      }, 100);
    }
  }

  function closePinModal() {
    if (modalPinAuth) {
      modalPinAuth.classList.add('hidden');
      modalPinAuth.classList.remove('flex');
    }
    if (inputPinCode) inputPinCode.value = '';
  }

  if (demoIwanBtn) {
    demoIwanBtn.addEventListener('click', () => openPinModal('iwan'));
  }

  if (demoWaddaBtn) {
    demoWaddaBtn.addEventListener('click', () => openPinModal('wadda'));
  }

  if (btnClosePinModal) {
    btnClosePinModal.addEventListener('click', closePinModal);
  }

  if (modalPinAuth) {
    modalPinAuth.addEventListener('click', (e) => {
      if (e.target === modalPinAuth) closePinModal();
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (modalPinAuth && !modalPinAuth.classList.contains('hidden')) closePinModal();
      if (modalForgot && !modalForgot.classList.contains('hidden')) toggleSimpleModal(modalForgot, false);
      if (modalReset && !modalReset.classList.contains('hidden')) toggleSimpleModal(modalReset, false);
    }
  });

  if (formPinAuth) {
    formPinAuth.addEventListener('submit', (e) => {
      e.preventDefault();
      const enteredPin = inputPinCode ? inputPinCode.value.trim() : '';
      const correctPin = PIN_CREDENTIALS[activePinTarget];

      if (enteredPin !== correctPin) {
        showToast('PIN tidak sesuai. Akses ditolak.', 'error');
        if (inputPinCode) {
          inputPinCode.value = '';
          inputPinCode.focus();
        }
        return;
      }

      // PIN Mode is strictly PERSONAL ACCOUNT (No Debt Feature)
      const isIwan = activePinTarget === 'iwan';
      const personalUser = {
        uid: activePinTarget,
        memberId: activePinTarget,
        nama: isIwan ? 'Iwan (Pribadi)' : 'Wadda (Pribadi)',
        email: isIwan ? 'iwan@pribadi.com' : 'wadda@pribadi.com',
        role: 'personal',
        isJoint: false,
        groupId: 'pribadi_' + activePinTarget
      };

      setCurrentUser(personalUser);
      closePinModal();
      showToast(`Verifikasi berhasil. Membuka sesi ${isIwan ? 'Iwan' : 'Wadda'}.`, 'success');
      setTimeout(() => {
        window.location.href = isIwan ? 'dashboard-iwan.html' : 'dashboard-wadda.html';
      }, 500);
    });
  }
});
