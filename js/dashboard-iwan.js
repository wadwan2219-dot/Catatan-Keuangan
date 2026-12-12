/**
 * SaldoKu - Dashboard Pribadi Iwan (dashboard-iwan.js)
 * Dual-Pocket Financial Engine: Kas Siap Pakai vs Tabungan Iwan.
 * Sesuai panduan UI/UX Pro Max (Zero AI Slop, clean typography, SVG only).
 * Beroperasi mandiri pada data Iwan ('iwan').
 */

let activeTransactionFilter = 'all';
let activeCyclePeriod = 'current';

document.addEventListener('DOMContentLoaded', () => {
  const user = requireAuth();
  if (!user) return;

  // Strict PIN portal guard: Only user with memberId 'iwan' can view this dashboard
  if (user.memberId !== 'iwan') {
    window.location.href = 'dashboard.html';
    return;
  }

  // Populate User Header
  const userNameElem = document.getElementById('user-display-name');
  const userEmailElem = document.getElementById('user-display-email');
  if (userNameElem) userNameElem.textContent = 'Iwan (Pribadi)';
  if (userEmailElem) userEmailElem.textContent = 'iwan@pribadi.com';

  // Logout Handler
  const logoutBtn = document.getElementById('btn-logout');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', (e) => {
      e.preventDefault();
      logoutUser();
    });
  }

  // Init Modals and Actions
  initIwanModals(user);
  initTransactionFilters();
  initCycleControls('iwan');

  // Load Initial Dashboard Metrics
  loadIwanDashboardMetrics();

  // Subscribe to Realtime Updates
  syncFirestoreData(() => {
    loadIwanDashboardMetrics();
  });
});

/**
 * Memuat dan mengkalkulasi metrik keuangan Iwan
 */
function loadIwanDashboardMetrics() {
  const stats = calculateUserBalance('iwan');
  const transactions = getAllTransactions('iwan');
  const cycleConfig = typeof getUserCycleConfig === 'function' ? getUserCycleConfig('iwan') : null;
  if (typeof updateCyclePeriodUI === 'function' && cycleConfig) {
    updateCyclePeriodUI(cycleConfig);
  }
  const cycleTransactions = (typeof filterTransactionsByCycle === 'function' && cycleConfig)
    ? filterTransactionsByCycle(transactions, cycleConfig, activeCyclePeriod)
    : transactions;

  // 1. Update Card 1: Kas Siap Pakai Iwan
  const valKas = document.getElementById('val-saldo-kas');
  const badgeKas = document.getElementById('badge-status-kas');
  applyBalanceVisual(valKas, stats.saldoKas, 'text-white', 'text-rose-400');
  updateBalanceStatusBadge(badgeKas, stats.saldoKas, 'Siap Pakai', 'px-2 py-0.5 rounded text-[10px] font-bold bg-cyan-500/20 text-cyan-300');

  // Sub-breakdown Card 1 (Kas Bank vs Tunai)
  const subKasRekening = document.getElementById('sub-kas-rekening');
  const subKasTunai = document.getElementById('sub-kas-tunai');
  applyBalanceVisual(subKasRekening, stats.kasRekening, 'text-slate-200', 'text-rose-400');
  applyBalanceVisual(subKasTunai, stats.kasTunai, 'text-slate-200', 'text-rose-400');

  // 2. Update Card 2: Tabungan Iwan
  const valTabungan = document.getElementById('val-saldo-tabungan');
  const badgeTabungan = document.getElementById('badge-status-tabungan');
  applyBalanceVisual(valTabungan, stats.saldoTabungan, 'text-emerald-400', 'text-rose-400');
  updateBalanceStatusBadge(badgeTabungan, stats.saldoTabungan, 'Tersimpan', 'px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300');

  // Sub-breakdown Card 2 (Tabungan Bank vs Tunai)
  const subTabunganRekening = document.getElementById('sub-tabungan-rekening');
  const subTabunganTunai = document.getElementById('sub-tabungan-tunai');
  applyBalanceVisual(subTabunganRekening, stats.tabunganRekening, 'text-slate-200', 'text-rose-400');
  applyBalanceVisual(subTabunganTunai, stats.tabunganTunai, 'text-slate-200', 'text-rose-400');

  // 3. Update Card 3: Total Aset Iwan
  const valAset = document.getElementById('val-total-aset');
  const badgeAset = document.getElementById('badge-status-aset');
  applyBalanceVisual(valAset, stats.totalAset, 'text-white', 'text-rose-400');
  if (badgeAset) {
    badgeAset.classList.toggle('hidden', stats.totalAset >= 0);
  }

  // Sub-breakdown Card 3 (Total Bank vs Total Tunai)
  const subTotalRekening = document.getElementById('sub-total-rekening');
  const subTotalTunai = document.getElementById('sub-total-tunai');
  applyBalanceVisual(subTotalRekening, stats.totalRekening, 'text-slate-200', 'text-rose-400');
  applyBalanceVisual(subTotalTunai, stats.totalTunai, 'text-slate-200', 'text-rose-400');

  // 4. Update Card 4: Total Pengeluaran (Siklus Aktif vs Akumulasi)
  const valBelanja = document.getElementById('val-total-belanja');
  const detailBelanja = document.getElementById('val-pengeluaran-detail');
  const cycleExpenses = cycleTransactions.filter(t => t.type === 'belanja').reduce((acc, cur) => acc + (Number(cur.amount || cur.jumlah) || 0), 0);
  if (valBelanja) valBelanja.textContent = formatRupiah(cycleExpenses);
  if (detailBelanja) {
    detailBelanja.textContent = (activeCyclePeriod === 'current' ? 'Siklus Aktif' : 'Periode Terpilih') + ` • Akumulasi: ${formatRupiah(stats.totalBelanja)}`;
  }

  // 5. Update Pocket Ratio Progress Bar
  const percentKasElem = document.getElementById('percent-kas');
  const percentTabunganElem = document.getElementById('percent-tabungan');
  const barKas = document.getElementById('bar-alokasi-kas');
  const barTabungan = document.getElementById('bar-alokasi-tabungan');

  const totalPositive = Math.max(0, stats.saldoKas) + Math.max(0, stats.saldoTabungan);
  let pKas = 50;
  let pTab = 50;

  if (totalPositive > 0) {
    pKas = Math.round((Math.max(0, stats.saldoKas) / totalPositive) * 100);
    pTab = 100 - pKas;
  }

  if (percentKasElem) percentKasElem.textContent = `${pKas}%`;
  if (percentTabunganElem) percentTabunganElem.textContent = `${pTab}%`;
  if (barKas) barKas.style.width = `${pKas}%`;
  if (barTabungan) barTabungan.style.width = `${pTab}%`;

  // 6. Update Modals Available Balances
  const labelAvailKas = document.getElementById('label-avail-kas');
  const labelAvailTabungan = document.getElementById('label-avail-tabungan');
  if (labelAvailKas) {
    labelAvailKas.textContent = `Sisa: ${formatRupiah(stats.saldoKas)}`;
    labelAvailKas.classList.toggle('text-rose-400', stats.saldoKas < 0);
  }
  if (labelAvailTabungan) {
    labelAvailTabungan.textContent = `Sisa: ${formatRupiah(stats.saldoTabungan)}`;
    labelAvailTabungan.classList.toggle('text-rose-400', stats.saldoTabungan < 0);
  }

  // 7. Update Category Expense Analysis & Interactive Chart
  loadCategoryExpenseAnalysis();

  // 8. Render Transactions
  renderIwanTransactions(cycleTransactions);
}

