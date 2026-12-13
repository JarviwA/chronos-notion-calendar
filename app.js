/**
 * Chronos Calendar Application Core
 * GitHub Database Integration via /api/db
 */

const STATE = {
  currentDate: new Date(),
  selectedDate: new Date(),
  activeFilter: 'all',
  events: [],
  isLoading: false
};

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const DAY_NAMES = [
  'Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'
];

// DOM Elements
const monthYearTitle = document.getElementById('monthYearTitle');
const calendarGrid = document.getElementById('calendarGrid');
const prevMonthBtn = document.getElementById('prevMonthBtn');
const nextMonthBtn = document.getElementById('nextMonthBtn');
const todayBtn = document.getElementById('todayBtn');
const openNewEventBtn = document.getElementById('openNewEventBtn');
const addForDateBtn = document.getElementById('addForDateBtn');

const selectedDateTitle = document.getElementById('selectedDateTitle');
const selectedDateSubtitle = document.getElementById('selectedDateSubtitle');
const agendaList = document.getElementById('agendaList');
const monthEventCount = document.getElementById('monthEventCount');
const totalEventCount = document.getElementById('totalEventCount');
const filterChips = document.querySelectorAll('.filter-chip');

const eventModal = document.getElementById('eventModal');
const closeModalBtn = document.getElementById('closeModalBtn');
const cancelModalBtn = document.getElementById('cancelModalBtn');
const eventForm = document.getElementById('eventForm');
const eventDateInput = document.getElementById('eventDate');
const eventTimeInput = document.getElementById('eventTime');
const eventTitleInput = document.getElementById('eventTitle');
const eventNotesInput = document.getElementById('eventNotes');
const btnSpinner = document.getElementById('btnSpinner');
const btnSaveText = document.getElementById('btnSaveText');
const toastEl = document.getElementById('toast');

// Initialize
document.addEventListener('DOMContentLoaded', () => {
  setupEventListeners();
  formatDateInput(STATE.selectedDate);
  renderAll();
  fetchEventsFromCloud();

  // Poll cloud database every 20 seconds for realtime sync across devices
  setInterval(fetchEventsFromCloud, 20000);
});

function setupEventListeners() {
  prevMonthBtn.addEventListener('click', () => {
    STATE.currentDate.setMonth(STATE.currentDate.getMonth() - 1);
    renderAll();
  });

  nextMonthBtn.addEventListener('click', () => {
    STATE.currentDate.setMonth(STATE.currentDate.getMonth() + 1);
    renderAll();
  });

  todayBtn.addEventListener('click', () => {
    STATE.currentDate = new Date();
    STATE.selectedDate = new Date();
    formatDateInput(STATE.selectedDate);
    renderAll();
  });

  openNewEventBtn.addEventListener('click', () => openModal(STATE.selectedDate));
  addForDateBtn.addEventListener('click', () => openModal(STATE.selectedDate));
  closeModalBtn.addEventListener('click', closeModal);
  cancelModalBtn.addEventListener('click', closeModal);

  eventModal.addEventListener('click', (e) => {
    if (e.target === eventModal) closeModal();
  });

  eventForm.addEventListener('submit', handleEventSubmit);

  filterChips.forEach(chip => {
    chip.addEventListener('click', () => {
      filterChips.forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      STATE.activeFilter = chip.dataset.category;
      renderAll();
    });
  });
}

function formatDateString(d) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatDateInput(d) {
  eventDateInput.value = formatDateString(d);
}

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('is-visible');
  setTimeout(() => toastEl.classList.remove('is-visible'), 3200);
}

/* API Integration with /api/db */
async function fetchEventsFromCloud() {
  try {
    const res = await fetch('/api/db');
    if (!res.ok) throw new Error('Network error');
    const data = await res.json();
    if (data && Array.isArray(data.rows)) {
      STATE.events = data.rows.map(row => ({
        id: row.id || String(Date.now()),
        title: row.title || 'Agenda Tanpa Nama',
        date: (row.date || '').trim(),
        time: (row.time || '09:00').trim(),
        category: row.category || 'Meeting',
        notes: row.notes || '',
        created_at: row.created_at || new Date().toISOString()
      })).filter(ev => ev.date); // filter empty rows
      renderAll();
    }
  } catch (err) {
    console.warn('Sync notice:', err.message);
  }
}

