// ============================================================
// WELL STORE — Chart.js Wrappers (Light/Dark aware)
// ============================================================

const chartInstances = {};

function getChartColors() {
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  return {
    text: dark ? '#9ca3b8' : '#5a6178',
    grid: dark ? '#2a2d3a' : '#e8eaef',
    bg: dark ? '#1e2029' : '#ffffff',
  };
}

function destroyChart(id) { if (chartInstances[id]) { chartInstances[id].destroy(); delete chartInstances[id]; } }
function destroyAllCharts() { Object.keys(chartInstances).forEach(destroyChart); }

Chart.defaults.font.family = "'Inter', sans-serif";
Chart.defaults.font.size = 12;

// --- Ad Spend Trend (Line) ---
function renderAdSpendTrend(canvasId, adSpend) {
  destroyChart(canvasId);
  const el = document.getElementById(canvasId); if (!el) return;
  const colors = getChartColors();

  const dates = [...new Set(adSpend.map(d => d.spend_date))].sort();
  const fbData = dates.map(d => { const r = adSpend.find(x => x.spend_date === d && x.platform === 'facebook'); return r ? r.spend : 0; });
  const ttData = dates.map(d => { const r = adSpend.find(x => x.spend_date === d && x.platform === 'tiktok'); return r ? r.spend : 0; });
  const gData = dates.map(d => { const r = adSpend.find(x => x.spend_date === d && x.platform === 'google'); return r ? r.spend : 0; });
  const labels = dates.map(d => { const dt = new Date(d); return `${dt.getDate()}/${dt.getMonth()+1}`; });

  chartInstances[canvasId] = new Chart(el, {
    type: 'line',
    data: {
      labels,
      datasets: [
        { label: 'Facebook', data: fbData, borderColor: '#1877f2', backgroundColor: 'rgba(24,119,242,0.08)', fill: true, tension: 0.3, borderWidth: 2, pointRadius: 0, pointHoverRadius: 4 },
        { label: 'TikTok', data: ttData, borderColor: '#00f2ea', backgroundColor: 'rgba(0,242,234,0.08)', fill: true, tension: 0.3, borderWidth: 2, pointRadius: 0, pointHoverRadius: 4 },
        { label: 'Google', data: gData, borderColor: '#ea4335', backgroundColor: 'rgba(234,67,53,0.08)', fill: true, tension: 0.3, borderWidth: 2, pointRadius: 0, pointHoverRadius: 4 },
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { color: colors.grid }, ticks: { color: colors.text, maxTicksLimit: 10 } },
        y: { grid: { color: colors.grid }, ticks: { color: colors.text, callback: v => v >= 1e6 ? (v/1e6).toFixed(1)+'jt' : v >= 1e3 ? (v/1e3).toFixed(0)+'rb' : v } }
      }
    }
  });
}

// --- Spend Distribution (Doughnut) ---
function renderSpendDistribution(canvasId, summary) {
  destroyChart(canvasId);
  const el = document.getElementById(canvasId); if (!el) return;
  const colors = getChartColors();

  chartInstances[canvasId] = new Chart(el, {
    type: 'doughnut',
    data: {
      labels: ['Facebook', 'TikTok', 'Google'],
      datasets: [{ data: [summary.fb_spend, summary.tt_spend, summary.g_spend], backgroundColor: ['#1877f2', '#00f2ea', '#ea4335'], borderWidth: 0, hoverOffset: 8 }]
    },
    options: {
      responsive: true, maintainAspectRatio: false, cutout: '65%',
      plugins: { legend: { position: 'bottom', labels: { color: colors.text, padding: 16, usePointStyle: true } } }
    }
  });
}

// --- Order Status (Doughnut) ---
function renderOrderStatus(canvasId, orders) {
  destroyChart(canvasId);
  const el = document.getElementById(canvasId); if (!el) return;
  const colors = getChartColors();
  const counts = { Dikemas: 0, Dikirim: 0, Delivered: 0, Retur: 0 };
  orders.forEach(o => { if (counts[o.status] !== undefined) counts[o.status]++; });

  chartInstances[canvasId] = new Chart(el, {
    type: 'doughnut',
    data: {
      labels: Object.keys(counts),
      datasets: [{ data: Object.values(counts), backgroundColor: ['#f59e0b', '#4361ee', '#10b981', '#ef4444'], borderWidth: 0, hoverOffset: 8 }]
    },
    options: {
      responsive: true, maintainAspectRatio: false, cutout: '65%',
      plugins: { legend: { position: 'bottom', labels: { color: colors.text, padding: 16, usePointStyle: true } } }
    }
  });
}

