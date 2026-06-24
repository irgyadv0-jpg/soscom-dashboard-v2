// ============================================================
// WELL STORE — Main Application
// Product Master, Order Upload, P&L, Ad Spend, Full Dashboard
// ============================================================

let currentView = 'overview';
let currentPeriod = '30days';
let ordersData = [];
let adSpendData = [];
let leadsData = [];
let productsData = [];
let uploadedData = null;
let tableSearchTimers = {};

// ============================================================
// UTILITIES
// ============================================================
function formatCurrency(val) {
  if (val === undefined || val === null || isNaN(val)) return 'Rp 0';
  return 'Rp ' + new Intl.NumberFormat('id-ID').format(Math.round(val));
}
function formatShort(val) {
  if (Math.abs(val) >= 1e9) return 'Rp ' + (val / 1e9).toFixed(2) + ' M';
  if (Math.abs(val) >= 1e6) return 'Rp ' + (val / 1e6).toFixed(2) + ' Jt';
  if (Math.abs(val) >= 1e3) return 'Rp ' + (val / 1e3).toFixed(0) + ' Rb';
  return 'Rp ' + val;
}
function formatNumber(val) { return new Intl.NumberFormat('id-ID').format(val); }
function formatPct(val) { return parseFloat(val).toFixed(1) + '%'; }

function showToast(message, type = 'info') {
  const c = document.getElementById('toast-container');
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.textContent = message;
  c.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transform = 'translateX(40px)'; setTimeout(() => t.remove(), 300); }, 3500);
}

// ============================================================
// THEME
// ============================================================
function toggleTheme() {
  const html = document.documentElement;
  const current = html.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';
  html.setAttribute('data-theme', next);
  localStorage.setItem('wellstore-theme', next);
  document.getElementById('theme-btn').textContent = next === 'dark' ? '☀️' : '🌙';
  destroyAllCharts();
  setTimeout(() => renderView(currentView), 100);
}

function loadTheme() {
  const saved = localStorage.getItem('wellstore-theme') || 'light';
  document.documentElement.setAttribute('data-theme', saved);
  document.getElementById('theme-btn').textContent = saved === 'dark' ? '☀️' : '🌙';
}

// ============================================================
// DASHBOARD INIT
// ============================================================
function enterDashboard() {
  document.getElementById('login-page').style.display = 'none';
  document.getElementById('dashboard').classList.add('active');

  const el = id => document.getElementById(id);
  if (el('sidebar-user-name')) el('sidebar-user-name').textContent = currentUser.full_name;
  if (el('sidebar-user-role')) el('sidebar-user-role').textContent = currentUser.role.toUpperCase();
  if (el('sidebar-user-avatar')) el('sidebar-user-avatar').textContent = currentUser.full_name.charAt(0).toUpperCase();

  const h = new Date().getHours();
  if (el('greeting-text')) el('greeting-text').textContent = `${h < 12 ? 'Selamat Pagi' : h < 17 ? 'Selamat Siang' : 'Selamat Malam'}, ${currentUser.full_name}`;

  buildNavigation();
  loadAllData();
}

function buildNavigation() {
  const nav = document.getElementById('sidebar-nav');
  const r = currentUser.role;
  let items = [{ id: 'overview', icon: '📊', label: 'Overview', sec: 'DASHBOARD' }];

  if (r === 'owner') {
    items.push(
      { id: 'ads', icon: '💰', label: 'Ad Spend' },
      { id: 'leads', icon: '👥', label: 'Leads & Closing' },
      { id: 'orders', icon: '📦', label: 'Pesanan' },
      { id: 'pnl', icon: '📈', label: 'Profit & Loss', sec: 'KEUANGAN' },
      { id: 'products', icon: '🏷️', label: 'Master Produk', sec: 'DATA' },
      { id: 'upload', icon: '📁', label: 'Upload Data' },
      { id: 'users', icon: '👤', label: 'Kelola User', sec: 'SETTINGS' },
      { id: 'settings', icon: '⚙️', label: 'Koneksi Ads' }
    );
  } else if (r === 'advertiser') {
    items.push(
      { id: 'ads', icon: '💰', label: 'Ad Spend' },
      { id: 'leads', icon: '👥', label: 'Leads' },
      { id: 'pnl', icon: '📈', label: 'Profit & Loss', sec: 'PERFORMA' },
      { id: 'settings', icon: '⚙️', label: 'Koneksi Ads', sec: 'SETTINGS' }
    );
  } else if (r === 'cs') {
    items.push(
      { id: 'leads', icon: '👥', label: 'Leads & Closing', sec: 'DATA CS' },
      { id: 'ads', icon: '💰', label: 'Ad Performa' }
    );
  } else if (r === 'admin') {
    items.push(
      { id: 'orders', icon: '📦', label: 'Pesanan', sec: 'DATA ADMIN' },
      { id: 'products', icon: '🏷️', label: 'Master Produk' },
      { id: 'upload', icon: '📁', label: 'Upload Data' }
    );
  }

  let html = '', curSec = 'DASHBOARD';
  html += `<div class="nav-section-title">${curSec}</div>`;
  items.forEach(it => {
    if (it.sec && it.sec !== curSec) { curSec = it.sec; html += `<div class="nav-section-title">${curSec}</div>`; }
    html += `<div class="nav-item ${it.id === 'overview' ? 'active' : ''}" data-view="${it.id}" onclick="showView('${it.id}')"><span class="nav-icon">${it.icon}</span><span>${it.label}</span></div>`;
  });
  nav.innerHTML = html;
}

// ============================================================
// DATA LOADING
// ============================================================
async function loadAllData() {
  if (DEMO_MODE) {
    productsData = DEMO_DATA.products;
    ordersData = DEMO_DATA.generateOrders(200);
    adSpendData = DEMO_DATA.generateAdSpend(30);
    leadsData = DEMO_DATA.generateLeads(80);
    await loadUsers();
  } else {
    const [{ data: prods }, { data: ords }, { data: ads }, { data: lds }] = await Promise.all([
      supabase.from('products').select('*').eq('is_active', true),
      supabase.from('orders').select('*').order('order_date', { ascending: false }).limit(500),
      supabase.from('ad_spend').select('*').order('spend_date', { ascending: false }).limit(200),
      supabase.from('leads').select('*').order('lead_date', { ascending: false }).limit(200),
    ]);
    productsData = prods || [];
    ordersData = ords || [];
    adSpendData = ads || [];
    leadsData = lds || [];
    await loadUsers();
  }
  updatePeriod(currentPeriod);
}

function refreshDashboard() {
  destroyAllCharts();
  loadAllData();
  showToast('Data di-refresh', 'info');
}

// ============================================================
// PERIOD FILTERING
// ============================================================
function getDateRange(period) {
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  let start = new Date(today);

  switch (period) {
    case 'today': start.setHours(0, 0, 0, 0); break;
    case 'yesterday': start.setDate(start.getDate() - 1); start.setHours(0, 0, 0, 0); today.setDate(today.getDate() - 1); break;
    case '7days': start.setDate(start.getDate() - 7); break;
    case '30days': start.setDate(start.getDate() - 30); break;
    case 'thisMonth': start = new Date(today.getFullYear(), today.getMonth(), 1); break;
    case 'custom':
      const s = document.getElementById('date-start')?.value;
      const e = document.getElementById('date-end')?.value;
      if (s && e) { start = new Date(s); today.setTime(new Date(e).getTime()); today.setHours(23, 59, 59, 999); }
      break;
  }
  return { start, end: today };
}