async function handleEventSubmit(e) {
  e.preventDefault();
  const title = eventTitleInput.value.trim();
  const date = eventDateInput.value;
  const time = eventTimeInput.value || '09:00';
  const category = (document.querySelector('input[name="category"]:checked') || {}).value || 'Meeting';
  const notes = eventNotesInput.value.trim();

  if (!title || !date) {
    showToast('Judul dan tanggal wajib diisi');
    return;
  }

  // Loading state
  btnSpinner.style.display = 'inline-block';
  btnSaveText.textContent = 'Menyimpan...';

  const newRow = {
    id: 'evt_' + Date.now().toString(36) + Math.random().toString(36).substring(2, 6),
    title,
    date,
    time,
    category,
    notes,
    created_at: new Date().toISOString()
  };

  try {
    const res = await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'append',
        row: newRow
      })
    });

    const result = await res.json();
    if (result.ok || res.ok) {
      STATE.events.push(newRow);
      closeModal();
      showToast('Agenda berhasil disimpan ke cloud');
      STATE.selectedDate = new Date(date + 'T00:00:00');
      STATE.currentDate = new Date(date + 'T00:00:00');
      renderAll();
    } else {
      throw new Error(result.error || 'Gagal menyimpan');
    }
  } catch (err) {
    // Fallback optimistik jika offline
    STATE.events.push(newRow);
    closeModal();
    renderAll();
    showToast('Tersimpan secara lokal (sedang sync...)');
  } finally {
    btnSpinner.style.display = 'none';
    btnSaveText.textContent = 'Simpan ke Cloud';
  }
}

async function deleteEvent(id) {
  if (!confirm('Hapus agenda ini dari kalender?')) return;
  STATE.events = STATE.events.filter(e => e.id !== id);
  renderAll();

  try {
    await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'delete',
        id: id
      })
    });
    showToast('Agenda telah dihapus');
  } catch (err) {
    showToast('Gagal menghapus di server');
  }
}

function openModal(defaultDate) {
  if (defaultDate) formatDateInput(defaultDate);
  eventTitleInput.value = '';
  eventNotesInput.value = '';
  eventModal.classList.add('is-open');
  eventModal.setAttribute('aria-hidden', 'false');
  setTimeout(() => eventTitleInput.focus(), 80);
}

function closeModal() {
  eventModal.classList.remove('is-open');
  eventModal.setAttribute('aria-hidden', 'true');
}

/* Calendar & Sidebar Rendering */
function renderAll() {
  renderCalendar();
  renderSidebar();
}

function renderCalendar() {
  const year = STATE.currentDate.getFullYear();
  const month = STATE.currentDate.getMonth();

  monthYearTitle.textContent = `${MONTH_NAMES[month]} ${year}`;

  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);

  // Senin as first day of week (0 = Sun -> shift)
  let startingDay = firstDay.getDay() - 1;
  if (startingDay === -1) startingDay = 6;

  const totalDays = lastDay.getDate();
  const prevMonthLastDay = new Date(year, month, 0).getDate();

  calendarGrid.innerHTML = '';

  const todayStr = formatDateString(new Date());
  const selectedStr = formatDateString(STATE.selectedDate);

  // Filter events
  const visibleEvents = STATE.activeFilter === 'all'
    ? STATE.events
    : STATE.events.filter(e => e.category === STATE.activeFilter);

  // Group events by date (YYYY-MM-DD)
  const eventsByDate = {};
  visibleEvents.forEach(e => {
    if (!eventsByDate[e.date]) eventsByDate[e.date] = [];
    eventsByDate[e.date].push(e);
  });

  // Previous month padding
  for (let i = startingDay - 1; i >= 0; i--) {
    const dayNum = prevMonthLastDay - i;
    const cellDate = new Date(year, month - 1, dayNum);
    calendarGrid.appendChild(createCell(cellDate, true, eventsByDate, todayStr, selectedStr));
  }

  // Current month days
  for (let day = 1; day <= totalDays; day++) {
    const cellDate = new Date(year, month, day);
    calendarGrid.appendChild(createCell(cellDate, false, eventsByDate, todayStr, selectedStr));
  }

  // Next month padding to fill complete grid rows (multiple of 7)
  const totalRendered = startingDay + totalDays;
  const nextPadding = (7 - (totalRendered % 7)) % 7;
  for (let i = 1; i <= nextPadding; i++) {
    const cellDate = new Date(year, month + 1, i);
    calendarGrid.appendChild(createCell(cellDate, true, eventsByDate, todayStr, selectedStr));
  }

  // Update counters
  const currentMonthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;
  const monthEvents = STATE.events.filter(e => (e.date || '').startsWith(currentMonthPrefix));
  monthEventCount.textContent = monthEvents.length;
  totalEventCount.textContent = STATE.events.length;
}

