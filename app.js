// Chronos - Kalender Tim Bersama dengan Sinkronisasi Database Real-Time
const API_URL = '/api/db';

let currentDate = new Date();
let selectedDate = new Date();
let events = [];
let activeCategory = 'all';

const monthNames = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const dayNames = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

// Inisialisasi
document.addEventListener('DOMContentLoaded', () => {
  setupEventListeners();
  renderCalendar();
  updateSelectedDateUI();
  fetchEvents();
});

function setupEventListeners() {
  document.getElementById('prevMonthBtn').addEventListener('click', () => {
    currentDate.setMonth(currentDate.getMonth() - 1);
    renderCalendar();
  });

  document.getElementById('nextMonthBtn').addEventListener('click', () => {
    currentDate.setMonth(currentDate.getMonth() + 1);
    renderCalendar();
  });

  document.getElementById('todayBtn').addEventListener('click', () => {
    currentDate = new Date();
    selectedDate = new Date();
    renderCalendar();
    updateSelectedDateUI();
  });

  // Modal handlers
  const modal = document.getElementById('eventModal');
  const openModal = (dateStr) => {
    if (dateStr) {
      document.getElementById('eventDate').value = dateStr;
    } else {
      document.getElementById('eventDate').value = formatDateISO(selectedDate);
    }
    modal.classList.add('active');
    document.getElementById('eventTitle').focus();
  };

  const closeModal = () => {
    modal.classList.remove('active');
    document.getElementById('eventForm').reset();
  };

  document.getElementById('openAddModalBtn').addEventListener('click', () => openModal());
  document.getElementById('quickAddBtn').addEventListener('click', () => openModal(formatDateISO(selectedDate)));
  document.getElementById('closeModalBtn').addEventListener('click', closeModal);
  document.getElementById('cancelModalBtn').addEventListener('click', closeModal);

  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  // Filter chips
  document.querySelectorAll('.filter-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      activeCategory = chip.dataset.cat;
      renderCalendar();
      renderDayEvents();
      renderUpcomingEvents();
    });
  });

  // Form submit
  document.getElementById('eventForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const saveBtn = document.getElementById('saveEventBtn');
    saveBtn.disabled = true;
    saveBtn.innerText = 'Menyimpan...';

    const newEvent = {
      id: 'evt_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
      title: document.getElementById('eventTitle').value.trim(),
      date: document.getElementById('eventDate').value,
      time: document.getElementById('eventTime').value || '00:00',
      category: document.getElementById('eventCategory').value,
      organizer: document.getElementById('eventOrganizer').value.trim() || 'Tim',
      notes: document.getElementById('eventNotes').value.trim(),
      created_at: new Date().toISOString()
    };

    try {
      setSyncStatus(true, 'Menyimpan...');
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'append',
          row: newEvent
        })
      });

      const json = await res.json();
      if (json.ok) {
        showToast('Agenda berhasil disimpan!', 'success');
        closeModal();
        await fetchEvents();
      } else {
        throw new Error(json.error || 'Gagal menyimpan');
      }
    } catch (err) {
      console.error(err);
      showToast('Gagal menyimpan agenda: ' + err.message, 'error');
    } finally {
      saveBtn.disabled = false;
      saveBtn.innerText = 'Simpan ke Kalender';
      setSyncStatus(false, 'Tersinkronisasi');
    }
  });
}

function formatDateISO(d) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Ambil data dari Shared Database
async function fetchEvents() {
  try {
    setSyncStatus(true, 'Menyinkronkan...');
    const res = await fetch(API_URL);
    const json = await res.json();

    if (json.ok && Array.isArray(json.rows)) {
      events = json.rows.filter(r => r.title && r.date);
    } else {
      events = [];
    }
    renderCalendar();
    renderDayEvents();
    renderUpcomingEvents();
  } catch (err) {
    console.error('Fetch error:', err);
    showToast('Koneksi ke database gagal', 'error');
  } finally {
    setSyncStatus(false, 'Tersinkronisasi');
  }
}