function filterByPeriod(data, dateField) {
  const { start, end } = getDateRange(currentPeriod);
  return data.filter(d => {
    const date = new Date(d[dateField]);
    return date >= start && date <= end;
  });
}

function updatePeriod(p) {
  currentPeriod = p;
  document.querySelectorAll('.date-btn').forEach(b => b.classList.toggle('active', b.dataset.period === p));
  const ci = document.getElementById('custom-date-inputs');
  if (ci) ci.classList.toggle('active', p === 'custom');
  renderView(currentView);
}

function applyCustomDateRange() {
  if (!document.getElementById('date-start').value || !document.getElementById('date-end').value) { showToast('Pilih tanggal', 'error'); return; }
  currentPeriod = 'custom';
  renderView(currentView);
}

// ============================================================
// VIEW MANAGEMENT
// ============================================================
function showView(id) {
  currentView = id;
  document.querySelectorAll('.nav-item').forEach(i => i.classList.toggle('active', i.dataset.view === id));
  document.querySelectorAll('.view-section').forEach(s => s.classList.remove('active'));
  const t = document.getElementById(`view-${id}`);
  if (t) t.classList.add('active');

  const titles = { overview: 'Overview', ads: 'Ad Spend', leads: 'Leads & Closing', orders: 'Pesanan', pnl: 'Profit & Loss', products: 'Master Produk', upload: 'Upload Data', users: 'Kelola User', settings: 'Koneksi Ads' };
  document.getElementById('page-title').textContent = titles[id] || 'Dashboard';

  renderView(id);
  document.querySelector('.sidebar')?.classList.remove('open');
}

function renderView(id) {
  switch (id) {
    case 'overview': renderOverview(); break;
    case 'ads': renderAdsView(); break;
    case 'leads': renderLeadsView(); break;
    case 'orders': renderOrdersView(); break;
    case 'pnl': renderPnLView(); break;
    case 'products': renderProductsView(); break;
    case 'upload': renderUploadView(); break;
    case 'users': renderUsersView(); break;
    case 'settings': renderSettingsView(); break;
  }
}

// ============================================================
// KPI Builder
// ============================================================
function kpi(color, label, icon, value, sub, subDir) {
  return `<div class="kpi-card ${color}">
    <div class="kpi-header"><span class="kpi-label">${label}</span><div class="kpi-icon">${icon}</div></div>
    <div class="kpi-value">${value}</div>
    ${sub ? `<div class="kpi-footer"><span class="kpi-change ${subDir || ''}">${sub}</span></div>` : ''}
  </div>`;
}

// ============================================================
// SUMMARY CALCULATOR
// ============================================================
function calcSummary() {
  const orders = filterByPeriod(ordersData, 'order_date');
  const ads = filterByPeriod(adSpendData, 'spend_date');
  const leads = filterByPeriod(leadsData, 'lead_date');

  const totalOrders = orders.length;
  const delivered = orders.filter(o => o.status === 'Delivered');
  const retur = orders.filter(o => o.status === 'Retur');

  const gmv = orders.reduce((s, o) => s + o.gmv, 0);
  const shippingCost = orders.reduce((s, o) => s + o.shipping_cost, 0);
  const discount = orders.reduce((s, o) => s + (o.discount || 0), 0);
  const adminFee = orders.reduce((s, o) => s + (o.admin_fee || 0), 0);
  const netGMV = gmv - shippingCost - discount - adminFee;
  const totalHPP = orders.reduce((s, o) => s + o.total_hpp, 0);
  const grossProfit = netGMV - totalHPP;

  const totalSpend = ads.reduce((s, a) => s + a.spend, 0);
  const fbSpend = ads.filter(a => a.platform === 'facebook').reduce((s, a) => s + a.spend, 0);
  const ttSpend = ads.filter(a => a.platform === 'tiktok').reduce((s, a) => s + a.spend, 0);
  const gSpend = ads.filter(a => a.platform === 'google').reduce((s, a) => s + a.spend, 0);

  const totalImpressions = ads.reduce((s, a) => s + a.impressions, 0);
  const totalClicks = ads.reduce((s, a) => s + a.clicks, 0);
  const totalLeads = ads.reduce((s, a) => s + a.leads, 0);
  const totalConversions = ads.reduce((s, a) => s + a.conversions, 0);

  const totalOps = Object.values(DEMO_DATA.operationalCosts).reduce((a, b) => a + b, 0);
  const netProfit = grossProfit - totalSpend - totalOps;
  const roas = totalSpend > 0 ? gmv / totalSpend : 0;
  const roi = (totalSpend + totalOps + totalHPP) > 0 ? (netProfit / (totalSpend + totalOps + totalHPP) * 100) : 0;
  const cpp = delivered.length > 0 ? totalSpend / delivered.length : 0;
  const closingCount = leads.filter(l => l.status === 'Closing').length;
  const closingRate = leads.length > 0 ? (closingCount / leads.length * 100) : 0;

  return {
    orders, ads, leads, totalOrders,
    deliveredCount: delivered.length, returCount: retur.length,
    gmv, shippingCost, discount, adminFee, netGMV, totalHPP, grossProfit,
    totalSpend, fbSpend, ttSpend, gSpend, fb_spend: fbSpend, tt_spend: ttSpend, g_spend: gSpend,
    totalImpressions, totalClicks, totalLeads, totalConversions,
    totalOps, netProfit, roas, roi, cpp,
    closingCount, closingRate,
    cpl: totalLeads > 0 ? totalSpend / totalLeads : 0,
    cpc: totalClicks > 0 ? totalSpend / totalClicks : 0,
    ctr: totalImpressions > 0 ? (totalClicks / totalImpressions * 100) : 0,
    paidRatio: totalOrders > 0 ? (delivered.length / totalOrders * 100) : 0,
    avgOrderValue: totalOrders > 0 ? Math.round(gmv / totalOrders) : 0,
    grossMargin: gmv > 0 ? (grossProfit / gmv * 100) : 0,
    netMargin: gmv > 0 ? (netProfit / gmv * 100) : 0,
  };
}