function createCell(dateObj, isOtherMonth, eventsByDate, todayStr, selectedStr) {
  const dateStr = formatDateString(dateObj);
  const cell = document.createElement('div');
  cell.className = 'day-cell';

  if (isOtherMonth) cell.classList.add('other-month');
  if (dateStr === todayStr) cell.classList.add('is-today');
  if (dateStr === selectedStr) cell.classList.add('is-selected');

  const dayEvents = eventsByDate[dateStr] || [];

  let eventsHtml = '';
  const maxDisplay = 2;
  dayEvents.slice(0, maxDisplay).forEach(ev => {
    eventsHtml += `<div class="cell-pill ${escapeHtml(ev.category)}" title="${escapeHtml(ev.title)}">${escapeHtml(ev.time || '')} ${escapeHtml(ev.title)}</div>`;
  });

  if (dayEvents.length > maxDisplay) {
    eventsHtml += `<div class="more-pill">+${dayEvents.length - maxDisplay} lainnya</div>`;
  }

  cell.innerHTML = `
    <div class="day-header">
      <span class="day-number">${dateObj.getDate()}</span>
      ${dayEvents.length > 0 ? `<span class="day-event-count">${dayEvents.length}</span>` : ''}
    </div>
    <div class="cell-events">${eventsHtml}</div>
  `;

  cell.addEventListener('click', () => {
    STATE.selectedDate = dateObj;
    formatDateInput(dateObj);
    renderAll();
  });

  return cell;
}

function renderSidebar() {
  const selDate = STATE.selectedDate;
  const selStr = formatDateString(selDate);
  const todayStr = formatDateString(new Date());

  const isToday = selStr === todayStr;
  const dayName = DAY_NAMES[selDate.getDay()];
  const formattedText = `${dayName}, ${selDate.getDate()} ${MONTH_NAMES[selDate.getMonth()]} ${selDate.getFullYear()}`;

  selectedDateSubtitle.textContent = isToday ? 'Hari Ini' : 'Tanggal Terpilih';
  selectedDateTitle.textContent = formattedText;

  // Filter events for this day
  const dayEvents = STATE.events
    .filter(e => e.date === selStr)
    .filter(e => STATE.activeFilter === 'all' || e.category === STATE.activeFilter)
    .sort((a, b) => (a.time || '').localeCompare(b.time || ''));

  if (dayEvents.length === 0) {
    agendaList.innerHTML = `
      <div class="empty-state">
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10"></circle>
          <line x1="12" y1="8" x2="12" y2="12"></line>
          <line x1="12" y1="16" x2="12.01" y2="16"></line>
        </svg>
        <p>Tidak ada agenda di tanggal ini.<br>Klik tombol <strong>+</strong> untuk menambahkan.</p>
      </div>
    `;
    return;
  }

  agendaList.innerHTML = dayEvents.map(ev => `
    <div class="agenda-card">
      <div class="card-top">
        <span class="card-badge ${escapeHtml(ev.category)}">
          <span class="chip-dot dot-${ev.category.toLowerCase()}"></span>
          ${escapeHtml(ev.category)}
        </span>
        <span class="card-time">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
          ${escapeHtml(ev.time || '09:00')}
        </span>
      </div>
      <div class="card-title">${escapeHtml(ev.title)}</div>
      ${ev.notes ? `<div class="card-notes">${escapeHtml(ev.notes)}</div>` : ''}
      <div class="card-actions">
        <button class="delete-btn" onclick="deleteEvent('${escapeHtml(ev.id)}')">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
          Hapus
        </button>
      </div>
    </div>
  `).join('');
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

window.deleteEvent = deleteEvent;
