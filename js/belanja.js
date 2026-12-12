/**
 * SaldoKu - Input Belanja Logic (js/belanja.js)
 * Manages expense input, pocket & wadah selection, real-time negative/deficit balance preview.
 */

document.addEventListener('DOMContentLoaded', () => {
  const user = requireAuth();
  if (!user) return;

  const userId = user.memberId || user.uid || 'bersama';

  // Logout Handler
  const logoutBtn = document.getElementById('btn-logout');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', (e) => {
      e.preventDefault();
      logoutUser();
    });
  }

  const inputNamaItem = document.getElementById('belanja-nama');
  const inputNominal = document.getElementById('belanja-nominal');
  const selectKategori = document.getElementById('belanja-kategori');
  const inputTanggal = document.getElementById('belanja-tanggal');
  const form = document.getElementById('form-belanja');
  const warningBanner = document.getElementById('warning-saldo-kurang');

  // Set default date to today
  if (inputTanggal && !inputTanggal.value) {
    inputTanggal.value = getTodayString();
  }

  function getSelectedSumber() {
    const radio = document.querySelector('input[name="belanja-sumber"]:checked');
    return radio ? radio.value : 'kas';
  }

  function getSelectedWadah() {
    const radio = document.querySelector('input[name="belanja-wadah"]:checked');
    return radio ? radio.value : 'rekening';
  }

  // Live calculation preview & deficit/minus check matching chosen pocket and wadah
  function updatePreview() {
    const currentStats = calculateUserBalance(userId);
    const rawVal = parseRupiah(inputNominal ? inputNominal.value : 0) || 0;
    const sumber = getSelectedSumber();
    const wadah = getSelectedWadah();

    if (typeof updateExpenseSimulationUI === 'function') {
      updateExpenseSimulationUI({
        stats: currentStats,
        nominal: rawVal,
        kantong: sumber,
        wadah: wadah,
        els: {
          box: document.getElementById('box-preview-belanja'),
          pocketLabelEl: document.getElementById('preview-belanja-pocket-label'),
          curPocketEl: document.getElementById('val-current-saldo'),
          afterPocketEl: document.getElementById('preview-new-saldo'),
          statusBadgeEl: document.getElementById('preview-belanja-status-badge'),
          wadahLabelEl: document.getElementById('preview-belanja-wadah-label'),
          curWadahEl: document.getElementById('preview-belanja-cur-wadah'),
          afterWadahEl: document.getElementById('preview-belanja-after-wadah'),
          warningEl: warningBanner
        }
      });
    }
  }

  function reloadBalance() {
    updatePreview();
  }

  // Sync real-time Cloud DB
  reloadBalance();
  syncFirestoreData(() => reloadBalance());

  // Auto format currency on input
  if (inputNominal) {
    inputNominal.addEventListener('input', (e) => {
      const numeric = parseRupiah(e.target.value);
      if (numeric === 0) {
        e.target.value = '';
      } else {
        e.target.value = new Intl.NumberFormat('id-ID').format(numeric);
      }
      updatePreview();
    });
  }

  // Re-run preview when switching pocket or payment method
  document.querySelectorAll('input[name="belanja-sumber"], input[name="belanja-wadah"]').forEach(radio => {
    radio.addEventListener('change', updatePreview);
  });

  // Category Selector Buttons
  const categoryChips = document.querySelectorAll('.chip-kategori');
  categoryChips.forEach(chip => {
    chip.addEventListener('click', () => {
      categoryChips.forEach(c => c.classList.remove('bg-rose-600', 'text-white', 'border-rose-500'));
      chip.classList.add('bg-rose-600', 'text-white', 'border-rose-500');
      const cat = chip.getAttribute('data-category');
      if (selectKategori) selectKategori.value = cat;
    });
  });

  // Submit Handler (explicitly permits negative / deficit balance)
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const namaItem = inputNamaItem.value.trim();
      const nominal = parseRupiah(inputNominal.value);
      const kategori = selectKategori.value || 'Umum';
      const tanggal = inputTanggal.value || getTodayString();

      if (!namaItem) {
        showToast('Nama barang atau keperluan harus diisi.', 'error');
        return;
      }

      if (!nominal || nominal <= 0) {
        showToast('Nominal pengeluaran tidak valid.', 'error');
        return;
      }

      const sumberDana = getSelectedSumber();
      const wadah = getSelectedWadah();

      const currentStats = calculateUserBalance(userId);
      const avail = sumberDana === 'kas' ? currentStats.saldoKas : currentStats.saldoTabungan;
      const afterSaldo = avail - nominal;
      const pocketLabel = sumberDana === 'kas' ? 'Kas Siap Pakai' : 'Tabungan';
      const wadahLabel = wadah === 'tunai' ? 'Tunai' : 'Bank';

      // Add to store & Cloud DB (allowed even when balance becomes negative)
      await addBelanjaTransaction(userId, namaItem, nominal, kategori, tanggal, sumberDana, wadah);

      if (afterSaldo < 0) {
        showToast(`Pengeluaran ${namaItem} (${formatRupiah(nominal)}) dicatat. Saldo ${pocketLabel} kini ${formatRupiah(afterSaldo)} (Defisit).`, 'warning');
      } else {
        showToast(`Pengeluaran ${namaItem} (${formatRupiah(nominal)}) dipotong dari ${pocketLabel} (${wadahLabel}).`, 'success');
      }

      setTimeout(() => {
        window.location.href = getDashboardUrl();
      }, 600);
    });
  }
});