// Hapus agenda
async function deleteEvent(id) {
  if (!confirm('Hapus agenda ini?')) return;
  try {
    setSyncStatus(true, 'Menghapus...');
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'delete',
        id: id
      })
    });
    const json = await res.json();
    if (json.ok) {
      showToast('Agenda berhasil dihapus', 'success');
      await fetchEvents();
    }
  } catch (err) {
    console.error(err);
    showToast('Gagal menghapus', 'error');
  } finally {
    setSyncStatus(false, 'Tersinkronisasi');
  }
}

// Render Kalender Bulanan
function renderCalendar() {
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  document.getElementById('monthYearTitle').innerText = `${monthNames[month]} ${year}`;

  const firstDayIndex = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevMonthDays = new Date(year, month, 0).getDate();

  const grid = document.getElementById('daysGrid');
  grid.innerHTML = '';

  const todayStr = formatDateISO(new Date());
  const selectedStr = formatDateISO(selectedDate);

  // Hari bulan sebelumnya
  for (let i = firstDayIndex - 1; i >= 0; i--) {
    const dayNum = prevMonthDays - i;
    const cell = createDayCell(new Date(year, month - 1, dayNum), true);
    grid.appendChild(cell);
  }

  // Hari bulan sekarang
  for (let day = 1; day <= daysInMonth; day++) {
    const dateObj = new Date(year, month, day);
    const dateStr = formatDateISO(dateObj);
    const isToday = (dateStr === todayStr);
    const isSelected = (dateStr === selectedStr);
    const cell = createDayCell(dateObj, false, isToday, isSelected);
    grid.appendChild(cell);
  }

  // Lengkapi sisa grid sampai kelipatan 7
  const totalRendered = firstDayIndex + daysInMonth;
  const nextDays = (7 - (totalRendered % 7)) % 7;
  for (let day = 1; day <= nextDays; day++) {
    const cell = createDayCell(new Date(year, month + 1, day), true);
    grid.appendChild(cell);
  }
}

function createDayCell(dateObj, isOtherMonth, isToday = false, isSelected = false) {
  const cell = document.createElement('div');
  cell.className = 'day-cell';
  if (isOtherMonth) cell.classList.add('other-month');
  if (isToday) cell.classList.add('is-today');
  if (isSelected) cell.classList.add('is-selected');

  const dateStr = formatDateISO(dateObj);

  const numSpan = document.createElement('span');
  numSpan.className = 'day-num';
  numSpan.innerText = dateObj.getDate();
  cell.appendChild(numSpan);

  // Ambil agenda di tanggal ini
  const dayEvts = events.filter(e => {
    const matchDate = (e.date === dateStr);
    const matchCat = (activeCategory === 'all' || e.category === activeCategory);
    return matchDate && matchCat;
  });

  if (dayEvts.length > 0) {
    const evtsContainer = document.createElement('div');
    evtsContainer.className = 'day-events';

    dayEvts.slice(0, 3).forEach(evt => {
      const pill = document.createElement('div');
      pill.className = `event-pill pill-${(evt.category || 'meeting').toLowerCase()}`;
      pill.innerText = `${evt.time ? evt.time + ' ' : ''}${evt.title}`;
      evtsContainer.appendChild(pill);
    });

    if (dayEvts.length > 3) {
      const more = document.createElement('div');
      more.className = 'more-pill';
      more.innerText = `+${dayEvts.length - 3} lainnya`;
      evtsContainer.appendChild(more);
    }

    cell.appendChild(evtsContainer);
  }

  cell.addEventListener('click', () => {
    selectedDate = dateObj;
    if (isOtherMonth) {
      currentDate = new Date(dateObj.getFullYear(), dateObj.getMonth(), 1);
    }
    renderCalendar();
    updateSelectedDateUI();
    renderDayEvents();
  });

  return cell;
}

