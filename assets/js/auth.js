// ============================================================
// WELL STORE — Authentication & User Management
// Supabase Auth + Demo Mode fallback
// ============================================================

let currentUser = null;     // { id, email, full_name, role }
let allUsers = [];          // For user management view

// ============================================================
// AUTH: Login
// ============================================================
async function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  if (!email || !password) { showToast('Isi email dan password', 'error'); return; }

  const btn = document.getElementById('btn-login');
  btn.disabled = true; btn.textContent = 'Masuk...';

  try {
    if (DEMO_MODE) {
      // Demo: accept any email with password "demo"
      if (password !== 'demo') { showToast('Demo mode: gunakan password "demo"', 'error'); btn.disabled = false; btn.textContent = 'Masuk'; return; }
      const role = email.includes('admin') ? 'admin' : email.includes('cs') ? 'cs' : email.includes('ads') ? 'advertiser' : 'owner';
      currentUser = { id: 'demo-' + role, email, full_name: email.split('@')[0], role };
      showToast(`Login berhasil sebagai ${role.toUpperCase()}`, 'success');
      enterDashboard();
    } else {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      const { data: profile } = await supabase.from('profiles').select('*').eq('id', data.user.id).single();
      if (!profile || !profile.is_active) { await supabase.auth.signOut(); showToast('Akun tidak aktif. Hubungi Owner.', 'error'); btn.disabled = false; btn.textContent = 'Masuk'; return; }
      currentUser = { id: data.user.id, email: data.user.email, full_name: profile.full_name, role: profile.role };
      showToast(`Selamat datang, ${profile.full_name}!`, 'success');
      enterDashboard();
    }
  } catch (err) {
    showToast(err.message || 'Login gagal', 'error');
  }
  btn.disabled = false; btn.textContent = 'Masuk';
}

// ============================================================
// AUTH: Check existing session
// ============================================================
async function checkSession() {
  if (DEMO_MODE) return;
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (session) {
      const { data: profile } = await supabase.from('profiles').select('*').eq('id', session.user.id).single();
      if (profile && profile.is_active) {
        currentUser = { id: session.user.id, email: session.user.email, full_name: profile.full_name, role: profile.role };
        enterDashboard();
      }
    }
  } catch (e) { console.log('No active session'); }
}

// ============================================================
// AUTH: Logout
// ============================================================
async function handleLogout() {
  if (!DEMO_MODE) await supabase.auth.signOut();
  currentUser = null;
  destroyAllCharts();
  document.getElementById('login-page').style.display = '';
  document.getElementById('dashboard').classList.remove('active');
  document.getElementById('login-email').value = '';
  document.getElementById('login-password').value = '';
}

// ============================================================
// AUTH: Setup first Owner (only if no owners exist)
// ============================================================
function showSetupForm() {
  const card = document.querySelector('.login-card');
  const form = document.getElementById('login-form');
  form.innerHTML = `
    <div class="form-group"><label>Nama Lengkap</label><input type="text" id="setup-name" class="form-input" placeholder="Nama Owner" required /></div>
    <div class="form-group"><label>Email</label><input type="email" id="setup-email" class="form-input" placeholder="owner@domain.com" required /></div>
    <div class="form-group"><label>Password</label><input type="password" id="setup-password" class="form-input" placeholder="Min. 6 karakter" required /></div>
    <button type="button" class="btn-primary" onclick="createOwner()">Buat Akun Owner</button>
  `;
  document.getElementById('setup-notice').style.display = 'none';
}

async function createOwner() {
  const name = document.getElementById('setup-name').value.trim();
  const email = document.getElementById('setup-email').value.trim();
  const password = document.getElementById('setup-password').value;
  if (!name || !email || !password) { showToast('Lengkapi semua field', 'error'); return; }
  if (password.length < 6) { showToast('Password minimal 6 karakter', 'error'); return; }

  try {
    if (DEMO_MODE) {
      currentUser = { id: 'owner-1', email, full_name: name, role: 'owner' };
      showToast('Owner berhasil dibuat! (Demo Mode)', 'success');
      enterDashboard();
    } else {
      const { data, error } = await supabase.auth.signUp({
        email, password,
        options: { data: { full_name: name, role: 'owner' } }
      });
      if (error) throw error;
      showToast('Akun Owner berhasil dibuat! Cek email untuk verifikasi.', 'success');
      setTimeout(() => location.reload(), 2000);
    }
  } catch (err) { showToast(err.message, 'error'); }
}