// ============================================================
// RENDER: Overview (like orderonline.id style)
// ============================================================
function renderOverview() {
  const c = document.getElementById('view-overview');
  if (!c) return;
  const s = calcSummary();
  const role = currentUser.role;

  let html = '';

  // Transaction KPIs (like orderonline)
  if (role === 'owner' || role === 'advertiser') {
    html += `<div class="kpi-grid">
      ${kpi('blue', 'Total Orders', '📦', formatNumber(s.totalOrders), '')}
      ${kpi('green', 'Delivered', '✅', formatNumber(s.deliveredCount), `${formatPct(s.paidRatio)} sukses`, 'up')}
      ${kpi('cyan', 'GMV', '💰', formatShort(s.gmv), '')}
      ${kpi('purple', 'ROAS', '📈', s.roas.toFixed(2) + 'x', s.roas >= 2 ? 'Baik' : 'Perlu Optimasi', s.roas >= 2 ? 'up' : 'down')}
      ${kpi('orange', 'Ad Spend', '💸', formatShort(s.totalSpend), '')}
      ${kpi('red', 'Retur', '🔄', formatNumber(s.returCount), s.returCount > 0 ? formatPct(s.returCount / s.totalOrders * 100) : '0%', 'down')}
    </div>`;
  }
  if (role === 'cs') {
    html += `<div class="kpi-grid">
      ${kpi('blue', 'Total Leads', '👥', formatNumber(s.leads.length), '')}
      ${kpi('green', 'Closing', '✅', formatNumber(s.closingCount), '')}
      ${kpi('purple', 'Closing Rate', '🎯', formatPct(s.closingRate), s.closingRate >= 20 ? 'Target tercapai' : 'Di bawah target', s.closingRate >= 20 ? 'up' : 'down')}
      ${kpi('orange', 'Total Ad Spend', '💰', formatShort(s.totalSpend), '')}
    </div>`;
  }
  if (role === 'admin') {
    html += `<div class="kpi-grid">
      ${kpi('blue', 'Total Orders', '📦', formatNumber(s.totalOrders), '')}
      ${kpi('green', 'Delivered', '✅', formatNumber(s.deliveredCount), formatPct(s.paidRatio) + ' sukses', 'up')}
      ${kpi('cyan', 'GMV', '💰', formatShort(s.gmv), '')}
      ${kpi('red', 'Retur', '🔄', formatNumber(s.returCount), '')}
    </div>`;
  }

  // Revenue flow (Owner/Advertiser)
  if (role === 'owner' || role === 'advertiser') {
    html += `<div class="pnl-flow">
      <div class="pnl-item neutral"><div class="pnl-label">GMV</div><div class="pnl-value">${formatShort(s.gmv)}</div></div>
      <div class="pnl-item negative"><div class="pnl-label">Ongkos Kirim</div><div class="pnl-value">- ${formatShort(s.shippingCost)}</div></div>
      <div class="pnl-item negative"><div class="pnl-label">Diskon & Fee</div><div class="pnl-value">- ${formatShort(s.discount + s.adminFee)}</div></div>
      <div class="pnl-item neutral"><div class="pnl-label">Net GMV</div><div class="pnl-value">${formatShort(s.netGMV)}</div></div>
      <div class="pnl-item negative"><div class="pnl-label">HPP</div><div class="pnl-value">- ${formatShort(s.totalHPP)}</div></div>
      <div class="pnl-item ${s.netProfit >= 0 ? 'positive' : 'negative'} highlight"><div class="pnl-label">Net Profit</div><div class="pnl-value">${s.netProfit >= 0 ? '+' : ''}${formatShort(s.netProfit)}</div></div>
    </div>`;
  }

  // Charts
  if (role === 'owner' || role === 'advertiser') {
    html += `<div class="charts-grid">
      <div class="chart-card full-width">
        <div class="chart-card-header"><h3>Tren Order & GMV Harian</h3></div>
        <div class="chart-container"><canvas id="chart-ov-trend"></canvas></div>
      </div>
      <div class="chart-card">
        <div class="chart-card-header"><h3>Ad Spend per Platform</h3></div>
        <div class="chart-container"><canvas id="chart-ov-spend"></canvas></div>
      </div>
      <div class="chart-card">
        <div class="chart-card-header"><h3>Revenue per Brand</h3></div>
        <div class="chart-container"><canvas id="chart-ov-brand"></canvas></div>
      </div>
    </div>`;
  } else if (role === 'cs') {
    html += `<div class="charts-grid">
      <div class="chart-card"><div class="chart-card-header"><h3>Funnel Leads</h3></div><div class="chart-container"><canvas id="chart-ov-funnel"></canvas></div></div>
      <div class="chart-card"><div class="chart-card-header"><h3>Closing Rate</h3></div><div class="chart-container"><canvas id="chart-ov-cr"></canvas></div></div>
    </div>`;
  } else if (role === 'admin') {
    html += `<div class="charts-grid">
      <div class="chart-card"><div class="chart-card-header"><h3>Status Pengiriman</h3></div><div class="chart-container"><canvas id="chart-ov-status"></canvas></div></div>
      <div class="chart-card"><div class="chart-card-header"><h3>Revenue per Brand</h3></div><div class="chart-container"><canvas id="chart-ov-brand2"></canvas></div></div>
    </div>`;
  }

  c.innerHTML = html;

  setTimeout(() => {
    if (role === 'owner' || role === 'advertiser') {
      renderTransactionTrend('chart-ov-trend', s.orders);
      renderSpendDistribution('chart-ov-spend', s);
      renderBrandRevenue('chart-ov-brand', s.orders);
    } else if (role === 'cs') {
      renderLeadsFunnel('chart-ov-funnel', s.leads);
      renderClosingRateGauge('chart-ov-cr', s.closingRate);
    } else if (role === 'admin') {
      renderOrderStatus('chart-ov-status', s.orders);
      renderBrandRevenue('chart-ov-brand2', s.orders);
    }
  }, 80);
}

// ============================================================
// RENDER: Ads View
// ============================================================
function renderAdsView() {
  const c = document.getElementById('view-ads');
  if (!c) return;
  const s = calcSummary();

  const fbCPL = s.ads.filter(a => a.platform === 'facebook').reduce((s, a) => s + a.leads, 0);
  const ttCPL = s.ads.filter(a => a.platform === 'tiktok').reduce((s, a) => s + a.leads, 0);
  const gCPL = s.ads.filter(a => a.platform === 'google').reduce((s, a) => s + a.leads, 0);

  const platformCard = (icon, cls, name, spend, leads, clicks) => {
    const cpl = leads > 0 ? Math.round(spend / leads) : 0;
    const cpc = clicks > 0 ? Math.round(spend / clicks) : 0;
    return `<div class="ad-platform-card">
      <div class="platform-header">
        <div class="platform-icon ${cls}">${icon}</div>
        <div><div class="platform-name">${name}</div><div class="platform-status connected">● Connected</div></div>
      </div>
      <div class="platform-metrics">
        <div class="platform-metric"><div class="metric-label">Spend</div><div class="metric-value">${formatShort(spend)}</div></div>
        <div class="platform-metric"><div class="metric-label">Leads</div><div class="metric-value">${formatNumber(leads)}</div></div>
        <div class="platform-metric"><div class="metric-label">CPL</div><div class="metric-value">${formatCurrency(cpl)}</div></div>
        <div class="platform-metric"><div class="metric-label">CPC</div><div class="metric-value">${formatCurrency(cpc)}</div></div>
      </div>
    </div>`;
  };

  c.innerHTML = `
    <div class="kpi-grid">
      ${kpi('blue', 'Total Spend', '💸', formatShort(s.totalSpend), '')}
      ${kpi('green', 'Total Leads', '👥', formatNumber(s.totalLeads), '')}
      ${kpi('orange', 'CPL (rata-rata)', '🎯', formatCurrency(Math.round(s.cpl)), '')}
      ${kpi('purple', 'ROAS', '📈', s.roas.toFixed(2) + 'x', '')}
      ${kpi('cyan', 'CPP', '💵', formatCurrency(Math.round(s.cpp)), 'Cost per Purchase')}
      ${kpi('red', 'ROI', '📊', formatPct(s.roi), s.roi >= 0 ? 'Profit' : 'Loss', s.roi >= 0 ? 'up' : 'down')}
    </div>

    <div class="platform-cards">
      ${platformCard('f', 'facebook', 'Facebook Ads', s.fbSpend, fbCPL, s.ads.filter(a => a.platform === 'facebook').reduce((s, a) => s + a.clicks, 0))}
      ${platformCard('♫', 'tiktok', 'TikTok Ads', s.ttSpend, ttCPL, s.ads.filter(a => a.platform === 'tiktok').reduce((s, a) => s + a.clicks, 0))}
      ${platformCard('G', 'google', 'Google Ads', s.gSpend, gCPL, s.ads.filter(a => a.platform === 'google').reduce((s, a) => s + a.clicks, 0))}
    </div>

    <div class="charts-grid">
      <div class="chart-card full-width">
        <div class="chart-card-header"><h3>Tren Ad Spend Harian</h3>
          <div class="chart-legend">
            <div class="legend-item"><span class="legend-dot" style="background:#1877f2"></span>Facebook</div>
            <div class="legend-item"><span class="legend-dot" style="background:#00f2ea"></span>TikTok</div>
            <div class="legend-item"><span class="legend-dot" style="background:#ea4335"></span>Google</div>
          </div>
        </div>
        <div class="chart-container"><canvas id="chart-ads-trend"></canvas></div>
      </div>
      <div class="chart-card">
        <div class="chart-card-header"><h3>Distribusi Spend</h3></div>
        <div class="chart-container"><canvas id="chart-ads-dist"></canvas></div>
      </div>
      <div class="chart-card">
        <div class="chart-card-header"><h3>Leads by Source</h3></div>
        <div class="chart-container"><canvas id="chart-ads-src"></canvas></div>
      </div>
    </div>`;

  setTimeout(() => {
    renderAdSpendTrend('chart-ads-trend', s.ads);
    renderSpendDistribution('chart-ads-dist', s);
    renderLeadsBySource('chart-ads-src', s.leads);
  }, 80);
}

