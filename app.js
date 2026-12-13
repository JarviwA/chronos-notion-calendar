const MONTHS_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const state = {
  currentDate: new Date(),
  selectedDateStr: toDateStr(new Date()),
  activeCategory: 'ALL',
  events: []
};

const el = {
  calendarGrid: document.getElementById('calendarGrid'),
  currentMonthLabel: document.getElementById('currentMonthLabel'),
  selectedDateLabel: document.getElementById('selectedDateLabel'),
  agendaList: document.getElementById('agendaList'),
  syncStatus: document.getElementById('syncStatus'),
  eventModal: document.getElementById('eventModal'),
  eventForm: document.getElementById('eventForm'),
  formError: document.getElementById('formError'),
  submitBtn: document.getElementById('submitBtn')
};

function toDateStr(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatReadableDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
}

function setSyncState(status, text) {
  el.syncStatus.className = `sync-pill ${status}`;
  el.syncStatus.querySelector('span:last-child').textContent = text;
}

function normalizeNotionRow(row) {
  const props = row.properties || row.fields || row;
  const readText = (val) => {
    if (!val) return '';
    if (typeof val === 'string') return val;
    if (val.title && Array.isArray(val.title)) return val.title.map(t => t.plain_text || '').join('');
    if (val.rich_text && Array.isArray(val.rich_text)) return val.rich_text.map(t => t.plain_text || '').join('');
    if (val.select && val.select.name) return val.select.name;
    if (val.date && val.date.start) return val.date.start;
    return '';
  };

  return {
    id: row.id || Math.random().toString(36).slice(2),
    name: readText(props.Name || props.name),
    date: readText(props.Date || props.date).slice(0, 10),
    time: readText(props.Time || props.time),
    category: readText(props.Category || props.category) || 'Meeting',
    organizer: readText(props.Organizer || props.organizer),
    notes: readText(props.Notes || props.notes)
  };
}

async function fetchEvents() {
  setSyncState('', 'Menyinkronkan...');
  try {
    const res = await fetch('/api/notion');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const rawRows = Array.isArray(data.rows)
      ? data.rows
      : Array.isArray(data.results)
      ? data.results
      : [];

    state.events = rawRows
      .map(normalizeNotionRow)
      .filter(ev => ev.name && ev.date);

    setSyncState('synced', `Tersinkron (${state.events.length} agenda)`);
    renderCalendar();
    renderAgendaList();
  } catch (err) {
    console.error('Sync error:', err);
    setSyncState('error', 'Gagal sinkronisasi');
  }
}

function getFilteredEvents() {
  if (state.activeCategory === 'ALL') return state.events;
  return state.events.filter(ev => ev.category === state.activeCategory);
}

function renderCalendar() {
  const year = state.currentDate.getFullYear();
  const month = state.currentDate.getMonth();
  el.currentMonthLabel.textContent = `${MONTHS_ID[month]} ${year}`;

  const firstDay = new Date(year, month, 1);
  const startOffset = firstDay.getDay();
  const startDate = new Date(year, month, 1 - startOffset);
  const todayStr = toDateStr(new Date());
  const filtered = getFilteredEvents();

  el.calendarGrid.innerHTML = '';

  for (let i = 0; i < 42; i++) {
    const cellDate = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
    const cellStr = toDateStr(cellDate);
    const isOtherMonth = cellDate.getMonth() !== month;

    const cell = document.createElement('div');
    cell.className = 'day-cell';
    if (isOtherMonth) cell.classList.add('other-month');
    if (cellStr === todayStr) cell.classList.add('today');
    if (cellStr === state.selectedDateStr) cell.classList.add('selected');

    const num = document.createElement('div');
    num.className = 'day-number';
    num.textContent = cellDate.getDate();
    cell.appendChild(num);

    const dayEvents = filtered.filter(ev => ev.date === cellStr);
    if (dayEvents.length > 0) {
      const list = document.createElement('div');
      list.className = 'day-events';
      dayEvents.slice(0, 3).forEach(ev => {
        const pill = document.createElement('div');
        pill.className = 'event-pill';
        pill.dataset.cat = ev.category;
        pill.textContent = ev.time ? `${ev.time} ${ev.name}` : ev.name;
        list.appendChild(pill);
      });
      cell.appendChild(list);
    }

    cell.addEventListener('click', () => {
      state.selectedDateStr = cellStr;
      renderCalendar();
      renderAgendaList();
    });

    el.calendarGrid.appendChild(cell);
  }
}