// --------------------------------------------------------------------------
// Category Expense Analysis & Interactive Chart.js Implementation
// --------------------------------------------------------------------------
let iwanCategoryChart = null;
let selectedExpenseMonth = 'current'; // 'current' | 'YYYY-MM' | 'all'
let activeCategoryFilter = null;

function normalizeCategoryName(rawCategory) {
  if (!rawCategory) return 'Lainnya';
  const lower = rawCategory.toLowerCase().trim();
  if (lower.includes('bensin') || lower.includes('transport') || lower.includes('bbm') || lower.includes('bahan bakar')) {
    return 'Bensin & Transportasi';
  }
  if (lower.includes('makan') || lower.includes('minum') || lower.includes('kuliner') || lower.includes('snack')) {
    return 'Makanan & Minuman';
  }
  if (lower.includes('belanja') || lower.includes('sembako') || lower.includes('pasar') || lower.includes('kebutuhan')) {
    return 'Belanja Kebutuhan';
  }
  if (lower.includes('tagihan') || lower.includes('listrik') || lower.includes('air') || lower.includes('wifi') || lower.includes('pulsa') || lower.includes('utilitas')) {
    return 'Tagihan & Utilitas';
  }
  if (lower.includes('darurat') || lower.includes('medis') || lower.includes('obat') || lower.includes('dokter') || lower.includes('sehat')) {
    return 'Kesehatan & Medis';
  }
  if (lower.includes('hiburan') || lower.includes('nonton') || lower.includes('rekreasi') || lower.includes('game') || lower.includes('liburan')) {
    return 'Hiburan & Rekreasi';
  }
  if (lower.includes('pindah dana')) {
    return 'Pindah Dana';
  }
  return rawCategory;
}

function getCategoryConfig(name) {
  const configs = {
    'Bensin & Transportasi': {
      color: '#06b6d4', // Cyan
      barClass: 'bg-cyan-500',
      badgeClass: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/25',
      iconSvg: `<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>`
    },
    'Makanan & Minuman': {
      color: '#f59e0b', // Amber
      barClass: 'bg-amber-500',
      badgeClass: 'bg-amber-500/10 text-amber-400 border-amber-500/25',
      iconSvg: `<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" /></svg>`
    },
    'Belanja Kebutuhan': {
      color: '#a855f7', // Purple
      barClass: 'bg-purple-500',
      badgeClass: 'bg-purple-500/10 text-purple-400 border-purple-500/25',
      iconSvg: `<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" /></svg>`
    },
    'Tagihan & Utilitas': {
      color: '#f43f5e', // Rose
      barClass: 'bg-rose-500',
      badgeClass: 'bg-rose-500/10 text-rose-400 border-rose-500/25',
      iconSvg: `<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>`
    },
    'Kesehatan & Medis': {
      color: '#10b981', // Emerald
      barClass: 'bg-emerald-500',
      badgeClass: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25',
      iconSvg: `<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" /></svg>`
    },
    'Hiburan & Rekreasi': {
      color: '#ec4899', // Pink
      barClass: 'bg-pink-500',
      badgeClass: 'bg-pink-500/10 text-pink-400 border-pink-500/25',
      iconSvg: `<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" /><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>`
    },
    'Pindah Dana': {
      color: '#38bdf8', // Sky
      barClass: 'bg-sky-400',
      badgeClass: 'bg-sky-500/10 text-sky-400 border-sky-500/25',
      iconSvg: `<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" /></svg>`
    }
  };

  return configs[name] || {
    color: '#64748b', // Slate
    barClass: 'bg-slate-500',
    badgeClass: 'bg-slate-500/10 text-slate-400 border-slate-500/25',
    iconSvg: `<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" /></svg>`
  };
}

function formatIndoMonthYear(ymStr) {
  if (!ymStr || ymStr.length < 7) return ymStr;
  const [year, month] = ymStr.split('-');
  const monthNames = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];
  const mIndex = parseInt(month, 10) - 1;
  const mName = monthNames[mIndex] || month;
  return `${mName} ${year}`;
}

function initCategoryMonthSelector(allExpenses) {
  const selectElem = document.getElementById('select-bulan-kategori');
  if (!selectElem) return;

  const currentYM = (getTodayString() || '').slice(0, 7);
  const monthsSet = new Set();
  monthsSet.add(currentYM);

  allExpenses.forEach(item => {
    if (item.tanggal && item.tanggal.length >= 7) {
      monthsSet.add(item.tanggal.slice(0, 7));
    }
  });

  const sortedMonths = Array.from(monthsSet).sort().reverse();

  let optionsHtml = '';
  sortedMonths.forEach(ym => {
    const isCurrent = ym === currentYM;
    const label = isCurrent ? `Bulan Ini (${formatIndoMonthYear(ym)})` : formatIndoMonthYear(ym);
    const selected = (selectedExpenseMonth === 'current' && isCurrent) || selectedExpenseMonth === ym ? 'selected' : '';
    optionsHtml += `<option value="${isCurrent ? 'current' : ym}" ${selected}>${label}</option>`;
  });
  optionsHtml += `<option value="all" ${selectedExpenseMonth === 'all' ? 'selected' : ''}>Semua Periode</option>`;

  selectElem.innerHTML = optionsHtml;

  selectElem.onchange = (e) => {
    selectedExpenseMonth = e.target.value;
    loadCategoryExpenseAnalysis();
  };
}

function loadCategoryExpenseAnalysis() {
  const allExpenses = getUserBelanja('iwan');
  initCategoryMonthSelector(allExpenses);

  const currentYM = (getTodayString() || '').slice(0, 7);
  
  // Deteksi bulan aktif yang memiliki data pengeluaran
  const availableMonthsWithData = Array.from(new Set(
    allExpenses
      .filter(e => e.tanggal && e.tanggal.length >= 7)
      .map(e => e.tanggal.slice(0, 7))
  )).sort().reverse();

  let activeMonth = selectedExpenseMonth;
  // Jika mode default 'current' namun bulan berjalan belum ada transaksi sedangkan bulan lain ada data, otomatis tampilkan bulan terbaru yang ada datanya
  if (selectedExpenseMonth === 'current') {
    const hasCurrentData = allExpenses.some(e => (e.tanggal || '').startsWith(currentYM));
    if (!hasCurrentData && availableMonthsWithData.length > 0) {
      activeMonth = availableMonthsWithData[0];
    }
  }

  let filtered = allExpenses;
  if (activeMonth === 'current') {
    filtered = allExpenses.filter(e => (e.tanggal || '').startsWith(currentYM));
  } else if (activeMonth !== 'all') {
    filtered = allExpenses.filter(e => (e.tanggal || '').startsWith(activeMonth));
  }

  const selectElem = document.getElementById('select-bulan-kategori');
  if (selectElem && activeMonth !== selectedExpenseMonth) {
    selectElem.value = activeMonth;
  }

  const categoryTotals = {};
  const categoryCounts = {};
  let totalExpense = 0;

  filtered.forEach(item => {
    const cat = normalizeCategoryName(item.kategori);
    const amt = Number(item.jumlah || 0);
    categoryTotals[cat] = (categoryTotals[cat] || 0) + amt;
    categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
    totalExpense += amt;
  });

  const sortedCategories = Object.keys(categoryTotals).map(catName => ({
    name: catName,
    amount: categoryTotals[catName],
    count: categoryCounts[catName],
    percentage: totalExpense > 0 ? Math.round((categoryTotals[catName] / totalExpense) * 100) : 0,
    config: getCategoryConfig(catName)
  })).sort((a, b) => b.amount - a.amount);

  // Update Total Badge in Header
  const badgeTotal = document.getElementById('badge-total-kategori-bulan');
  if (badgeTotal) badgeTotal.textContent = formatRupiah(totalExpense);

  const containerContent = document.getElementById('container-kategori-content');
  const emptyState = document.getElementById('empty-state-kategori');

  if (sortedCategories.length === 0 || totalExpense <= 0) {
    if (containerContent) containerContent.classList.add('hidden');
    if (emptyState) emptyState.classList.remove('hidden');
    renderCategoryChart([], 0);
    return;
  }

  if (containerContent) containerContent.classList.remove('hidden');
  if (emptyState) emptyState.classList.add('hidden');

  // Update Central Donut Labels
  const centerLabel = document.getElementById('donut-center-label');
  const centerTotal = document.getElementById('donut-center-total');
  const centerTop = document.getElementById('donut-center-top');

  if (centerLabel) {
    centerLabel.textContent = activeMonth === 'current' ? 'Bulan Ini' : (activeMonth === 'all' ? 'Total Belanja' : formatIndoMonthYear(activeMonth));
  }
  if (centerTotal) centerTotal.textContent = formatRupiah(totalExpense);
  if (centerTop && sortedCategories[0]) {
    centerTop.textContent = `Top: ${sortedCategories[0].name} (${sortedCategories[0].percentage}%)`;
  }

  // Render Visual Chart & Category Progress Bars
  renderCategoryChart(sortedCategories, totalExpense);
  renderCategoryBars(sortedCategories, totalExpense);
}