// ============================================================
// USER MANAGEMENT: Invite user (Owner only)
// ============================================================
async function inviteUser() {
  const email = document.getElementById('invite-email').value.trim();
  const name = document.getElementById('invite-name').value.trim();
  const role = document.getElementById('invite-role').value;
  if (!email || !name) { showToast('Isi nama dan email', 'error'); return; }

  try {
    if (DEMO_MODE) {
      allUsers.push({ id: 'demo-' + Date.now(), email, full_name: name, role, is_active: true });
      showToast(`${name} ditambahkan sebagai ${role.toUpperCase()}`, 'success');
      renderUsersView();
    } else {
      // Create user via Supabase Admin API (requires service_role key on backend)
      // For now, use signUp + set metadata
      const tempPass = Math.random().toString(36).slice(-8);
      const { data, error } = await supabase.auth.admin.createUser({
        email, password: tempPass,
        user_metadata: { full_name: name, role },
        email_confirm: true
      });
      if (error) throw error;
      showToast(`${name} ditambahkan! Password sementara: ${tempPass}`, 'success');
      loadUsers();
    }
  } catch (err) {
    showToast(err.message || 'Gagal menambahkan user', 'error');
  }
}

async function toggleUserActive(userId, isActive) {
  if (DEMO_MODE) {
    const u = allUsers.find(u => u.id === userId);
    if (u) { u.is_active = !isActive; renderUsersView(); }
    return;
  }
  await supabase.from('profiles').update({ is_active: !isActive }).eq('id', userId);
  loadUsers();
}

async function loadUsers() {
  if (DEMO_MODE) {
    if (allUsers.length === 0) {
      allUsers = [
        { id: 'demo-owner', email: 'owner@wellstore.com', full_name: 'Owner Demo', role: 'owner', is_active: true },
        { id: 'demo-admin', email: 'admin@wellstore.com', full_name: 'Admin Gudang', role: 'admin', is_active: true },
        { id: 'demo-cs', email: 'cs@wellstore.com', full_name: 'CS Ayu', role: 'cs', is_active: true },
        { id: 'demo-ads', email: 'ads@wellstore.com', full_name: 'Advertiser Budi', role: 'advertiser', is_active: true },
      ];
    }
    return allUsers;
  }
  const { data } = await supabase.from('profiles').select('*').order('created_at');
  allUsers = data || [];
  return allUsers;
}

// ============================================================
// USER MANAGEMENT: Render
// ============================================================
function renderUsersView() {
  const c = document.getElementById('view-users');
  if (!c || currentUser.role !== 'owner') return;

  c.innerHTML = `
    <div class="upload-section">
      <h3 style="margin-bottom:16px">Tambah User Baru</h3>
      <div class="invite-form">
        <input type="text" id="invite-name" placeholder="Nama lengkap" style="flex:1" />
        <input type="email" id="invite-email" placeholder="Email" style="flex:1" />
        <select id="invite-role">
          <option value="cs">CS</option>
          <option value="admin">Admin</option>
          <option value="advertiser">Advertiser</option>
        </select>
        <button class="btn-primary" onclick="inviteUser()" style="width:auto;padding:8px 20px">+ Tambah</button>
      </div>
      ${DEMO_MODE ? '<p style="font-size:11px;color:var(--text-muted)">Demo Mode: password untuk semua user adalah "demo"</p>' : ''}
    </div>

    <div class="table-card">
      <div class="table-card-header"><h3>Daftar User (${allUsers.length})</h3></div>
      <div class="user-list">
        ${allUsers.map(u => `
          <div class="user-card" style="${!u.is_active?'opacity:0.5':''}">
            <div class="user-avatar" style="background:${u.role==='owner'?'var(--accent-purple)':u.role==='admin'?'var(--accent-orange)':u.role==='cs'?'var(--accent-primary)':'var(--accent-cyan)'}">${u.full_name.charAt(0).toUpperCase()}</div>
            <div class="user-meta">
              <div class="user-name">${u.full_name}</div>
              <div class="user-email">${u.email}</div>
            </div>
            <span class="role-badge ${u.role}">${u.role}</span>
            ${u.role !== 'owner' ? `<button class="btn-outline btn-sm" onclick="toggleUserActive('${u.id}', ${u.is_active})">${u.is_active ? 'Nonaktifkan' : 'Aktifkan'}</button>` : ''}
          </div>
        `).join('')}
      </div>
    </div>
  `;
}