// ============================================================
// RENDER: Leads View
// ============================================================
function renderLeadsView() {
  const c = document.getElementById('view-leads');
  if (!c) return;
  const s = calcSummary();
  const closingVal = s.leads.filter(l => l.status === 'Closing').reduce((s, l) => s + l.estimated_value, 0);

  c.innerHTML = `
    <div class="kpi-grid">
      ${kpi('blue', 'Total Leads', '👥', formatNumber(s.leads.length), '')}
      ${kpi('green', 'Closing', '✅', formatNumber(s.closingCount), '')}
      ${kpi('orange', 'Follow Up', '📞', formatNumber(s.leads.filter(l => l.status === 'Follow Up').length), '')}
      ${kpi('purple', 'Closing Rate', '🎯', formatPct(s.closingRate), s.closingRate >= 20 ? 'Target tercapai' : 'Di bawah target', s.closingRate >= 20 ? 'up' : 'down')}
      ${kpi('cyan', 'Nilai Closing', '💵', formatShort(closingVal), '')}
    </div>
    <div class="charts-grid">
      <div class="chart-card"><div class="chart-card-header"><h3>Funnel Leads</h3></div><div class="chart-container"><canvas id="chart-ld-funnel"></canvas></div></div>
      <div class="chart-card"><div class="chart-card-header"><h3>Closing Rate</h3></div><div class="chart-container"><canvas id="chart-ld-cr"></canvas></div></div>
    </div>
    <div class="table-card">
      <div class="table-card-header">
        <h3>Data Leads</h3>
        <div class="table-actions">
          <input type="text" class="table-search" placeholder="Cari nama, brand..." oninput="filterTable('leads', this.value)" id="leads-search" />
          <div class="filter-chips" id="leads-filters">
            <span class="filter-chip active" onclick="filterStatus(this,'leads','all')">Semua</span>
            <span class="filter-chip" onclick="filterStatus(this,'leads','Baru')">Baru</span>
            <span class="filter-chip" onclick="filterStatus(this,'leads','Follow Up')">Follow Up</span>
            <span class="filter-chip" onclick="filterStatus(this,'leads','Closing')">Closing</span>
            <span class="filter-chip" onclick="filterStatus(this,'leads','Lost')">Lost</span>
          </div>
        </div>
      </div>
      <div class="table-wrapper" id="leads-table">${buildLeadsTable(s.leads)}</div>
    </div>`;

  setTimeout(() => {
    renderLeadsFunnel('chart-ld-funnel', s.leads);
    renderClosingRateGauge('chart-ld-cr', s.closingRate);
  }, 80);
}

let currentFilters = { leads: 'all', orders: 'all' };

function filterStatus(chip, type, status) {
  currentFilters[type] = status;
  document.querySelectorAll(`#${type}-filters .filter-chip`).forEach(c => c.classList.remove('active'));
  chip.classList.add('active');
  applyFilter(type);
}

function filterTable(type, query) {
  clearTimeout(tableSearchTimers[type]);
  tableSearchTimers[type] = setTimeout(() => applyFilter(type, query), 200);
}

function applyFilter(type, query) {
  query = query || document.getElementById(`${type}-search`)?.value || '';
  const s = calcSummary();

  if (type === 'leads') {
    let data = s.leads;
    if (currentFilters.leads !== 'all') data = data.filter(l => l.status === currentFilters.leads);
    if (query) { const q = query.toLowerCase(); data = data.filter(l => l.name.toLowerCase().includes(q) || l.brand.toLowerCase().includes(q) || l.source.toLowerCase().includes(q)); }
    document.getElementById('leads-table').innerHTML = buildLeadsTable(data);
  } else if (type === 'orders') {
    let data = s.orders;
    if (currentFilters.orders !== 'all') data = data.filter(o => o.status === currentFilters.orders);
    if (query) { const q = query.toLowerCase(); data = data.filter(o => o.customer_name.toLowerCase().includes(q) || o.brand.toLowerCase().includes(q) || o.product_name.toLowerCase().includes(q)); }
    document.getElementById('orders-table').innerHTML = buildOrdersTable(data);
  }
}

function buildLeadsTable(data) {
  if (!data.length) return '<div class="empty-state"><div class="empty-icon">📭</div><h3>Tidak ada data</h3></div>';
  return `<table class="data-table"><thead><tr><th>Nama</th><th>Source</th><th>Brand</th><th>Produk</th><th>Nilai</th><th>CS</th><th>Status</th><th>Tanggal</th></tr></thead><tbody>
    ${data.map(l => `<tr>
      <td style="font-weight:600">${l.name}</td>
      <td>${l.source}</td>
      <td style="font-weight:700;color:var(--accent-primary)">${l.brand}</td>
      <td style="font-size:12px;max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${l.product}</td>
      <td class="mono">${formatCurrency(l.estimated_value)}</td>
      <td>${l.cs_name || '-'}</td>
      <td><span class="status-badge ${l.status === 'Closing' ? 'success' : l.status === 'Follow Up' ? 'pending' : l.status === 'Lost' ? 'failed' : 'processing'}">${l.status}</span></td>
      <td style="color:var(--text-muted);font-size:12px">${l.lead_date}</td>
    </tr>`).join('')}
  </tbody></table>`;
}

// ============================================================
// RENDER: Orders View
// ============================================================
function renderOrdersView() {
  const c = document.getElementById('view-orders');
  if (!c) return;
  const s = calcSummary();

  c.innerHTML = `
    <div class="kpi-grid">
      ${kpi('blue', 'Total Order', '📦', formatNumber(s.totalOrders), '')}
      ${kpi('green', 'Delivered', '✅', formatNumber(s.deliveredCount), formatPct(s.paidRatio) + ' sukses', 'up')}
      ${kpi('cyan', 'GMV', '💰', formatShort(s.gmv), '')}
      ${kpi('orange', 'Rata-rata Order', '💳', formatCurrency(s.avgOrderValue), '')}
      ${kpi('red', 'Retur', '🔄', formatNumber(s.returCount), '')}
    </div>
    <div class="charts-grid">
      <div class="chart-card full-width"><div class="chart-card-header"><h3>Tren Order Harian</h3></div><div class="chart-container"><canvas id="chart-ord-trend"></canvas></div></div>
      <div class="chart-card"><div class="chart-card-header"><h3>Status Pengiriman</h3></div><div class="chart-container"><canvas id="chart-ord-status"></canvas></div></div>
      <div class="chart-card"><div class="chart-card-header"><h3>Revenue per Brand</h3></div><div class="chart-container"><canvas id="chart-ord-brand"></canvas></div></div>
    </div>
    <div class="table-card">
      <div class="table-card-header">
        <h3>Data Pesanan</h3>
        <div class="table-actions">
          <input type="text" class="table-search" placeholder="Cari customer, brand..." oninput="filterTable('orders', this.value)" id="orders-search" />
          <div class="filter-chips" id="orders-filters">
            <span class="filter-chip active" onclick="filterStatus(this,'orders','all')">Semua</span>
            <span class="filter-chip" onclick="filterStatus(this,'orders','Dikemas')">Dikemas</span>
            <span class="filter-chip" onclick="filterStatus(this,'orders','Dikirim')">Dikirim</span>
            <span class="filter-chip" onclick="filterStatus(this,'orders','Delivered')">Delivered</span>
            <span class="filter-chip" onclick="filterStatus(this,'orders','Retur')">Retur</span>
          </div>
          <button class="btn-outline btn-sm" onclick="exportOrdersCSV()">📄 Export</button>
        </div>
      </div>
      <div class="table-wrapper" id="orders-table">${buildOrdersTable(s.orders)}</div>
    </div>`;

  setTimeout(() => {
    renderTransactionTrend('chart-ord-trend', s.orders);
    renderOrderStatus('chart-ord-status', s.orders);
    renderBrandRevenue('chart-ord-brand', s.orders);
  }, 80);
}