function renderCategoryChart(categories, totalAmount) {
  const canvas = document.getElementById('chart-kategori-pengeluaran');
  if (!canvas) return;

  if (typeof Chart === 'undefined') {
    console.warn('Chart.js sedang memuat...');
    setTimeout(() => renderCategoryChart(categories, totalAmount), 250);
    return;
  }

  const ctx = canvas.getContext('2d');

  if (iwanCategoryChart) {
    iwanCategoryChart.destroy();
    iwanCategoryChart = null;
  }

  if (categories.length === 0 || totalAmount <= 0) {
    iwanCategoryChart = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: ['Belum Ada Pengeluaran'],
        datasets: [{
          data: [1],
          backgroundColor: ['#1e293b'],
          borderColor: '#0f172a',
          borderWidth: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '74%',
        plugins: {
          legend: { display: false },
          tooltip: { enabled: false }
        }
      }
    });
    return;
  }

  const labels = categories.map(c => c.name);
  const data = categories.map(c => c.amount);
  const bgColors = categories.map(c => c.config.color);
  const borderColors = categories.map(() => '#080d1a');

  iwanCategoryChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: labels,
      datasets: [{
        data: data,
        backgroundColor: bgColors,
        borderColor: borderColors,
        borderWidth: 3,
        hoverOffset: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '74%',
      animation: {
        animateScale: true,
        animateRotate: true,
        duration: 800
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#0c1427',
          borderColor: 'rgba(16, 185, 129, 0.3)',
          borderWidth: 1,
          titleColor: '#ffffff',
          bodyColor: '#cbd5e1',
          padding: 12,
          boxPadding: 6,
          usePointStyle: true,
          callbacks: {
            label: function(context) {
              const val = context.raw || 0;
              const pct = totalAmount > 0 ? Math.round((val / totalAmount) * 100) : 0;
              return ` ${formatRupiah(val)} (${pct}%)`;
            }
          }
        }
      }
    }
  });
}