function updateSelectedDateUI() {
  const dayIndex = selectedDate.getDay();
  const dateNum = selectedDate.getDate();
  const monthName = monthNames[selectedDate.getMonth()];
  const year = selectedDate.getFullYear();

  document.getElementById('sidebarWeekday').innerText = dayNames[dayIndex];
  document.getElementById('sidebarFullDate').innerText = `${dateNum} ${monthName} ${year}`;
}

function renderDayEvents() {
  const list = document.getElementById('dayEventsList');
  list.innerHTML = '';

  const selectedStr = formatDateISO(selectedDate);
  const dayEvts = events.filter(e => {
    const matchDate = (e.date === selectedStr);
    const matchCat = (activeCategory === 'all' || e.category === activeCategory);
    return matchDate && matchCat;
  });

  if (dayEvts.length === 0) {
    list.innerHTML = `
      <div class="empty-state">
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
        <p>Belum ada agenda pada tanggal ini</p>
      </div>
    `;
    return;
  }

  // Urutkan berdasarkan waktu
  dayEvts.sort((a, b) => (a.time || '').localeCompare(b.time || ''));

  dayEvts.forEach(evt => {
    const card = document.createElement('div');
    card.className = 'event-card';

    const catClass = `cat-${(evt.category || 'meeting').toLowerCase()}`;

    card.innerHTML = `
      <div class="card-top">
        <span class="card-cat ${catClass}">${evt.category || 'Meeting'}</span>
        <div style="display:flex; align-items:center; gap:8px;">
          <span class="card-time">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
            ${evt.time || 'Sepanjang hari'}
          </span>
          <button class="delete-btn" title="Hapus Agenda" onclick="deleteEvent('${evt.id}')">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
          </button>
        </div>
      </div>
      <div class="card-title">${escapeHTML(evt.title)}</div>
      ${evt.organizer ? `<div class="card-organizer">PIC: ${escapeHTML(evt.organizer)}</div>` : ''}
      ${evt.notes ? `<div class="card-notes">${escapeHTML(evt.notes)}</div>` : ''}
    `;
    list.appendChild(card);
  });
}

function renderUpcomingEvents() {
  const list = document.getElementById('upcomingList');
  const countBadge = document.getElementById('upcomingCount');
  list.innerHTML = '';

  const todayStr = formatDateISO(new Date());

  const upcoming = events
    .filter(e => e.date >= todayStr && (activeCategory === 'all' || e.category === activeCategory))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''))
    .slice(0, 5);

  countBadge.innerText = upcoming.length;

  if (upcoming.length === 0) {
    list.innerHTML = `
      <div class="empty-state" style="padding:1rem;">
        <p>Tidak ada agenda mendatang</p>
      </div>
    `;
    return;
  }

  upcoming.forEach(evt => {
    const card = document.createElement('div');
    card.className = 'event-card';
    const catClass = `cat-${(evt.category || 'meeting').toLowerCase()}`;

    const dateParts = evt.date.split('-');
    const formattedDate = `${dateParts[2]}/${dateParts[1]}/${dateParts[0]}`;

    card.innerHTML = `
      <div class="card-top">
        <span class="card-cat ${catClass}">${evt.category || 'Meeting'}</span>
        <span class="card-time">${formattedDate} • ${evt.time || 'All day'}</span>
      </div>
      <div class="card-title" style="font-size:0.875rem;">${escapeHTML(evt.title)}</div>
    `;
    list.appendChild(card);
  });
}

function setSyncStatus(isSyncing, text) {
  const el = document.getElementById('syncStatus');
  const txt = document.getElementById('syncText');
  if (isSyncing) {
    el.classList.add('syncing');
  } else {
    el.classList.remove('syncing');
  }
  txt.innerText = text;
}

function showToast(msg, type = 'info') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerText = msg;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}

function escapeHTML(str) {
  if (!str) return '';
  return str.replace(/[&<>'"]/g, tag => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;'
  }[tag] || tag));
}