function buildOrdersTable(data) {
  if (!data.length) return '<div class="empty-state"><div class="empty-icon">📭</div><h3>Tidak ada data</h3></div>';
  return `<table class="data-table"><thead><tr><th>ID</th><th>Customer</th><th>Brand</th><th>Produk</th><th>Qty</th><th>GMV</th><th>Ongkir</th><th>Net</th><th>Kurir</th><th>Status</th><th>Tanggal</th></tr></thead><tbody>
    ${data.map(o => `<tr>
      <td class="mono" style="color:var(--text-muted);font-size:11px">${o.order_id}</td>
      <td style="font-weight:600">${o.customer_name}</td>
      <td style="font-weight:700;color:var(--accent-primary)">${o.brand}</td>
      <td style="font-size:12px;max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${o.product_name}</td>
      <td>${o.qty}</td>
      <td class="mono">${formatCurrency(o.gmv)}</td>
      <td class="mono" style="color:var(--accent-red)">${formatCurrency(o.shipping_cost)}</td>
      <td class="mono">${formatCurrency(o.net_gmv)}</td>
      <td>${o.courier}</td>
      <td><span class="status-badge ${o.status === 'Delivered' ? 'success' : o.status === 'Dikirim' ? 'processing' : o.status === 'Retur' ? 'failed' : 'pending'}">${o.status}</span></td>
      <td style="color:var(--text-muted);font-size:12px">${o.order_date}</td>
    </tr>`).join('')}
  </tbody></table>`;
}

// ============================================================
// RENDER: P&L View
// ============================================================
function renderPnLView() {
  const c = document.getElementById('view-pnl');
  if (!c) return;
  const s = calcSummary();

  const profitClass = s.netProfit >= 0 ? 'profit' : 'loss';

  // Monthly data for chart
  const months = [];
  const today = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    const label = d.toLocaleDateString('id-ID', { month: 'short' });
    const monthOrders = ordersData.filter(o => {
      const od = new Date(o.order_date);
      return od.getMonth() === d.getMonth() && od.getFullYear() === d.getFullYear();
    });
    const rev = monthOrders.reduce((s, o) => s + o.gmv, 0);
    const cogs = monthOrders.reduce((s, o) => s + o.total_hpp, 0);
    months.push({ label, revenue: rev, cogs });
  }

  c.innerHTML = `
    <div class="profit-banner ${profitClass}">
      <div class="banner-icon">${s.netProfit >= 0 ? '📈' : '📉'}</div>
      <div class="banner-content">
        <div class="banner-title">Estimasi Net Profit Periode Ini</div>
        <div class="banner-value">${s.netProfit >= 0 ? '+' : ''}${formatCurrency(s.netProfit)}</div>
      </div>
      <div class="banner-margin">
        <div class="margin-label">Net Margin</div>
        <div class="margin-value" style="color:${s.netProfit >= 0 ? 'var(--accent-green)' : 'var(--accent-red)'}">${formatPct(s.netMargin)}</div>
      </div>
    </div>

    <div class="pnl-flow">
      <div class="pnl-item neutral"><div class="pnl-label">GMV</div><div class="pnl-value">${formatShort(s.gmv)}</div></div>
      <div class="pnl-item negative"><div class="pnl-label">Ongkos Kirim</div><div class="pnl-value">- ${formatShort(s.shippingCost)}</div></div>
      <div class="pnl-item negative"><div class="pnl-label">Diskon</div><div class="pnl-value">- ${formatShort(s.discount)}</div></div>
      <div class="pnl-item negative"><div class="pnl-label">Admin Fee</div><div class="pnl-value">- ${formatShort(s.adminFee)}</div></div>
      <div class="pnl-item neutral"><div class="pnl-label">Net GMV</div><div class="pnl-value">${formatShort(s.netGMV)}</div></div>
      <div class="pnl-item negative"><div class="pnl-label">HPP / COGS</div><div class="pnl-value">- ${formatShort(s.totalHPP)}</div></div>
      <div class="pnl-item ${s.grossProfit >= 0 ? 'positive' : 'negative'}"><div class="pnl-label">Gross Profit</div><div class="pnl-value">${formatShort(s.grossProfit)}</div></div>
      <div class="pnl-item negative"><div class="pnl-label">Ad Spend</div><div class="pnl-value">- ${formatShort(s.totalSpend)}</div></div>
      <div class="pnl-item negative"><div class="pnl-label">Operasional</div><div class="pnl-value">- ${formatShort(s.totalOps)}</div></div>
      <div class="pnl-item ${s.netProfit >= 0 ? 'positive' : 'negative'} highlight"><div class="pnl-label">NET PROFIT</div><div class="pnl-value">${s.netProfit >= 0 ? '+' : ''}${formatShort(s.netProfit)}</div></div>
    </div>

    <div class="kpi-grid">
      ${kpi('blue', 'ROAS', '📊', s.roas.toFixed(2) + 'x', s.roas >= 2 ? 'Baik' : 'Perlu Optimasi', s.roas >= 2 ? 'up' : 'down')}
      ${kpi('purple', 'ROI', '📈', formatPct(s.roi), s.roi >= 0 ? 'Profit' : 'Loss', s.roi >= 0 ? 'up' : 'down')}
      ${kpi('orange', 'CPP', '🎯', formatCurrency(Math.round(s.cpp)), 'Cost per Purchase')}
      ${kpi('green', 'Gross Margin', '💵', formatPct(s.grossMargin), '')}
      ${kpi('cyan', 'Avg Order Value', '💳', formatCurrency(s.avgOrderValue), '')}
      ${kpi('red', 'Paid Ratio', '✅', formatPct(s.paidRatio), '')}
    </div>

    <div class="charts-grid">
      <div class="chart-card full-width">
        <div class="chart-card-header"><h3>P&L Waterfall</h3></div>
        <div class="chart-container"><canvas id="chart-pnl-wf"></canvas></div>
      </div>
      <div class="chart-card full-width">
        <div class="chart-card-header"><h3>Revenue vs COGS (6 Bulan)</h3></div>
        <div class="chart-container"><canvas id="chart-pnl-rev"></canvas></div>
      </div>
    </div>

    <div class="upload-section">
      <div class="table-card-header" style="margin-bottom:16px"><h3>Biaya Operasional Bulanan</h3><button class="btn-outline btn-sm" onclick="saveOps()">💾 Simpan</button></div>
      <div class="ops-costs-grid">
        ${Object.entries(DEMO_DATA.operationalCosts).map(([k, v]) => `<div class="ops-cost-input"><label>${k}</label><input type="text" id="ops-${k.replace(/\s/g, '_')}" value="${formatNumber(v)}" oninput="formatOpsInput(this)"/></div>`).join('')}
      </div>
    </div>`;

  setTimeout(() => {
    renderPnLWaterfall('chart-pnl-wf', [
      { label: 'GMV', value: s.gmv },
      { label: 'Ongkir', value: -s.shippingCost },
      { label: 'Diskon', value: -s.discount },
      { label: 'Fee', value: -s.adminFee },
      { label: 'HPP', value: -s.totalHPP },
      { label: 'Ad Spend', value: -s.totalSpend },
      { label: 'Ops', value: -s.totalOps },
      { label: 'Net Profit', value: s.netProfit },
    ]);
    renderRevenueCOGS('chart-pnl-rev', months);
  }, 80);
}