function renderCategoryBars(categories, totalAmount) {
  const container = document.getElementById('list-kategori-progress');
  if (!container) return;

  let html = '';
  categories.forEach(cat => {
    const isActive = activeCategoryFilter === cat.name;
    const ringClass = isActive 
      ? 'ring-2 ring-emerald-400 bg-[#0e172e] border-emerald-500/50' 
      : 'hover:border-slate-700 bg-[#090f20]/90 border-slate-800/90';

    html += `
      <div class="category-progress-item p-3.5 rounded-xl border ${ringClass} transition-all cursor-pointer group" data-category="${cat.name}">
        <div class="flex items-center justify-between mb-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="w-8 h-8 rounded-lg ${cat.config.badgeClass} flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
              ${cat.config.iconSvg}
            </div>
            <div class="truncate">
              <span class="text-xs sm:text-sm font-bold text-white block truncate">${cat.name}</span>
              <span class="text-[10px] text-slate-400 font-mono">${cat.count} transaksi di periode ini</span>
            </div>
          </div>
          <div class="text-right flex-shrink-0">
            <span class="text-xs sm:text-sm font-black font-mono text-white">${formatRupiah(cat.amount)}</span>
            <span class="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold text-rose-400 bg-rose-500/10 ml-1.5 font-mono">${cat.percentage}%</span>
          </div>
        </div>
        
        <!-- Progress Bar -->
        <div class="w-full h-2 bg-slate-900 rounded-full overflow-hidden p-0.5 border border-slate-800">
          <div class="h-full ${cat.config.barClass} rounded-full transition-all duration-700" style="width: ${cat.percentage}%;"></div>
        </div>
      </div>
    `;
  });

  container.innerHTML = html;

  // Add click to filter event on category items
  container.querySelectorAll('.category-progress-item').forEach(el => {
    el.addEventListener('click', () => {
      const catName = el.getAttribute('data-category');
      if (activeCategoryFilter === catName) {
        activeCategoryFilter = null;
      } else {
        activeCategoryFilter = catName;
      }
      renderCategoryBars(categories, totalAmount);
      renderIwanTransactions(getAllTransactions('iwan'));
      
      const trxSection = document.getElementById('recent-transactions-list');
      if (trxSection) {
        trxSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });
  });
}

/**
 * Filter handler untuk daftar transaksi
 */
function initTransactionFilters() {
  const btnAll = document.getElementById('filter-all');
  const btnKas = document.getElementById('filter-kas');
  const btnTabungan = document.getElementById('filter-tabungan');
  const btnClearCategory = document.getElementById('btn-clear-category-filter');

  function setFilter(filterType) {
    activeTransactionFilter = filterType;
    [btnAll, btnKas, btnTabungan].forEach(b => {
      if (b) {
        b.className = 'btn-filter px-3 py-1.5 rounded-lg font-semibold text-slate-400 hover:text-white transition-all cursor-pointer';
      }
    });

    if (filterType === 'all' && btnAll) {
      btnAll.className = 'btn-filter px-3 py-1.5 rounded-lg font-bold transition-all bg-emerald-600 text-white cursor-pointer';
      activeCategoryFilter = null;
      loadCategoryExpenseAnalysis();
    } else if (filterType === 'kas' && btnKas) {
      btnKas.className = 'btn-filter px-3 py-1.5 rounded-lg font-bold transition-all bg-cyan-600 text-white cursor-pointer';
    } else if (filterType === 'tabungan' && btnTabungan) {
      btnTabungan.className = 'btn-filter px-3 py-1.5 rounded-lg font-bold transition-all bg-emerald-600 text-white cursor-pointer';
    }

    renderIwanTransactions(getAllTransactions('iwan'));
  }

  if (btnAll) btnAll.addEventListener('click', () => setFilter('all'));
  if (btnKas) btnKas.addEventListener('click', () => setFilter('kas'));
  if (btnTabungan) btnTabungan.addEventListener('click', () => setFilter('tabungan'));

  if (btnClearCategory) {
    btnClearCategory.addEventListener('click', () => {
      activeCategoryFilter = null;
      loadCategoryExpenseAnalysis();
      renderIwanTransactions(getAllTransactions('iwan'));
    });
  }
}

/**
 * Render Riwayat Transaksi Iwan
 */
function renderIwanTransactions(allList) {
  const container = document.getElementById('recent-transactions-list');
  if (!container) return;

  // Filter based on active pocket filter (all / kas / tabungan)
  let filtered = allList;
  if (activeTransactionFilter === 'kas') {
    filtered = allList.filter(t => t.pocket === 'kas');
  } else if (activeTransactionFilter === 'tabungan') {
    filtered = allList.filter(t => t.pocket === 'tabungan');
  }

  // Filter based on active category filter (if selected from category chart)
  const categoryBanner = document.getElementById('badge-active-category-filter');
  const categoryNameEl = document.getElementById('name-active-category');

  if (activeCategoryFilter) {
    filtered = filtered.filter(t => {
      if (t.type !== 'belanja') return false;
      return normalizeCategoryName(t.kategori) === activeCategoryFilter;
    });
    if (categoryBanner) {
      categoryBanner.classList.remove('hidden');
      if (categoryNameEl) categoryNameEl.textContent = activeCategoryFilter;
    }
  } else {
    if (categoryBanner) categoryBanner.classList.add('hidden');
  }

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="text-center py-10 text-slate-400">
        <div class="w-12 h-12 rounded-xl bg-slate-900 border border-slate-800 text-slate-500 mx-auto flex items-center justify-center mb-2.5">
          <svg class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
          </svg>
        </div>
        <p class="text-xs font-semibold text-slate-300">Belum ada riwayat transaksi${activeCategoryFilter ? ' untuk kategori ini' : ''}</p>
        <p class="text-[11px] text-slate-500 mt-0.5">Catatan transaksi akan tampil di sini.</p>
      </div>
    `;
    return;
  }

  let html = '';
  filtered.forEach(t => {
    const isIncome = t.type === 'tabungan';
    const sign = isIncome ? '+' : '-';
    const amountColor = isIncome ? 'text-emerald-400' : 'text-rose-400';
    
    // Pocket Badge
    const isKas = t.pocket === 'kas';
    const pocketBadge = isKas
      ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-cyan-500/10 border border-cyan-500/25 text-cyan-300 font-mono">Kas Siap Pakai</span>`
      : `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 font-mono">Tabungan</span>`;

    // Wadah Badge (Rekening vs Tunai)
    const isTunai = t.wadah === 'tunai';
    const wadahBadge = isTunai
      ? `<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 font-mono">Tunai</span>`
      : `<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-800 border border-slate-700 text-slate-300 font-mono">Bank</span>`;

    const iconBox = isIncome
      ? `<div class="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center flex-shrink-0">
           <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
             <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 11l5-5m0 0l5 5m-5-5v12" />
           </svg>
         </div>`
      : `<div class="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-400 flex items-center justify-center flex-shrink-0">
           <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
             <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 13l-5 5m0 0l-5-5m5 5V6" />
           </svg>
         </div>`;

    html += `
      <div class="flex items-center justify-between p-3.5 rounded-xl bg-[#090f20]/90 border border-slate-800/90 hover:border-slate-700 transition-all group">
        <div class="flex items-center gap-3 min-w-0">
          ${iconBox}
          <div class="truncate">
            <h4 class="text-xs sm:text-sm font-bold text-white truncate">${t.title}</h4>
            <div class="flex items-center gap-2 mt-0.5">
              <span class="text-[11px] text-slate-400 font-mono">${formatDate(t.tanggal)}</span>
              ${pocketBadge}
              ${wadahBadge}
              ${t.kategori ? `<span class="text-[10px] text-slate-500 hidden sm:inline">• ${t.kategori}</span>` : ''}
            </div>
          </div>
        </div>

        <div class="flex items-center gap-2 sm:gap-3 flex-shrink-0">
          <div class="text-right">
            <span class="text-xs sm:text-sm font-black font-mono ${amountColor}">${sign} ${formatRupiah(t.amount)}</span>
          </div>
          <div class="flex items-center gap-1">
            <button type="button" data-edit-id="${t.id}" data-edit-type="${t.type}" title="Edit Transaksi" 
                    class="btn-edit-transaksi p-1.5 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-cyan-500/10 transition-colors cursor-pointer">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
              </svg>
            </button>
            <button type="button" data-del-id="${t.id}" data-del-type="${t.type}" title="Hapus Transaksi" 
                    class="btn-delete-transaksi p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    `;
  });

  container.innerHTML = html;

  // Bind Edit buttons
  container.querySelectorAll('.btn-edit-transaksi').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-edit-id');
      const type = btn.getAttribute('data-edit-type');
      openIwanEditModal(id, type);
    });
  });

  // Bind Delete buttons
  container.querySelectorAll('.btn-delete-transaksi').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-del-id');
      const type = btn.getAttribute('data-del-type');
      if (confirm('Hapus transaksi ini?')) {
        await deleteTransactionItem(id, type);
        showToast('Transaksi berhasil dihapus.', 'info');
        loadIwanDashboardMetrics();
      }
    });
  });
}

/**
 * Inisialisasi 3 Modal Interaktif: Pemasukan, Pengeluaran, Pindah Dana
 */