function renderAgendaList() {
  el.selectedDateLabel.textContent = formatReadableDate(state.selectedDateStr);
  const items = getFilteredEvents().filter(ev => ev.date === state.selectedDateStr);

  if (items.length === 0) {
    el.agendaList.innerHTML = '<div class="empty-state">Belum ada agenda pada tanggal ini.</div>';
    return;
  }

  el.agendaList.innerHTML = '';
  items.forEach(ev => {
    const card = document.createElement('div');
    card.className = 'agenda-card';
    card.innerHTML = `
      <div class="agenda-card-top">
        <h4>${escapeHtml(ev.name)}</h4>
        <span class="event-pill" data-cat="${escapeHtml(ev.category)}">${escapeHtml(ev.category)}</span>
      </div>
      <div class="agenda-meta">
        ${ev.time ? `Pukul ${escapeHtml(ev.time)}` : 'Sepanjang hari'}
        ${ev.organizer ? ` &bull; PIC: ${escapeHtml(ev.organizer)}` : ''}
      </div>
      ${ev.notes ? `<p class="agenda-notes">${escapeHtml(ev.notes)}</p>` : ''}
    `;
    el.agendaList.appendChild(card);
  });
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function openModal(defaultDate) {
  el.formError.hidden = true;
  el.eventForm.reset();
  document.getElementById('eventDate').value = defaultDate || state.selectedDateStr;
  document.getElementById('eventTime').value = '09:00';
  el.eventModal.hidden = false;
  document.getElementById('eventName').focus();
}

function closeModal() {
  el.eventModal.hidden = true;
}

el.eventForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  el.formError.hidden = true;

  const name = document.getElementById('eventName').value.trim();
  const date = document.getElementById('eventDate').value.trim();
  const time = document.getElementById('eventTime').value.trim();
  const category = document.getElementById('eventCategory').value;
  const organizer = document.getElementById('eventOrganizer').value.trim();
  const notes = document.getElementById('eventNotes').value.trim();

  if (!name || !date) {
    el.formError.textContent = 'Judul agenda dan tanggal wajib diisi.';
    el.formError.hidden = false;
    return;
  }

  el.submitBtn.disabled = true;
  el.submitBtn.textContent = 'Menyimpan...';

  try {
    const res = await fetch('/api/notion', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields: {
          Name: name,
          Date: date,
          Time: time,
          Category: category,
          Organizer: organizer,
          Notes: notes
        }
      })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) {
      throw new Error(data.error || `Gagal menyimpan (HTTP ${res.status})`);
    }

    state.selectedDateStr = date;
    closeModal();
    await fetchEvents();
  } catch (err) {
    el.formError.textContent = err.message;
    el.formError.hidden = false;
  } finally {
    el.submitBtn.disabled = false;
    el.submitBtn.textContent = 'Simpan ke Notion';
  }
});

document.getElementById('prevMonthBtn').addEventListener('click', () => {
  state.currentDate = new Date(state.currentDate.getFullYear(), state.currentDate.getMonth() - 1, 1);
  renderCalendar();
});

document.getElementById('nextMonthBtn').addEventListener('click', () => {
  state.currentDate = new Date(state.currentDate.getFullYear(), state.currentDate.getMonth() + 1, 1);
  renderCalendar();
});

document.getElementById('todayBtn').addEventListener('click', () => {
  const now = new Date();
  state.currentDate = now;
  state.selectedDateStr = toDateStr(now);
  renderCalendar();
  renderAgendaList();
});

document.getElementById('refreshBtn').addEventListener('click', fetchEvents);
document.getElementById('openModalBtn').addEventListener('click', () => openModal(state.selectedDateStr));
document.getElementById('quickAddBtn').addEventListener('click', () => openModal(state.selectedDateStr));
document.getElementById('closeModalBtn').addEventListener('click', closeModal);
document.getElementById('cancelModalBtn').addEventListener('click', closeModal);

document.querySelectorAll('.chip').forEach(chip => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
    chip.classList.add('active');
    state.activeCategory = chip.dataset.category;
    renderCalendar();
    renderAgendaList();
  });
});

fetchEvents();