function formatOpsInput(input) { let v = input.value.replace(/[^0-9]/g, ''); if (v) input.value = formatNumber(parseInt(v)); }
function saveOps() {
  Object.keys(DEMO_DATA.operationalCosts).forEach(k => {
    const i = document.getElementById(`ops-${k.replace(/\s/g, '_')}`);
    if (i) DEMO_DATA.operationalCosts[k] = parseInt(i.value.replace(/[^0-9]/g, '')) || 0;
  });
  showToast('Biaya operasional disimpan!', 'success');
  if (currentView === 'pnl') renderPnLView();
}

// ============================================================
// RENDER: Products View (Master Produk)
// ============================================================
function renderProductsView() {
  const c = document.getElementById('view-products');
  if (!c) return;

  c.innerHTML = `
    <div class="upload-section">
      <div class="table-card-header" style="margin-bottom:16px">
        <h3>Tambah Produk</h3>
        <button class="btn-outline btn-sm" onclick="showProductModal()">+ Tambah Manual</button>
      </div>
      <div class="upload-zone" id="product-upload-zone">
        <div class="upload-icon">📦</div>
        <h4>Upload Master Produk (CSV/Excel)</h4>
        <p>Kolom: Nama Produk, Brand, SKU, HPP, Harga Jual, Berat (gram), Kategori</p>
        <input type="file" accept=".csv,.xlsx,.xls" onchange="handleProductUpload(event)"/>
      </div>
    </div>

    <div class="table-card">
      <div class="table-card-header">
        <h3>Master Produk (${productsData.length})</h3>
        <input type="text" class="table-search" placeholder="Cari produk..." oninput="filterProducts(this.value)" />
      </div>
      <div class="table-wrapper" id="products-table">${buildProductsTable(productsData)}</div>
    </div>`;
}

function buildProductsTable(data) {
  if (!data.length) return '<div class="empty-state"><div class="empty-icon">📦</div><h3>Belum ada produk</h3><p>Upload file master produk atau tambah manual</p></div>';
  return `<table class="data-table"><thead><tr><th>Nama Produk</th><th>Brand</th><th>SKU</th><th>HPP</th><th>Harga Jual</th><th>Margin</th><th>Berat</th><th>Kategori</th></tr></thead><tbody>
    ${data.map(p => {
      const margin = p.selling_price > 0 ? ((p.selling_price - p.hpp) / p.selling_price * 100).toFixed(1) : 0;
      return `<tr>
        <td style="font-weight:600">${p.name}</td>
        <td style="font-weight:700;color:var(--accent-primary)">${p.brand || '-'}</td>
        <td class="mono" style="font-size:11px;color:var(--text-muted)">${p.sku || '-'}</td>
        <td class="mono" style="color:var(--accent-red)">${formatCurrency(p.hpp)}</td>
        <td class="mono" style="color:var(--accent-green);font-weight:700">${formatCurrency(p.selling_price)}</td>
        <td><span class="status-badge ${margin >= 50 ? 'success' : margin >= 30 ? 'pending' : 'failed'}">${margin}%</span></td>
        <td>${p.weight_gram ? p.weight_gram + 'g' : '-'}</td>
        <td>${p.category || '-'}</td>
      </tr>`;
    }).join('')}
  </tbody></table>`;
}

function filterProducts(query) {
  const q = query.toLowerCase();
  const filtered = productsData.filter(p => p.name.toLowerCase().includes(q) || (p.brand || '').toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q));
  document.getElementById('products-table').innerHTML = buildProductsTable(filtered);
}

function handleProductUpload(event) {
  const file = event.target.files[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    try {
      let rows;
      const data = new Uint8Array(e.target.result);
      const txt = new TextDecoder().decode(data.slice(0, 200));
      if (txt.includes('<html') || txt.includes('<table') || txt.includes('<!DOCTYPE')) {
        rows = parseHTMLTable(new TextDecoder().decode(data));
      } else {
        const wb = XLSX.read(data, { type: 'array' });
        rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 });
      }
      if (rows.length < 2) { showToast('File kosong', 'error'); return; }
      const headers = rows[0].map(h => String(h).toLowerCase().trim());
      const find = kws => headers.findIndex(h => kws.some(k => h.includes(k)));
      const nameIdx = find(['nama produk', 'nama', 'product', 'name']);
      const brandIdx = find(['brand', 'merek']);
      const skuIdx = find(['sku', 'kode']);
      const hppIdx = find(['hpp', 'harga pokok', 'cogs', 'cost']);
      const priceIdx = find(['harga jual', 'selling', 'price', 'harga']);
      const weightIdx = find(['berat', 'weight', 'gram']);
      const catIdx = find(['kategori', 'category', 'jenis']);

      let count = 0;
      rows.slice(1).forEach((row, i) => {
        const name = nameIdx >= 0 ? String(row[nameIdx] || '').trim() : '';
        if (!name) return;
        productsData.push({
          id: productsData.length + 1, name,
          brand: brandIdx >= 0 ? String(row[brandIdx] || '') : '',
          sku: skuIdx >= 0 ? String(row[skuIdx] || '') : '',
          hpp: hppIdx >= 0 ? parseFloat(String(row[hppIdx]).replace(/[^0-9.-]/g, '')) || 0 : 0,
          selling_price: priceIdx >= 0 ? parseFloat(String(row[priceIdx]).replace(/[^0-9.-]/g, '')) || 0 : 0,
          weight_gram: weightIdx >= 0 ? parseInt(String(row[weightIdx]).replace(/[^0-9]/g, '')) || 0 : 0,
          category: catIdx >= 0 ? String(row[catIdx] || '') : '',
          is_active: true,
        });
        count++;
      });
      showToast(`${count} produk berhasil diimport!`, 'success');
      renderProductsView();
    } catch (err) { showToast('Gagal: ' + err.message, 'error'); }
  };
  reader.readAsArrayBuffer(file);
}

function showProductModal() {
  document.getElementById('modal-root').innerHTML = `
    <div class="modal-overlay" onclick="closeModal(event)">
      <div class="modal-content" onclick="event.stopPropagation()">
        <div class="modal-header"><h3>Tambah Produk</h3><button class="modal-close" onclick="closeModal()">✕</button></div>
        <div class="form-group"><label>Nama Produk</label><input type="text" id="prod-name" class="form-input" placeholder="Nama produk" /></div>
        <div class="form-group"><label>Brand</label><input type="text" id="prod-brand" class="form-input" placeholder="Brand" /></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div class="form-group"><label>HPP</label><input type="number" id="prod-hpp" class="form-input" placeholder="0" /></div>
          <div class="form-group"><label>Harga Jual</label><input type="number" id="prod-price" class="form-input" placeholder="0" /></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div class="form-group"><label>SKU</label><input type="text" id="prod-sku" class="form-input" placeholder="SKU" /></div>
          <div class="form-group"><label>Kategori</label><input type="text" id="prod-cat" class="form-input" placeholder="Kategori" /></div>
        </div>
        <button class="btn-primary" onclick="addProduct()" style="margin-top:12px">Simpan Produk</button>
      </div>
    </div>`;
}