function initIwanModals(user) {
  function toggleModal(modalId, show) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    if (show) {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    } else {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  }

  // ------------------------------------------------------------------------
  // MODAL 1: CATAT PEMASUKAN
  // ------------------------------------------------------------------------
  const btnOpenPemasukan = document.getElementById('btn-open-modal-pemasukan');
  const btnClosePemasukan = document.getElementById('btn-close-modal-pemasukan');
  const formPemasukan = document.getElementById('form-modal-pemasukan');
  const inputNominalIn = document.getElementById('pemasukan-nominal');
  const inputKeteranganIn = document.getElementById('pemasukan-keterangan');
  const inputTanggalIn = document.getElementById('pemasukan-tanggal');
  const inputKantongIn = document.getElementById('pemasukan-kantong');
  const inputWadahIn = document.getElementById('pemasukan-wadah');
  const btnAlokasiKas = document.getElementById('btn-alokasi-kas');
  const btnAlokasiTabungan = document.getElementById('btn-alokasi-tabungan');
  const btnWadahInRekening = document.getElementById('btn-wadah-in-rekening');
  const btnWadahInTunai = document.getElementById('btn-wadah-in-tunai');
  const hintAlokasi = document.getElementById('pemasukan-kantong-hint');

  function setAlokasiTujuan(kantong) {
    if (inputKantongIn) inputKantongIn.value = kantong;
    if (kantong === 'kas') {
      if (btnAlokasiKas) btnAlokasiKas.className = 'py-2.5 px-3 rounded-xl border border-cyan-500/40 bg-cyan-500/20 text-cyan-300 text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer';
      if (btnAlokasiTabungan) btnAlokasiTabungan.className = 'py-2.5 px-3 rounded-xl border border-slate-700 bg-[#080d1a] text-slate-400 text-xs font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer';
      if (hintAlokasi) hintAlokasi.textContent = 'Uang masuk dapat langsung digunakan untuk kebutuhan harian.';
      if (hintAlokasi) hintAlokasi.className = 'text-[11px] text-cyan-400/80 mt-1';
    } else {
      if (btnAlokasiTabungan) btnAlokasiTabungan.className = 'py-2.5 px-3 rounded-xl border border-emerald-500/40 bg-emerald-500/20 text-emerald-300 text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer';
      if (btnAlokasiKas) btnAlokasiKas.className = 'py-2.5 px-3 rounded-xl border border-slate-700 bg-[#080d1a] text-slate-400 text-xs font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer';
      if (hintAlokasi) hintAlokasi.textContent = 'Uang dialokasikan sebagai simpanan aman masa depan.';
      if (hintAlokasi) hintAlokasi.className = 'text-[11px] text-emerald-400/80 mt-1';
    }
  }

  function setWadahIn(wadah) {
    if (inputWadahIn) inputWadahIn.value = wadah;
    if (btnWadahInRekening && btnWadahInTunai) {
      if (wadah === 'rekening') {
        btnWadahInRekening.className = 'py-2 px-3 rounded-xl border border-indigo-500/40 bg-indigo-500/20 text-indigo-300 text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer';
        btnWadahInTunai.className = 'py-2 px-3 rounded-xl border border-slate-700 bg-[#080d1a] text-slate-400 text-xs font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer';
      } else {
        btnWadahInTunai.className = 'py-2 px-3 rounded-xl border border-emerald-500/40 bg-emerald-500/20 text-emerald-300 text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer';
        btnWadahInRekening.className = 'py-2 px-3 rounded-xl border border-slate-700 bg-[#080d1a] text-slate-400 text-xs font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer';
      }
    }
  }

  if (btnAlokasiKas) btnAlokasiKas.addEventListener('click', () => setAlokasiTujuan('kas'));
  if (btnAlokasiTabungan) btnAlokasiTabungan.addEventListener('click', () => setAlokasiTujuan('tabungan'));
  if (btnWadahInRekening) btnWadahInRekening.addEventListener('click', () => setWadahIn('rekening'));
  if (btnWadahInTunai) btnWadahInTunai.addEventListener('click', () => setWadahIn('tunai'));

  if (inputTanggalIn) inputTanggalIn.value = getTodayString();

  if (btnOpenPemasukan) {
    btnOpenPemasukan.addEventListener('click', () => {
      if (inputTanggalIn) inputTanggalIn.value = getTodayString();
      setAlokasiTujuan('kas');
      setWadahIn('rekening');
      toggleModal('modal-pemasukan', true);
    });
  }

  if (btnClosePemasukan) {
    btnClosePemasukan.addEventListener('click', () => toggleModal('modal-pemasukan', false));
  }

  // Preset Buttons
  document.querySelectorAll('.btn-preset-in').forEach(btn => {
    btn.addEventListener('click', () => {
      const preset = Number(btn.getAttribute('data-preset') || 0);
      const current = parseRupiah(inputNominalIn.value) || 0;
      const total = current + preset;
      inputNominalIn.value = new Intl.NumberFormat('id-ID').format(total);
    });
  });

  if (inputNominalIn) {
    inputNominalIn.addEventListener('input', (e) => {
      const numeric = parseRupiah(e.target.value);
      e.target.value = numeric ? new Intl.NumberFormat('id-ID').format(numeric) : '';
    });
  }

  // Form submit Pemasukan
  if (formPemasukan) {
    formPemasukan.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nominal = parseRupiah(inputNominalIn.value);
      const keterangan = inputKeteranganIn.value.trim() || 'Pemasukan Kas';
      const tanggal = inputTanggalIn.value || getTodayString();
      const kantong = inputKantongIn ? inputKantongIn.value : 'kas';
      const wadah = inputWadahIn ? inputWadahIn.value : 'rekening';

      if (!nominal || nominal <= 0) {
        showToast('Nominal pemasukan harus lebih dari 0.', 'error');
        return;
      }

      await addTabunganTransaction(user.uid, nominal, keterangan, tanggal, kantong, wadah);
      const pocketLabel = kantong === 'kas' ? 'Kas Siap Pakai' : 'Tabungan';
      const wadahLabel = wadah === 'tunai' ? 'Tunai' : 'Rekening Bank';
      showToast(`Pemasukan ${formatRupiah(nominal)} berhasil dicatat ke ${pocketLabel} (${wadahLabel})!`, 'success');

      formPemasukan.reset();
      inputNominalIn.value = '';
      setAlokasiTujuan('kas');
      setWadahIn('rekening');
      toggleModal('modal-pemasukan', false);
      loadIwanDashboardMetrics();
    });
  }

  // ------------------------------------------------------------------------
  // MODAL 2: CATAT PENGELUARAN
  // ------------------------------------------------------------------------
  const btnOpenPengeluaran = document.getElementById('btn-open-modal-pengeluaran');
  const btnClosePengeluaran = document.getElementById('btn-close-modal-pengeluaran');
  const formPengeluaran = document.getElementById('form-modal-pengeluaran');
  const inputNamaOut = document.getElementById('pengeluaran-nama');
  const inputNominalOut = document.getElementById('pengeluaran-nominal');
  const selectKategoriOut = document.getElementById('pengeluaran-kategori');
  const inputTanggalOut = document.getElementById('pengeluaran-tanggal');
  const inputSumberOut = document.getElementById('pengeluaran-sumber');
  const inputWadahOut = document.getElementById('pengeluaran-wadah');
  const btnSumberKas = document.getElementById('btn-sumber-kas');
  const btnSumberTabungan = document.getElementById('btn-sumber-tabungan');
  const btnWadahOutRekening = document.getElementById('btn-wadah-out-rekening');
  const btnWadahOutTunai = document.getElementById('btn-wadah-out-tunai');
  const hintSumber = document.getElementById('pengeluaran-sumber-hint');
  const boxWarning = document.getElementById('box-warning-defisit');

  function setSumberPengeluaran(sumber) {
    if (inputSumberOut) inputSumberOut.value = sumber;
    if (sumber === 'kas') {
      if (btnSumberKas) btnSumberKas.className = 'py-2.5 px-3 rounded-xl border border-cyan-500/40 bg-cyan-500/20 text-cyan-300 text-xs font-bold transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer';
      if (btnSumberTabungan) btnSumberTabungan.className = 'py-2.5 px-3 rounded-xl border border-slate-700 bg-[#080d1a] text-slate-400 text-xs font-semibold transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer';
      if (hintSumber) hintSumber.textContent = 'Standar belanja harian: tabungan tetap aman tidak tersentuh.';
      if (hintSumber) hintSumber.className = 'text-[11px] text-cyan-400/80 mt-1';
    } else {
      if (btnSumberTabungan) btnSumberTabungan.className = 'py-2.5 px-3 rounded-xl border border-rose-500/40 bg-rose-500/20 text-rose-300 text-xs font-bold transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer';
      if (btnSumberKas) btnSumberKas.className = 'py-2.5 px-3 rounded-xl border border-slate-700 bg-[#080d1a] text-slate-400 text-xs font-semibold transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer';
      if (hintSumber) hintSumber.textContent = 'Perhatian: Mengambil dana simpanan tabungan.';
      if (hintSumber) hintSumber.className = 'text-[11px] text-rose-400/80 mt-1';
    }
    checkDefisit();
  }

  function setWadahOut(wadah) {
    if (inputWadahOut) inputWadahOut.value = wadah;
    if (btnWadahOutRekening && btnWadahOutTunai) {
      if (wadah === 'rekening') {
        btnWadahOutRekening.className = 'py-2 px-3 rounded-xl border border-indigo-500/40 bg-indigo-500/20 text-indigo-300 text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer';
        btnWadahOutTunai.className = 'py-2 px-3 rounded-xl border border-slate-700 bg-[#080d1a] text-slate-400 text-xs font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer';
      } else {
        btnWadahOutTunai.className = 'py-2 px-3 rounded-xl border border-emerald-500/40 bg-emerald-500/20 text-emerald-300 text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer';
        btnWadahOutRekening.className = 'py-2 px-3 rounded-xl border border-slate-700 bg-[#080d1a] text-slate-400 text-xs font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer';
      }
    }
  }

  if (btnSumberKas) btnSumberKas.addEventListener('click', () => setSumberPengeluaran('kas'));
  if (btnSumberTabungan) btnSumberTabungan.addEventListener('click', () => setSumberPengeluaran('tabungan'));
  if (btnWadahOutRekening) btnWadahOutRekening.addEventListener('click', () => { setWadahOut('rekening'); checkDefisit(); });
  if (btnWadahOutTunai) btnWadahOutTunai.addEventListener('click', () => { setWadahOut('tunai'); checkDefisit(); });

  if (inputTanggalOut) inputTanggalOut.value = getTodayString();

  if (btnOpenPengeluaran) {
    btnOpenPengeluaran.addEventListener('click', () => {
      if (inputTanggalOut) inputTanggalOut.value = getTodayString();
      setSumberPengeluaran('kas');
      setWadahOut('rekening');
      checkDefisit();
      toggleModal('modal-pengeluaran', true);
    });
  }

  if (btnClosePengeluaran) {
    btnClosePengeluaran.addEventListener('click', () => toggleModal('modal-pengeluaran', false));
  }

  function checkDefisit() {
    const nominal = parseRupiah(inputNominalOut ? inputNominalOut.value : 0) || 0;
    const kantong = inputSumberOut ? inputSumberOut.value : 'kas';
    const wadah = inputWadahOut ? inputWadahOut.value : 'rekening';
    const stats = calculateUserBalance('iwan');
    if (typeof updateExpenseSimulationUI === 'function') {
      updateExpenseSimulationUI({
        stats,
        nominal,
        kantong,
        wadah,
        els: {
        box: document.getElementById('box-preview-pengeluaran'),
        pocketLabelEl: document.getElementById('preview-out-pocket-label'),
        curPocketEl: document.getElementById('preview-out-cur-pocket'),
        afterPocketEl: document.getElementById('preview-out-after-pocket'),
        statusBadgeEl: document.getElementById('preview-out-status-badge'),
        wadahLabelEl: document.getElementById('preview-out-wadah-label'),
        curWadahEl: document.getElementById('preview-out-cur-wadah'),
        afterWadahEl: document.getElementById('preview-out-after-wadah'),
        warningEl: boxWarning
      }
      });
    }
  }

  if (inputNominalOut) {
    inputNominalOut.addEventListener('input', (e) => {
      const numeric = parseRupiah(e.target.value);
      e.target.value = numeric ? new Intl.NumberFormat('id-ID').format(numeric) : '';
      checkDefisit();
    });
  }

  // Form submit Pengeluaran
  if (formPengeluaran) {
    formPengeluaran.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nama = inputNamaOut.value.trim();
      const nominal = parseRupiah(inputNominalOut.value);
      const kategori = selectKategoriOut.value || 'Umum';
      const tanggal = inputTanggalOut.value || getTodayString();
      const sumberDana = inputSumberOut ? inputSumberOut.value : 'kas';
      const wadah = inputWadahOut ? inputWadahOut.value : 'rekening';

      if (!nama) {
        showToast('Nama barang atau keperluan harus diisi.', 'error');
        return;
      }
      if (!nominal || nominal <= 0) {
        showToast('Nominal pengeluaran tidak valid.', 'error');
        return;
      }

      await addBelanjaTransaction(user.uid, nama, nominal, kategori, tanggal, sumberDana, wadah);
      const sourceLabel = sumberDana === 'kas' ? 'Kas Siap Pakai' : 'Tabungan';
      const wadahLabel = wadah === 'tunai' ? 'Tunai' : 'Rekening';
      showToast(`Pengeluaran ${formatRupiah(nominal)} dipotong dari ${sourceLabel} (${wadahLabel}).`, 'success');

      formPengeluaran.reset();
      inputNominalOut.value = '';
      if (boxWarning) boxWarning.classList.add('hidden');
      setSumberPengeluaran('kas');
      setWadahOut('rekening');
      toggleModal('modal-pengeluaran', false);
      loadIwanDashboardMetrics();
    });
  }

  // ------------------------------------------------------------------------
  // MODAL 3: PINDAH DANA (TRANSFER ANTAR KANTONG & WADAH)
  // ------------------------------------------------------------------------
  const btnOpenTransfer = document.getElementById('btn-open-modal-transfer');
  const btnCloseTransfer = document.getElementById('btn-close-modal-transfer');
  const formTransfer = document.getElementById('form-modal-transfer');
  const inputNominalTransfer = document.getElementById('transfer-nominal');
  const inputCatatanTransfer = document.getElementById('transfer-catatan');

  if (btnOpenTransfer) {
    btnOpenTransfer.addEventListener('click', () => toggleModal('modal-transfer', true));
  }

  if (btnCloseTransfer) {
    btnCloseTransfer.addEventListener('click', () => toggleModal('modal-transfer', false));
  }

  if (inputNominalTransfer) {
    inputNominalTransfer.addEventListener('input', (e) => {
      const numeric = parseRupiah(e.target.value);
      e.target.value = numeric ? new Intl.NumberFormat('id-ID').format(numeric) : '';
    });
  }

  if (formTransfer) {
    formTransfer.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nominal = parseRupiah(inputNominalTransfer.value);
      const catatan = inputCatatanTransfer.value.trim();
      const radio = document.querySelector('input[name="arah-transfer"]:checked');
      const arah = radio ? radio.value : 'kas_to_tabungan';

      if (!nominal || nominal <= 0) {
        showToast('Nominal transfer harus lebih dari 0.', 'error');
        return;
      }

      const stats = calculateUserBalance('iwan');
      let dariKantong = 'kas';
      let keKantong = 'tabungan';
      let dariWadah = 'rekening';
      let keWadah = 'rekening';
      let toastMsg = '';

      if (arah === 'kas_to_tabungan') {
        dariKantong = 'kas';
        keKantong = 'tabungan';
        dariWadah = 'rekening';
        keWadah = 'rekening';
        if (nominal > stats.saldoKas) {
          showToast(`Saldo Kas Siap Pakai tidak mencukupi untuk transfer!`, 'error');
          return;
        }
        toastMsg = `Pindah dana ${formatRupiah(nominal)} dari Kas ke Tabungan berhasil.`;
      } else if (arah === 'tabungan_to_kas') {
        dariKantong = 'tabungan';
        keKantong = 'kas';
        dariWadah = 'rekening';
        keWadah = 'rekening';
        if (nominal > stats.saldoTabungan) {
          showToast(`Saldo Tabungan tidak mencukupi untuk transfer!`, 'error');
          return;
        }
        toastMsg = `Pencairan dana ${formatRupiah(nominal)} dari Tabungan ke Kas berhasil.`;
      } else if (arah === 'tarik_tunai') {
        dariKantong = 'kas';
        keKantong = 'kas';
        dariWadah = 'rekening';
        keWadah = 'tunai';
        if (nominal > stats.totalRekening) {
          showToast(`Saldo Bank (${formatRupiah(stats.totalRekening)}) tidak mencukupi untuk tarik tunai!`, 'error');
          return;
        }
        toastMsg = `Tarik tunai ATM ${formatRupiah(nominal)} (Bank ➔ Tunai) berhasil dicatat.`;
      } else if (arah === 'setor_tunai') {
        dariKantong = 'kas';
        keKantong = 'kas';
        dariWadah = 'tunai';
        keWadah = 'rekening';
        if (nominal > stats.totalTunai) {
          showToast(`Uang tunai fisik (${formatRupiah(stats.totalTunai)}) tidak mencukupi untuk disetor!`, 'error');
          return;
        }
        toastMsg = `Setor tunai ${formatRupiah(nominal)} (Tunai ➔ Bank) berhasil dicatat.`;
      }

      await transferAntarKantong(user.uid, dariKantong, keKantong, nominal, catatan, getTodayString(), dariWadah, keWadah);
      showToast(toastMsg, 'success');

      formTransfer.reset();
      inputNominalTransfer.value = '';
      toggleModal('modal-transfer', false);
      loadIwanDashboardMetrics();
    });
  }

  // ------------------------------------------------------------------------
  // MODAL 4: EDIT TRANSAKSI (DYNAMIC, FAST & REALTIME)
  // ------------------------------------------------------------------------
  const formEdit = document.getElementById('form-modal-edit');
  const btnCloseEdit = document.getElementById('btn-close-modal-edit');
  const btnCancelEdit = document.getElementById('btn-cancel-modal-edit');
  const inputNominalEdit = document.getElementById('edit-nominal');
  const inputKantongEdit = document.getElementById('edit-kantong');
  const inputWadahEdit = document.getElementById('edit-wadah');
  const btnEditKas = document.getElementById('btn-edit-kantong-kas');
  const btnEditTab = document.getElementById('btn-edit-kantong-tabungan');
  const btnEditWadahRek = document.getElementById('btn-edit-wadah-rekening');
  const btnEditWadahTun = document.getElementById('btn-edit-wadah-tunai');

  function setEditKantong(pocket) {
    if (inputKantongEdit) inputKantongEdit.value = pocket;
    if (btnEditKas && btnEditTab) {
      if (pocket === 'kas') {
        btnEditKas.className = 'py-2.5 px-3 rounded-xl border border-cyan-500/40 bg-cyan-500/20 text-cyan-300 text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer';
        btnEditTab.className = 'py-2.5 px-3 rounded-xl border border-slate-700 bg-[#080d1a] text-slate-400 text-xs font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer';
        btnEditKas.querySelector('span').className = 'w-2 h-2 rounded-full bg-cyan-400';
        btnEditTab.querySelector('span').className = 'w-2 h-2 rounded-full bg-slate-600';
      } else {
        btnEditTab.className = 'py-2.5 px-3 rounded-xl border border-emerald-500/40 bg-emerald-500/20 text-emerald-300 text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer';
        btnEditKas.className = 'py-2.5 px-3 rounded-xl border border-slate-700 bg-[#080d1a] text-slate-400 text-xs font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer';
        btnEditTab.querySelector('span').className = 'w-2 h-2 rounded-full bg-emerald-400';
        btnEditKas.querySelector('span').className = 'w-2 h-2 rounded-full bg-slate-600';
      }
    }
  }

  function setEditWadah(wadah) {
    if (inputWadahEdit) inputWadahEdit.value = wadah;
    if (btnEditWadahRek && btnEditWadahTun) {
      if (wadah === 'rekening') {
        btnEditWadahRek.className = 'py-2 px-3 rounded-xl border border-indigo-500/40 bg-indigo-500/20 text-indigo-300 text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer';
        btnEditWadahTun.className = 'py-2 px-3 rounded-xl border border-slate-700 bg-[#080d1a] text-slate-400 text-xs font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer';
      } else {
        btnEditWadahTun.className = 'py-2 px-3 rounded-xl border border-emerald-500/40 bg-emerald-500/20 text-emerald-300 text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer';
        btnEditWadahRek.className = 'py-2 px-3 rounded-xl border border-slate-700 bg-[#080d1a] text-slate-400 text-xs font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer';
      }
    }
  }

  if (btnEditKas) btnEditKas.addEventListener('click', () => setEditKantong('kas'));
  if (btnEditTab) btnEditTab.addEventListener('click', () => setEditKantong('tabungan'));
  if (btnEditWadahRek) btnEditWadahRek.addEventListener('click', () => setEditWadah('rekening'));
  if (btnEditWadahTun) btnEditWadahTun.addEventListener('click', () => setEditWadah('tunai'));

  if (btnCloseEdit) btnCloseEdit.addEventListener('click', () => toggleModal('modal-edit-transaksi', false));
  if (btnCancelEdit) btnCancelEdit.addEventListener('click', () => toggleModal('modal-edit-transaksi', false));

  if (inputNominalEdit) {
    inputNominalEdit.addEventListener('input', (e) => {
      const numeric = parseRupiah(e.target.value);
      e.target.value = numeric ? new Intl.NumberFormat('id-ID').format(numeric) : '';
    });
  }

  function openIwanEditModal(id, type) {
    const transactions = getAllTransactions('iwan');
    const item = transactions.find(t => t.id === id);
    if (!item) return;

    const inputId = document.getElementById('edit-transaksi-id');
    const inputType = document.getElementById('edit-transaksi-type');
    const inputTitle = document.getElementById('edit-title');
    const inputNominal = document.getElementById('edit-nominal');
    const inputTanggal = document.getElementById('edit-tanggal');
    const boxKategori = document.getElementById('box-edit-kategori');
    const selectKategori = document.getElementById('edit-kategori');
    const titleElem = document.getElementById('edit-modal-title');
    const subTitleElem = document.getElementById('edit-modal-subtitle');
    const iconBox = document.getElementById('edit-header-icon');

    if (inputId) inputId.value = item.id;
    if (inputType) inputType.value = item.type;
    if (inputTitle) inputTitle.value = item.title;
    if (inputNominal) inputNominal.value = new Intl.NumberFormat('id-ID').format(item.amount);
    if (inputTanggal) inputTanggal.value = item.tanggal || getTodayString();

    setEditKantong(item.pocket || 'kas');
    setEditWadah(item.wadah || 'rekening');

    if (item.type === 'belanja') {
      if (boxKategori) boxKategori.classList.remove('hidden');
      if (selectKategori) {
        const normCat = normalizeCategoryName(item.kategori);
        selectKategori.value = normCat;
        if (!selectKategori.value) selectKategori.value = 'Lainnya';
      }
      if (titleElem) titleElem.textContent = 'Edit Pengeluaran';
      if (subTitleElem) subTitleElem.textContent = 'Koreksi rincian pengeluaran dana.';
      if (iconBox) iconBox.className = 'w-8 h-8 rounded-lg bg-rose-500/20 text-rose-400 flex items-center justify-center';
    } else {
      if (boxKategori) boxKategori.classList.add('hidden');
      if (titleElem) titleElem.textContent = 'Edit Pemasukan';
      if (subTitleElem) subTitleElem.textContent = 'Koreksi rincian dana masuk.';
      if (iconBox) iconBox.className = 'w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center';
    }

    toggleModal('modal-edit-transaksi', true);
  }
  window.openIwanEditModal = openIwanEditModal;

  if (formEdit) {
    formEdit.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = document.getElementById('edit-transaksi-id').value;
      const type = document.getElementById('edit-transaksi-type').value;
      const title = document.getElementById('edit-title').value.trim();
      const nominal = parseRupiah(inputNominalEdit.value);
      const pocket = document.getElementById('edit-kantong').value || 'kas';
      const wadah = document.getElementById('edit-wadah').value || 'rekening';
      const tanggal = document.getElementById('edit-tanggal').value || getTodayString();
      const kategori = document.getElementById('edit-kategori') ? document.getElementById('edit-kategori').value : 'Umum';

      if (!title) {
        showToast('Keterangan transaksi harus diisi.', 'error');
        return;
      }
      if (!nominal || nominal <= 0) {
        showToast('Nominal transaksi harus lebih dari 0.', 'error');
        return;
      }

      await updateTransactionItem(id, type, {
        title,
        jumlah: nominal,
        tanggal,
        pocket,
        wadah,
        kategori
      });

      showToast('Transaksi berhasil diperbarui.', 'success');
      toggleModal('modal-edit-transaksi', false);
      loadIwanDashboardMetrics();
    });
  }

  // Close modals on clicking background or Escape key
  ['modal-pemasukan', 'modal-pengeluaran', 'modal-transfer', 'modal-edit-transaksi'].forEach(mId => {
    const el = document.getElementById(mId);
    if (el) {
      el.addEventListener('click', (e) => {
        if (e.target === el) toggleModal(mId, false);
      });
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      ['modal-pemasukan', 'modal-pengeluaran', 'modal-transfer', 'modal-edit-transaksi'].forEach(mId => toggleModal(mId, false));
    }
  });
}


