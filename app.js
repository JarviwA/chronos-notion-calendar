// Chronos Calendar Client Engine (Live GitHub DB Sync)
(function () {
  'use strict';

  // State Management
  const state = {
    currentDate: new Date(),
    selectedDateStr: formatYMD(new Date()),
    events: [],
    filterCategory: 'ALL',
    isLoading: false,
  };

  // DOM Elements
  const els = {
    currentMonthYear: document.getElementById('currentMonthYear'),
    monthBadge: document.getElementById('monthBadge'),
    prevMonthBtn: document.getElementById('prevMonthBtn'),
    nextMonthBtn: document.getElementById('nextMonthBtn'),
    todayBtn: document.getElementById('todayBtn'),
    calendarGrid: document.getElementById('calendarGrid'),
    filterPills: document.getElementById('filterPills'),
    selectedDayTitle: document.getElementById('selectedDayTitle'),
    selectedDayKicker: document.getElementById('selectedDayKicker'),
    selectedDayList: document.getElementById('selectedDayList'),
    upcomingList: document.getElementById('upcomingList'),
    totalCountPill: document.getElementById('totalCountPill'),
    addModalOverlay: document.getElementById('addModalOverlay'),
    openAddModalBtn: document.getElementById('openAddModalBtn'),
    addQuickBtn: document.getElementById('addQuickBtn'),
    closeModalBtn: document.getElementById('closeModalBtn'),
    cancelModalBtn: document.getElementById('cancelModalBtn'),
    addEventForm: document.getElementById('addEventForm'),
    saveEventBtn: document.getElementById('saveEventBtn'),
    syncStatus: document.getElementById('syncStatus'),
    refreshBtn: document.getElementById('refreshBtn'),
    toast: document.getElementById('toast'),
    // Inputs
    eventTitle: document.getElementById('eventTitle'),
    eventDate: document.getElementById('eventDate'),
    eventTime: document.getElementById('eventTime'),
    eventCategory: document.getElementById('eventCategory'),
    eventOrganizer: document.getElementById('eventOrganizer'),
    eventNotes: document.getElementById('eventNotes'),
  };

  const MONTH_NAMES_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  const DAY_NAMES_ID = [
    'Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'
  ];

  // Helper: Format Date YYYY-MM-DD
  function formatYMD(d) {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // Helper: Format Indonesian readable date
  function formatFullDateID(ymdStr) {
    if (!ymdStr) return '';
    const parts = ymdStr.split('-');
    if (parts.length !== 3) return ymdStr;
    const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    return `${DAY_NAMES_ID[d.getDay()]}, ${d.getDate()} ${MONTH_NAMES_ID[d.getMonth()]} ${d.getFullYear()}`;
  }

  // Toast notification
  function showToast(message, type = 'normal') {
    els.toast.textContent = message;
    els.toast.className = `toast toast-${type}`;
    els.toast.classList.remove('hidden');
    setTimeout(() => {
      els.toast.classList.add('hidden');
    }, 3200);
  }

  // Sync Status Indication
  function setSyncing(isSyncing) {
    if (isSyncing) {
      els.syncStatus.classList.add('syncing');
      els.syncStatus.querySelector('.status-label').textContent = 'Menyinkronkan...';
    } else {
      els.syncStatus.classList.remove('syncing');
      els.syncStatus.querySelector('.status-label').textContent = 'Live Sync';
    }
  }

  // Fetch Database from /api/db (GitHub DB)
  async function loadEvents() {
    setSyncing(true);
    try {
      const res = await fetch('/api/db', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (data && Array.isArray(data.rows)) {
        state.events = data.rows.filter(r => r.title && r.date);
      } else {
        state.events = [];
      }
      renderAll();
    } catch (err) {
      console.error('Failed to fetch calendar db:', err);
      showToast('Gagal menyinkronkan data: ' + err.message, 'error');
    } finally {
      setSyncing(false);
    }
  }

  // Save Event via POST /api/db
  async function saveEvent(eventObj) {
    setSyncing(true);
    els.saveEventBtn.disabled = true;
    els.saveEventBtn.querySelector('.spinner').classList.remove('hidden');
    els.saveEventBtn.querySelector('.btn-label').textContent = 'Menyimpan...';

    try {
      const res = await fetch('/api/db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'append',
          row: eventObj
        })
      });

      const result = await res.json();
      if (!res.ok || result.error) {
        throw new Error(result.error || 'Gagal menyimpan agenda');
      }

      showToast('Agenda berhasil disimpan!', 'success');
      closeModal();
      await loadEvents();
    } catch (err) {
      console.error('Error saving event:', err);
      showToast('Gagal menyimpan: ' + err.message, 'error');
    } finally {
      els.saveEventBtn.disabled = false;
      els.saveEventBtn.querySelector('.spinner').classList.add('hidden');
      els.saveEventBtn.querySelector('.btn-label').textContent = 'Simpan ke Kalender';
      setSyncing(false);
    }
  }

  // Delete Event via POST /api/db (replace rows)
  async function deleteEvent(id) {
    if (!confirm('Yakin ingin menghapus agenda ini?')) return;
    setSyncing(true);
    try {
      const updatedRows = state.events.filter(e => e.id !== id);
      const res = await fetch('/api/db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'replace',
          rows: updatedRows
        })
      });

      if (!res.ok) throw new Error('HTTP ' + res.status);
      showToast('Agenda berhasil dihapus', 'normal');
      await loadEvents();
    } catch (err) {
      console.error('Error deleting event:', err);
      showToast('Gagal menghapus: ' + err.message, 'error');
    } finally {
      setSyncing(false);
    }
  }

  // Render Calendar Grid
  function renderCalendarGrid() {
    const year = state.currentDate.getFullYear();
    const month = state.currentDate.getMonth();

    els.currentMonthYear.textContent = `${MONTH_NAMES_ID[month]} ${year}`;

    // Filter events by selected category
    const activeEvents = state.events.filter(e => {
      if (state.filterCategory === 'ALL') return true;
      return (e.category || '').toLowerCase() === state.filterCategory.toLowerCase();
    });

    // Count this month's events
    const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;
    const thisMonthEvents = activeEvents.filter(e => (e.date || '').startsWith(monthPrefix));
    els.monthBadge.textContent = `${thisMonthEvents.length} Agenda Bulan Ini`;

    els.calendarGrid.innerHTML = '';

    // First day of current month (0: Sunday, 1: Monday, ...)
    const firstDay = new Date(year, month, 1);
    const startingDay = firstDay.getDay();

    // Total days in current month
    const totalDays = new Date(year, month + 1, 0).getDate();

    // Days in previous month
    const prevMonthDays = new Date(year, month, 0).getDate();

    const todayStr = formatYMD(new Date());

    // 1. Previous month trailing days
    for (let i = startingDay - 1; i >= 0; i--) {
      const dayNum = prevMonthDays - i;
      const prevDate = new Date(year, month - 1, dayNum);
      const ymd = formatYMD(prevDate);
      appendDayCell(dayNum, ymd, true, todayStr, activeEvents);
    }

    // 2. Current month days
    for (let day = 1; day <= totalDays; day++) {
      const curDate = new Date(year, month, day);
      const ymd = formatYMD(curDate);
      appendDayCell(day, ymd, false, todayStr, activeEvents);
    }

    // 3. Next month leading days to complete the 7-col grid (up to 35 or 42 cells)
    const filledCells = startingDay + totalDays;
    const remaining = (filledCells % 7 === 0) ? 0 : 7 - (filledCells % 7);
    for (let day = 1; day <= remaining; day++) {
      const nextDate = new Date(year, month + 1, day);
      const ymd = formatYMD(nextDate);
      appendDayCell(day, ymd, true, todayStr, activeEvents);
    }
  }

  function appendDayCell(dayNum, ymd, isOtherMonth, todayStr, allEvents) {
    const dayEvents = allEvents.filter(e => e.date === ymd);

    const cell = document.createElement('div');
    cell.className = 'calendar-day-cell';
    if (isOtherMonth) cell.classList.add('other-month');
    if (ymd === todayStr) cell.classList.add('is-today');
    if (ymd === state.selectedDateStr) cell.classList.add('is-selected');

    // Day Header
    const topRow = document.createElement('div');
    topRow.className = 'day-num-row';

    const numSpan = document.createElement('span');
    numSpan.className = 'day-number';
    numSpan.textContent = dayNum;
    topRow.appendChild(numSpan);

    if (dayEvents.length > 0) {
      const countSpan = document.createElement('span');
      countSpan.className = 'day-event-count';
      countSpan.textContent = `${dayEvents.length}`;
      topRow.appendChild(countSpan);
    }

    cell.appendChild(topRow);

    // Event chips container
    const chipsWrap = document.createElement('div');
    chipsWrap.className = 'cell-events';

    // Show up to 2 chips
    const visibleEvents = dayEvents.slice(0, 2);
    visibleEvents.forEach(ev => {
      const chip = document.createElement('div');
      chip.className = `event-chip cat-${ev.category || 'Meeting'}`;
      chip.title = `${ev.time ? ev.time + ' ' : ''}${ev.title}`;
      chip.textContent = ev.title;
      chipsWrap.appendChild(chip);
    });

    if (dayEvents.length > 2) {
      const more = document.createElement('span');
      more.className = 'cell-more-badge';
      more.textContent = `+${dayEvents.length - 2} lagi`;
      chipsWrap.appendChild(more);
    }

    cell.appendChild(chipsWrap);

    // Click handler to select date
    cell.addEventListener('click', () => {
      state.selectedDateStr = ymd;
      renderCalendarGrid();
      renderSelectedDayList();
    });

    els.calendarGrid.appendChild(cell);
  }

  // Render Selected Day Sidebar List
  function renderSelectedDayList() {
    els.selectedDayTitle.textContent = formatFullDateID(state.selectedDateStr);

    const dayEvents = state.events.filter(e => {
      const matchesDate = e.date === state.selectedDateStr;
      if (!matchesDate) return false;
      if (state.filterCategory === 'ALL') return true;
      return (e.category || '').toLowerCase() === state.filterCategory.toLowerCase();
    });

    els.selectedDayList.innerHTML = '';

    if (dayEvents.length === 0) {
      els.selectedDayList.innerHTML = `
        <div class="empty-state">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke-width="1.5">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="8" x2="12" y2="12"></line>
            <line x1="12" y1="16" x2="12.01" y2="16"></line>
          </svg>
          <p>Tidak ada agenda di tanggal ini.</p>
        </div>
      `;
      return;
    }

    dayEvents.forEach(ev => {
      els.selectedDayList.appendChild(createAgendaCard(ev));
    });
  }

  // Render Upcoming All List
  function renderUpcomingList() {
    const activeEvents = state.events.filter(e => {
      if (state.filterCategory === 'ALL') return true;
      return (e.category || '').toLowerCase() === state.filterCategory.toLowerCase();
    });

    // Sort by date & time ascending
    const sorted = [...activeEvents].sort((a, b) => {
      const keyA = (a.date || '') + ' ' + (a.time || '');
      const keyB = (b.date || '') + ' ' + (b.time || '');
      return keyA.localeCompare(keyB);
    });

    els.totalCountPill.textContent = sorted.length;
    els.upcomingList.innerHTML = '';

    if (sorted.length === 0) {
      els.upcomingList.innerHTML = `
        <div class="empty-state">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke-width="1.5">
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
            <line x1="16" y1="2" x2="16" y2="6"></line>
            <line x1="8" y1="2" x2="8" y2="6"></line>
          </svg>
          <p>Belum ada agenda tersimpan di cloud.</p>
        </div>
      `;
      return;
    }

    sorted.slice(0, 15).forEach(ev => {
      els.upcomingList.appendChild(createAgendaCard(ev, true));
    });
  }

  // Create Agenda Card DOM
  function createAgendaCard(ev, showDateBadge = false) {
    const card = document.createElement('div');
    card.className = 'agenda-card';

    const top = document.createElement('div');
    top.className = 'agenda-card-top';

    const tag = document.createElement('span');
    tag.className = `agenda-tag cat-${ev.category || 'Meeting'}`;
    tag.textContent = ev.category || 'Meeting';
    top.appendChild(tag);

    const actions = document.createElement('div');
    actions.className = 'agenda-actions';

    const delBtn = document.createElement('button');
    delBtn.className = 'btn-del';
    delBtn.title = 'Hapus agenda';
    delBtn.innerHTML = `
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="3 6 5 6 21 6"></polyline>
        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
      </svg>
    `;
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteEvent(ev.id);
    });
    actions.appendChild(delBtn);

    top.appendChild(actions);
    card.appendChild(top);

    const title = document.createElement('h4');
    title.className = 'agenda-card-title';
    title.textContent = ev.title;
    card.appendChild(title);

    const meta = document.createElement('div');
    meta.className = 'agenda-card-meta';

    if (showDateBadge && ev.date) {
      const dateMeta = document.createElement('span');
      dateMeta.className = 'meta-item';
      dateMeta.innerHTML = `
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <rect x="3" y="4" width="18" height="18" rx="2"></rect>
          <line x1="16" y1="2" x2="16" y2="6"></line>
          <line x1="8" y1="2" x2="8" y2="6"></line>
        </svg>
        ${ev.date}
      `;
      meta.appendChild(dateMeta);
    }

    if (ev.time) {
      const timeMeta = document.createElement('span');
      timeMeta.className = 'meta-item';
      timeMeta.innerHTML = `
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="12" r="10"></circle>
          <polyline points="12 6 12 12 16 14"></polyline>
        </svg>
        ${ev.time}
      `;
      meta.appendChild(timeMeta);
    }

    if (ev.organizer) {
      const picMeta = document.createElement('span');
      picMeta.className = 'meta-item';
      picMeta.innerHTML = `
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
          <circle cx="12" cy="7" r="4"></circle>
        </svg>
        ${ev.organizer}
      `;
      meta.appendChild(picMeta);
    }

    card.appendChild(meta);

    if (ev.notes) {
      const notes = document.createElement('p');
      notes.className = 'agenda-card-notes';
      notes.textContent = ev.notes;
      card.appendChild(notes);
    }

    return card;
  }

  function renderAll() {
    renderCalendarGrid();
    renderSelectedDayList();
    renderUpcomingList();
  }

  // Modal Handlers
  function openModal(defaultDate = null) {
    els.eventDate.value = defaultDate || state.selectedDateStr || formatYMD(new Date());
    els.eventTitle.value = '';
    els.eventNotes.value = '';
    els.addModalOverlay.classList.add('active');
    setTimeout(() => els.eventTitle.focus(), 100);
  }

  function closeModal() {
    els.addModalOverlay.classList.remove('active');
  }

  // Event Listeners
  els.prevMonthBtn.addEventListener('click', () => {
    state.currentDate.setMonth(state.currentDate.getMonth() - 1);
    renderCalendarGrid();
  });

  els.nextMonthBtn.addEventListener('click', () => {
    state.currentDate.setMonth(state.currentDate.getMonth() + 1);
    renderCalendarGrid();
  });

  els.todayBtn.addEventListener('click', () => {
    state.currentDate = new Date();
    state.selectedDateStr = formatYMD(new Date());
    renderAll();
  });

  els.openAddModalBtn.addEventListener('click', () => openModal());
  els.addQuickBtn.addEventListener('click', () => openModal(state.selectedDateStr));
  els.closeModalBtn.addEventListener('click', closeModal);
  els.cancelModalBtn.addEventListener('click', closeModal);

  els.addModalOverlay.addEventListener('click', (e) => {
    if (e.target === els.addModalOverlay) closeModal();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && els.addModalOverlay.classList.contains('active')) {
      closeModal();
    }
  });

  // Filter Buttons Click
  els.filterPills.addEventListener('click', (e) => {
    const chip = e.target.closest('.filter-chip');
    if (!chip) return;
    document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
    chip.classList.add('active');
    state.filterCategory = chip.dataset.category || 'ALL';
    renderAll();
  });

  // Form Submit
  els.addEventForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = els.eventTitle.value.trim();
    const date = els.eventDate.value;
    const time = els.eventTime.value;
    const category = els.eventCategory.value;
    const organizer = els.eventOrganizer.value.trim();
    const notes = els.eventNotes.value.trim();

    if (!title || !date) {
      alert('Judul dan tanggal wajib diisi');
      return;
    }

    const newEvent = {
      id: 'ev_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
      title,
      date,
      time,
      category,
      organizer,
      notes,
      created_at: new Date().toISOString()
    };

    await saveEvent(newEvent);
  });

  els.refreshBtn.addEventListener('click', () => {
    loadEvents();
  });

  // Initial Load
  loadEvents();
})();