// --- Revenue per Brand (Bar) ---
function renderBrandRevenue(canvasId, orders) {
  destroyChart(canvasId);
  const el = document.getElementById(canvasId); if (!el) return;
  const colors = getChartColors();
  const brandRevenue = {};
  orders.forEach(o => { brandRevenue[o.brand] = (brandRevenue[o.brand] || 0) + o.gmv; });
  const sorted = Object.entries(brandRevenue).sort((a, b) => b[1] - a[1]);
  const barColors = ['#4361ee', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4', '#ef4444', '#ec4899'];

  chartInstances[canvasId] = new Chart(el, {
    type: 'bar',
    data: {
      labels: sorted.map(s => s[0]),
      datasets: [{ data: sorted.map(s => s[1]), backgroundColor: barColors.slice(0, sorted.length), borderRadius: 6, borderWidth: 0 }]
    },
    options: {
      responsive: true, maintainAspectRatio: false, indexAxis: 'y',
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { color: colors.grid }, ticks: { color: colors.text, callback: v => v >= 1e6 ? (v/1e6).toFixed(1)+'jt' : (v/1e3).toFixed(0)+'rb' } },
        y: { grid: { display: false }, ticks: { color: colors.text } }
      }
    }
  });
}

// --- Revenue vs COGS (Bar + Line) ---
function renderRevenueCOGS(canvasId, months) {
  destroyChart(canvasId);
  const el = document.getElementById(canvasId); if (!el) return;
  const colors = getChartColors();
  const labels = months.map(m => m.label);
  const rev = months.map(m => m.revenue);
  const cogs = months.map(m => m.cogs);
  const profit = months.map(m => m.revenue - m.cogs);

  chartInstances[canvasId] = new Chart(el, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: 'Revenue', data: rev, backgroundColor: 'rgba(67,97,238,0.7)', borderRadius: 4 },
        { label: 'COGS', data: cogs, backgroundColor: 'rgba(239,68,68,0.5)', borderRadius: 4 },
        { label: 'Profit', data: profit, type: 'line', borderColor: '#10b981', backgroundColor: 'rgba(16,185,129,0.1)', fill: true, tension: 0.3, borderWidth: 2, pointRadius: 3 }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom', labels: { color: colors.text, usePointStyle: true, padding: 12 } } },
      scales: {
        x: { grid: { color: colors.grid }, ticks: { color: colors.text } },
        y: { grid: { color: colors.grid }, ticks: { color: colors.text, callback: v => v >= 1e6 ? (v/1e6).toFixed(0)+'jt' : (v/1e3).toFixed(0)+'rb' } }
      }
    }
  });
}

// --- Leads Funnel (Bar horizontal) ---
function renderLeadsFunnel(canvasId, leads) {
  destroyChart(canvasId);
  const el = document.getElementById(canvasId); if (!el) return;
  const colors = getChartColors();
  const counts = { Baru: 0, 'Follow Up': 0, Closing: 0, Lost: 0 };
  leads.forEach(l => { if (counts[l.status] !== undefined) counts[l.status]++; });

  chartInstances[canvasId] = new Chart(el, {
    type: 'bar',
    data: {
      labels: Object.keys(counts),
      datasets: [{ data: Object.values(counts), backgroundColor: ['#4361ee', '#f59e0b', '#10b981', '#ef4444'], borderRadius: 6, borderWidth: 0 }]
    },
    options: {
      responsive: true, maintainAspectRatio: false, indexAxis: 'y',
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { color: colors.grid }, ticks: { color: colors.text } },
        y: { grid: { display: false }, ticks: { color: colors.text, font: { weight: '600' } } }
      }
    }
  });
}