/**
 * Cycle Accounting & Tutup Buku Controls (Iwan)
 */
function initCycleControls(userId) {
  // Check and apply automatic scheduled reset on load
  const autoCp = checkAndApplyAutoReset(userId);
  if (autoCp) {
    showToast('Siklus baru dimulai otomatis (Jadwal cut-off tercapai).', 'info');
  }

  // Period Selector change handler
  const selectPeriod = document.getElementById('select-transaction-period');
  if (selectPeriod) {
    selectPeriod.addEventListener('change', (e) => {
      activeCyclePeriod = e.target.value;
      loadIwanDashboardMetrics();
    });
  }

  // Quick Tutup Buku Modal handlers
  const modal = document.getElementById('modal-tutup-buku');
  const btnOpen = document.getElementById('btn-quick-tutup-buku');
  const btnClose = document.getElementById('btn-close-modal-tutup-buku');
  const btnCancel = document.getElementById('btn-cancel-tutup-buku');
  const btnConfirm = document.getElementById('btn-confirm-tutup-buku');

  const closeModal = () => {
    if (modal) modal.classList.add('hidden');
  };

  const openModal = () => {
    if (!modal) return;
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
    const startText = (config.current_cycle_start || '').slice(0, 10);
    const todayText = getTodayString();

    const periodElem = document.getElementById('modal-summary-period');
    const incomeElem = document.getElementById('modal-summary-income');
    const expenseElem = document.getElementById('modal-summary-expense');
    const balanceElem = document.getElementById('modal-summary-balance');

    if (periodElem) periodElem.textContent = `${startText} s/d ${todayText}`;
    if (incomeElem) incomeElem.textContent = `+ ${formatRupiah(totalMasuk)}`;
    if (expenseElem) expenseElem.textContent = `- ${formatRupiah(totalKeluar)}`;
    if (balanceElem) balanceElem.textContent = formatRupiah(stats.saldoKas);

    // Dynamic balance action setup
    const sisaKas = stats.saldoKas;
    const rolloverAmounts = modal.querySelectorAll('.val-rollover-amount');
    const transferAmounts = modal.querySelectorAll('.val-transfer-amount');
    const zeroNotice = modal.querySelector('#box-balance-zero-notice');

    rolloverAmounts.forEach(el => el.textContent = formatRupiah(Math.max(0, sisaKas)));
    transferAmounts.forEach(el => el.textContent = formatRupiah(Math.max(0, sisaKas)));

    const radioRollover = modal.querySelector('input[value="rollover"]');
    const radioTransfer = modal.querySelector('input[value="transfer_to_savings"]');
    const radioResetZero = modal.querySelector('input[value="reset_kas_zero"]');

    if (balanceElem) applyBalanceVisual(balanceElem, sisaKas, 'text-emerald-300', 'text-rose-400');
    if (sisaKas <= 0) {
      if (zeroNotice) {
        zeroNotice.classList.remove('hidden');
        zeroNotice.textContent = sisaKas < 0
          ? `Saldo kas saat ini sedang minus (${formatRupiah(sisaKas)}). Posisi defisit akan tetap terbawa (rollover) ke siklus baru hingga tertutup pemasukan baru.`
          : 'Saldo kas saat ini Rp 0. Tidak ada sisa kas yang perlu dialihkan, siklus baru akan dimulai langsung dari nol.';
      }
      if (radioTransfer) radioTransfer.disabled = true;
      if (radioResetZero) radioResetZero.disabled = true;
      if (radioRollover) radioRollover.checked = true;
    } else {
      if (zeroNotice) zeroNotice.classList.add('hidden');
      if (radioTransfer) {
        radioTransfer.disabled = false;
        radioTransfer.checked = true;
      }
      if (radioResetZero) radioResetZero.disabled = false;
    }

    modal.classList.remove('hidden');
  };

  if (btnOpen) btnOpen.addEventListener('click', openModal);
  if (btnClose) btnClose.addEventListener('click', closeModal);
  if (btnCancel) btnCancel.addEventListener('click', closeModal);

  if (btnConfirm) {
    btnConfirm.addEventListener('click', async () => {
      btnConfirm.disabled = true;
      btnConfirm.textContent = 'Memproses...';
      try {
        const selectedRadio = modal.querySelector('input[name="cycle_balance_action"]:checked');
        const balanceAction = selectedRadio ? selectedRadio.value : 'rollover';

        const stats = calculateUserBalance(userId);
        const sisaKas = stats.saldoKas;

        await closeCurrentCycle(userId, 'Tutup buku manual dari Dashboard', balanceAction);

        let successMsg = 'Buku periode berhasil ditutup! Siklus baru dimulai.';
        if (balanceAction === 'transfer_to_savings' && sisaKas > 0) {
          successMsg = `Buku ditutup! Sisa kas ${formatRupiah(sisaKas)} dialihkan ke Tabungan.`;
        } else if (balanceAction === 'reset_kas_zero' && sisaKas > 0) {
          successMsg = `Buku ditutup! Saldo kas berhasil di-reset ke Rp 0.`;
        }
        showToast(successMsg, 'success');

        activeCyclePeriod = 'current';
        closeModal();
        loadIwanDashboardMetrics();
      } catch (err) {
        showToast('Gagal melakukan tutup buku: ' + (err.message || ''), 'error');
      } finally {
        btnConfirm.disabled = false;
        btnConfirm.textContent = 'Konfirmasi dan Tutup Buku';
      }
    });
  }

  // Cross-page or settings sync listener
  window.addEventListener('saldoku_cycle_updated', () => {
    loadIwanDashboardMetrics();
  });
}