function addProduct() {
  const name = document.getElementById('prod-name').value.trim();
  if (!name) { showToast('Nama produk wajib diisi', 'error'); return; }
  productsData.push({
    id: productsData.length + 1, name,
    brand: document.getElementById('prod-brand').value.trim(),
    sku: document.getElementById('prod-sku').value.trim(),
    hpp: parseFloat(document.getElementById('prod-hpp').value) || 0,
    selling_price: parseFloat(document.getElementById('prod-price').value) || 0,
    weight_gram: 0,
    category: document.getElementById('prod-cat').value.trim(),
    is_active: true,
  });
  closeModal();
  showToast('Produk ditambahkan!', 'success');
  renderProductsView();
}

function closeModal(e) {
  if (e && e.target !== e.currentTarget) return;
  document.getElementById('modal-root').innerHTML = '';
}

// ============================================================
// RENDER: Upload View (Order Data)
// ============================================================
function renderUploadView() {
  const c = document.getElementById('view-upload');
  if (!c) return;
  c.innerHTML = `
    <div class="upload-section">
      <div class="table-card-header" style="margin-bottom:20px"><h3>Upload Data Order</h3></div>
      <p style="color:var(--text-secondary);font-size:13px;margin-bottom:8px;line-height:1.6">
        Upload file order dari berbagai sumber. Sistem akan auto-detect format:
      </p>
      <div style="display:flex;gap:8px;margin-bottom:20px;flex-wrap:wrap">
        <span class="filter-chip active" style="cursor:default">Shopee Export</span>
        <span class="filter-chip active" style="cursor:default">orderonline.id</span>
        <span class="filter-chip active" style="cursor:default">Custom CSV</span>
        <span class="filter-chip active" style="cursor:default">TikTok Shop</span>
      </div>
      <div class="upload-zone" id="order-upload-zone">
        <div class="upload-icon">📁</div>
        <h4>Drag & Drop file di sini</h4>
        <p>atau klik untuk memilih file (.csv, .xlsx, .xls)</p>
        <input type="file" accept=".csv,.xlsx,.xls" onchange="handleOrderUpload(event)"/>
      </div>
      <div id="upload-result" style="display:none;margin-top:24px">
        <div class="table-card-header"><h3 id="upload-filename">Hasil Upload</h3><button class="btn-primary" style="width:auto;padding:8px 20px" onclick="processOrders()">📊 Proses & Simpan</button></div>
        <div id="upload-preview" class="table-wrapper" style="margin-top:16px;max-height:300px"></div>
      </div>
    </div>`;

  setTimeout(() => {
    const z = document.getElementById('order-upload-zone');
    if (z) {
      z.addEventListener('dragover', e => { e.preventDefault(); z.classList.add('dragover'); });
      z.addEventListener('dragleave', () => z.classList.remove('dragover'));
      z.addEventListener('drop', e => { e.preventDefault(); z.classList.remove('dragover'); if (e.dataTransfer.files.length) handleOrderUpload({ target: { files: e.dataTransfer.files } }); });
    }
  }, 100);
}

function parseHTMLTable(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const table = doc.querySelector('table'); if (!table) return [];
  const rows = [];
  table.querySelectorAll('tr').forEach(tr => {
    const cells = [];
    tr.querySelectorAll('td,th').forEach(cell => {
      cells.push(cell.textContent.trim().replace(/ /g, ' '));
      for (let i = 1; i < parseInt(cell.getAttribute('colspan') || '1'); i++) cells.push('');
    });
    if (cells.length > 0) rows.push(cells);
  });
  return rows;
}

function handleOrderUpload(event) {
  const file = event.target.files[0]; if (!file) return;
  const reader = new FileReader();
  const name = file.name.toLowerCase();

  if (name.endsWith('.csv')) {
    reader.onload = e => {
      const rows = e.target.result.split('\n').map(r => r.split(',').map(c => c.trim().replace(/^"|"$/g, '')));
      displayUpload(rows, file.name);
    };
    reader.readAsText(file);
  } else {
    reader.onload = e => {
      try {
        const data = new Uint8Array(e.target.result);
        const txt = new TextDecoder().decode(data.slice(0, 200));
        if (txt.includes('<html') || txt.includes('<table') || txt.includes('<!DOCTYPE')) {
          displayUpload(parseHTMLTable(new TextDecoder().decode(data)), file.name);
        } else {
          const wb = XLSX.read(data, { type: 'array' });
          displayUpload(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 }), file.name);
        }
      } catch (err) { showToast('Gagal: ' + err.message, 'error'); }
    };
    reader.readAsArrayBuffer(file);
  }
}

function displayUpload(rows, filename) {
  const dataRows = rows.filter(r => r.some(c => c && String(c).trim()));
  uploadedData = dataRows;
  document.getElementById('upload-filename').textContent = `File: ${filename} (${dataRows.length - 1} baris)`;
  let html = '<table class="data-table"><thead><tr>';
  if (dataRows[0]) dataRows[0].forEach(h => { html += `<th style="font-size:10px">${h}</th>`; });
  html += '</tr></thead><tbody>';
  dataRows.slice(1, 8).forEach(r => {
    html += '<tr>';
    r.forEach(cell => { html += `<td style="font-size:12px">${String(cell).substring(0, 30)}</td>`; });
    html += '</tr>';
  });
  if (dataRows.length > 8) html += `<tr><td colspan="${dataRows[0].length}" style="text-align:center;color:var(--text-muted)">... dan ${dataRows.length - 8} baris lainnya</td></tr>`;
  html += '</tbody></table>';
  document.getElementById('upload-preview').innerHTML = html;
  document.getElementById('upload-result').style.display = 'block';
  showToast(`${dataRows.length - 1} baris data diupload`, 'success');
}