// --- Leads by Source (Pie) ---
function renderLeadsBySource(canvasId, leads) {
  destroyChart(canvasId);
  const el = document.getElementById(canvasId); if (!el) return;
  const colors = getChartColors();
  const src = {};
  leads.forEach(l => { src[l.source] = (src[l.source] || 0) + 1; });

  chartInstances[canvasId] = new Chart(el, {
    type: 'pie',
    data: {
      labels: Object.keys(src).map(s => s.charAt(0).toUpperCase() + s.slice(1)),
      datasets: [{ data: Object.values(src), backgroundColor: ['#1877f2', '#00f2ea', '#ea4335', '#f59e0b'], borderWidth: 0, hoverOffset: 8 }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom', labels: { color: colors.text, padding: 16, usePointStyle: true } } }
    }
  });
}

// --- Closing Rate Gauge ---
function renderClosingRateGauge(canvasId, rate) {
  destroyChart(canvasId);
  const el = document.getElementById(canvasId); if (!el) return;
  const colors = getChartColors();

  chartInstances[canvasId] = new Chart(el, {
    type: 'doughnut',
    data: {
      labels: ['Closing', 'Lainnya'],
      datasets: [{ data: [rate, 100 - rate], backgroundColor: [rate >= 20 ? '#10b981' : '#f59e0b', colors.grid], borderWidth: 0 }]
    },
    options: {
      responsive: true, maintainAspectRatio: false, cutout: '75%', rotation: -90, circumference: 180,
      plugins: {
        legend: { display: false },
        tooltip: { enabled: false }
      }
    },
    plugins: [{
      afterDraw(chart) {
        const { ctx, chartArea } = chart;
        ctx.save();
        ctx.font = '700 28px Inter';
        ctx.fillStyle = colors.text;
        ctx.textAlign = 'center';
        ctx.fillText(rate.toFixed(1) + '%', (chartArea.left + chartArea.right) / 2, chartArea.bottom - 20);
        ctx.font = '500 12px Inter';
        ctx.fillText('Closing Rate', (chartArea.left + chartArea.right) / 2, chartArea.bottom);
        ctx.restore();
      }
    }]
  });
}

// --- P&L Waterfall ---
function renderPnLWaterfall(canvasId, items) {
  destroyChart(canvasId);
  const el = document.getElementById(canvasId); if (!el) return;
  const colors = getChartColors();

  chartInstances[canvasId] = new Chart(el, {
    type: 'bar',
    data: {
      labels: items.map(i => i.label),
      datasets: [{
        data: items.map(i => i.value),
        backgroundColor: items.map(i => i.value >= 0 ? 'rgba(16,185,129,0.7)' : 'rgba(239,68,68,0.7)'),
        borderRadius: 4, borderWidth: 0
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { display: false }, ticks: { color: colors.text, font: { size: 10 } } },
        y: { grid: { color: colors.grid }, ticks: { color: colors.text, callback: v => v >= 1e6 ? (v/1e6).toFixed(1)+'jt' : v >= 1e3 ? (v/1e3).toFixed(0)+'rb' : v } }
      }
    }
  });
}

// --- Transaction Trend (Area chart like orderonline.id) ---
function renderTransactionTrend(canvasId, orders) {
  destroyChart(canvasId);
  const el = document.getElementById(canvasId); if (!el) return;
  const colors = getChartColors();

  const dailyCounts = {};
  const dailyGMV = {};
  orders.forEach(o => {
    dailyCounts[o.order_date] = (dailyCounts[o.order_date] || 0) + 1;
    dailyGMV[o.order_date] = (dailyGMV[o.order_date] || 0) + o.gmv;
  });
  const dates = Object.keys(dailyCounts).sort();
  const labels = dates.map(d => { const dt = new Date(d); return `${dt.getDate()}/${dt.getMonth()+1}`; });

  chartInstances[canvasId] = new Chart(el, {
    type: 'line',
    data: {
      labels,
      datasets: [
        { label: 'Order', data: dates.map(d => dailyCounts[d]), borderColor: '#4361ee', backgroundColor: 'rgba(67,97,238,0.15)', fill: true, tension: 0.3, borderWidth: 2, pointRadius: 0 },
        { label: 'GMV', data: dates.map(d => dailyGMV[d]), borderColor: '#10b981', backgroundColor: 'rgba(16,185,129,0.08)', fill: true, tension: 0.3, borderWidth: 2, pointRadius: 0, yAxisID: 'y1' },
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom', labels: { color: colors.text, usePointStyle: true, padding: 12 } } },
      scales: {
        x: { grid: { color: colors.grid }, ticks: { color: colors.text, maxTicksLimit: 10 } },
        y: { position: 'left', grid: { color: colors.grid }, ticks: { color: colors.text } },
        y1: { position: 'right', grid: { display: false }, ticks: { color: colors.text, callback: v => v >= 1e6 ? (v/1e6).toFixed(0)+'jt' : (v/1e3).toFixed(0)+'rb' } }
      }
    }
  });
}