function updateCyclePeriodUI(cycleConfig) {
  const select = document.getElementById('select-transaction-period');
  const badge = document.getElementById('badge-cycle-info');

  if (select) {
    const currentVal = activeCyclePeriod;
    let optionsHtml = `
      <option value="current"${currentVal === 'current' ? ' selected' : ''}>Periode Berjalan (Aktif)</option>
      <option value="all"${currentVal === 'all' ? ' selected' : ''}>Semua Riwayat</option>
    `;

    (cycleConfig.history_checkpoints || []).forEach(cp => {
      const s = (cp.start_date || '').slice(0, 10);
      const e = (cp.end_date || '').slice(0, 10);
      optionsHtml += `<option value="${cp.cycle_id}"${currentVal === cp.cycle_id ? ' selected' : ''}>Siklus: ${s} s/d ${e}</option>`;
    });

    select.innerHTML = optionsHtml;
  }

  if (badge) {
    if (activeCyclePeriod === 'current') {
      badge.className = 'px-2 py-0.5 rounded text-[10px] font-bold bg-teal-500/15 text-teal-300 border border-teal-500/30 font-mono';
      badge.textContent = 'Siklus Aktif';
    } else if (activeCyclePeriod === 'all') {
      badge.className = 'px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 font-mono';
      badge.textContent = 'Semua Waktu';
    } else {
      badge.className = 'px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 font-mono';
      badge.textContent = 'Arsip Siklus';
    }
  }
}