function processOrders() {
  if (!uploadedData || uploadedData.length < 2) { showToast('Tidak ada data', 'error'); return; }
  const headers = uploadedData[0].map(h => String(h).toLowerCase().trim());
  const find = kws => headers.findIndex(h => kws.some(k => h.includes(k)));

  const nameIdx = find(['nama penerima', 'customer', 'nama', 'penerima']);
  const prodIdx = find(['isi paketan', 'produk', 'product', 'nama produk', 'item']);
  const codIdx = find(['nilai cod', 'cod', 'gmv', 'total']);
  const shipIdx = find(['ongkir', 'shipping', 'ongkos kirim']);
  const statusIdx = find(['status']);
  const resiIdx = find(['resi', 'tracking', 'no resi', 'awb']);
  const brandIdx = find(['instruksi pengiriman', 'instruksi', 'brand']);
  const qtyIdx = find(['qty', 'jumlah', 'quantity']);
  const dateIdx = find(['tanggal', 'date', 'tgl']);

  const batchId = 'batch-' + Date.now();
  let count = 0;

  uploadedData.slice(1).forEach((row, i) => {
    const customerName = nameIdx >= 0 ? String(row[nameIdx] || '').trim() : 'Unknown';
    const productName = prodIdx >= 0 ? String(row[prodIdx] || '').trim() : '';
    if (!customerName && !productName) return;

    const gmv = codIdx >= 0 ? parseFloat(String(row[codIdx]).replace(/[^0-9.-]/g, '')) || 0 : 0;
    const ship = shipIdx >= 0 ? parseFloat(String(row[shipIdx]).replace(/[^0-9.-]/g, '')) || 0 : 0;
    const qty = qtyIdx >= 0 ? parseInt(String(row[qtyIdx]).replace(/[^0-9]/g, '')) || 1 : 1;

    // Auto-match product to master
    const matchedProduct = productsData.find(p =>
      productName.toLowerCase().includes(p.name.toLowerCase()) ||
      p.name.toLowerCase().includes(productName.toLowerCase().substring(0, 10))
    );
    const hpp = matchedProduct ? matchedProduct.hpp : Math.round(gmv * APP_CONFIG.hppDefaultPercent / qty);
    const brand = brandIdx >= 0 ? String(row[brandIdx] || '').trim() : (matchedProduct ? matchedProduct.brand : '');

    ordersData.push({
      id: ordersData.length + 1,
      order_id: `ORD-${String(ordersData.length + 1).padStart(5, '0')}`,
      source: 'manual',
      customer_name: customerName,
      product_name: productName || (matchedProduct ? matchedProduct.name : 'Unknown'),
      product_id: matchedProduct ? matchedProduct.id : null,
      brand,
      qty,
      gmv,
      shipping_cost: ship,
      discount: 0,
      admin_fee: 0,
      net_gmv: gmv - ship,
      hpp_per_unit: hpp,
      total_hpp: hpp * qty,
      status: statusIdx >= 0 ? String(row[statusIdx] || 'Dikemas').trim() : 'Dikemas',
      courier: '',
      resi: resiIdx >= 0 ? String(row[resiIdx] || '') : '',
      kecamatan: '',
      order_date: dateIdx >= 0 ? String(row[dateIdx] || new Date().toISOString().split('T')[0]) : new Date().toISOString().split('T')[0],
      upload_batch: batchId,
    });
    count++;
  });

  showToast(`${count} order berhasil diproses & disimpan!`, 'success');
  uploadedData = null;
  document.getElementById('upload-result').style.display = 'none';
}

// ============================================================
// RENDER: Settings View (Ad Platform Connections)
// ============================================================
function renderSettingsView() {
  const c = document.getElementById('view-settings');
  if (!c) return;

  c.innerHTML = `
    <div style="margin-bottom:24px">
      <h3 style="margin-bottom:8px">Koneksi Platform Iklan</h3>
      <p style="color:var(--text-secondary);font-size:13px">Hubungkan akun Business Manager untuk tracking ad spend secara realtime.</p>
    </div>

    <div class="platform-cards">
      ${APP_CONFIG.adPlatforms.map(p => `
        <div class="ad-platform-card">
          <div class="platform-header">
            <div class="platform-icon ${p.id}" style="background:${p.color}">${p.icon}</div>
            <div>
              <div class="platform-name">${p.name}</div>
              <div class="platform-status disconnected">● Belum terhubung</div>
            </div>
          </div>
          <p style="font-size:12px;color:var(--text-muted);margin-bottom:16px;line-height:1.5">
            Hubungkan akun ${p.name} untuk mendapatkan data spend, impressions, clicks, dan leads secara otomatis.
          </p>
          <button class="connect-btn connect" onclick="connectAdPlatform('${p.id}')">
            Hubungkan ${p.name}
          </button>
        </div>
      `).join('')}
    </div>

    <div class="upload-section" style="margin-top:24px">
      <h3 style="margin-bottom:12px">Input Ad Spend Manual</h3>
      <p style="color:var(--text-secondary);font-size:13px;margin-bottom:16px">Belum connect API? Input data spend harian secara manual.</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px">
        <div class="form-group"><label>Platform</label>
          <select id="manual-platform" class="form-input"><option value="facebook">Facebook</option><option value="tiktok">TikTok</option><option value="google">Google</option></select>
        </div>
        <div class="form-group"><label>Tanggal</label><input type="date" id="manual-date" class="form-input" value="${new Date().toISOString().split('T')[0]}" /></div>
        <div class="form-group"><label>Spend (Rp)</label><input type="number" id="manual-spend" class="form-input" placeholder="0" /></div>
        <div class="form-group"><label>Clicks</label><input type="number" id="manual-clicks" class="form-input" placeholder="0" /></div>
        <div class="form-group"><label>Leads</label><input type="number" id="manual-leads" class="form-input" placeholder="0" /></div>
        <div class="form-group"><label>Impressions</label><input type="number" id="manual-impressions" class="form-input" placeholder="0" /></div>
      </div>
      <button class="btn-primary" style="width:auto;padding:10px 24px;margin-top:12px" onclick="saveManualAdSpend()">💾 Simpan Ad Spend</button>
    </div>`;
}

function connectAdPlatform(platform) {
  showToast(`Koneksi ${platform} memerlukan setup Supabase + OAuth. Lihat panduan setup.`, 'info');
}

function saveManualAdSpend() {
  const platform = document.getElementById('manual-platform').value;
  const date = document.getElementById('manual-date').value;
  const spend = parseFloat(document.getElementById('manual-spend').value) || 0;
  const clicks = parseInt(document.getElementById('manual-clicks').value) || 0;
  const leads = parseInt(document.getElementById('manual-leads').value) || 0;
  const impressions = parseInt(document.getElementById('manual-impressions').value) || 0;

  if (!spend) { showToast('Masukkan jumlah spend', 'error'); return; }

  // Check if entry exists for this date+platform
  const existing = adSpendData.findIndex(a => a.platform === platform && a.spend_date === date);
  const entry = {
    platform, spend_date: date, spend, impressions, clicks, leads,
    conversions: 0,
    ctr: impressions > 0 ? +(clicks / impressions * 100).toFixed(2) : 0,
    cpc: clicks > 0 ? Math.round(spend / clicks) : 0,
    cpl: leads > 0 ? Math.round(spend / leads) : 0,
    source: 'manual'
  };

  if (existing >= 0) { adSpendData[existing] = entry; } else { adSpendData.push(entry); }
  showToast(`Ad spend ${platform} tanggal ${date} disimpan!`, 'success');

  // Clear inputs
  document.getElementById('manual-spend').value = '';
  document.getElementById('manual-clicks').value = '';
  document.getElementById('manual-leads').value = '';
  document.getElementById('manual-impressions').value = '';
}

// ============================================================
// EXPORTS
// ============================================================
function exportOrdersCSV() {
  const s = calcSummary();
  let csv = 'ID,Customer,Brand,Produk,Qty,GMV,Ongkir,Net GMV,HPP,Kurir,Status,Tanggal\n';
  s.orders.forEach(o => { csv += `${o.order_id},"${o.customer_name}",${o.brand},"${o.product_name}",${o.qty},${o.gmv},${o.shipping_cost},${o.net_gmv},${o.total_hpp},${o.courier},${o.status},${o.order_date}\n`; });
  downloadFile(csv, 'orders_export.csv');
}

function downloadFile(content, filename) {
  const b = new Blob(['﻿' + content], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = filename; a.click();
  showToast('File didownload', 'success');
}

// ============================================================
// MISC
// ============================================================
function toggleMobileMenu() { document.querySelector('.sidebar')?.classList.toggle('open'); }

// --- Init ---
document.addEventListener('DOMContentLoaded', () => {
  loadTheme();
  document.getElementById('login-form').addEventListener('submit', handleLogin);
  document.querySelectorAll('.date-btn[data-period]').forEach(b => b.addEventListener('click', () => updatePeriod(b.dataset.period)));
  checkSession();
});
