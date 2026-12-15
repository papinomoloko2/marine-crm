(function () {
  'use strict';

  const DB = window.FlagshipDB;
  const PRESET_ID = 'yacht';

  const STATUS_META = {
    new: { label: 'Новая', cls: 'st-new' },
    pending: { label: 'Ждёт оплату', cls: 'st-pending' },
    confirmed: { label: 'Подтверждена', cls: 'st-confirmed' },
    active: { label: 'Заезд', cls: 'st-active' },
    completed: { label: 'Завершена', cls: 'st-completed' },
    cancelled: { label: 'Отменена', cls: 'st-cancelled' }
  };

  function addDaysStr(offset) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + offset);
    return d.toISOString().slice(0, 10);
  }

  function pluralRu(n, one, few, many) {
    const abs = Math.abs(n) % 100;
    const last = abs % 10;
    if (abs > 10 && abs < 20) return many;
    if (last === 1) return one;
    if (last >= 2 && last <= 4) return few;
    return many;
  }

  function diffDays(s, e) {
    return Math.round((new Date(e + 'T00:00:00') - new Date(s + 'T00:00:00')) / 86400000);
  }

  function fmtMoney(v) {
    return `${Math.round(v).toLocaleString('ru-RU')} ₽`;
  }

  function fmtShortDate(iso) {
    const [, m, d] = iso.split('-');
    return `${d}.${m}`;
  }

  function toast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(window.__toastTimer);
    window.__toastTimer = setTimeout(() => { el.style.display = 'none'; }, 2200);
  }

  function makeQrSvg(seed) {
    let hash = 0;
    for (let i = 0; i < seed.length; i++) hash = ((hash << 5) - hash) + seed.charCodeAt(i);
    let cells = '';
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const corner = (r < 3 && c < 3) || (r < 3 && c > 5) || (r > 5 && c < 3);
        const bit = ((hash >> ((r * 9 + c) % 24)) & 1) || ((r + c) % 3 === 0);
        if (corner || bit) {
          cells += `<rect x="${c * 8 + 4}" y="${r * 8 + 4}" width="6.5" height="6.5" fill="#0a0a0a"/>`;
        }
      }
    }
    return `<svg viewBox="0 0 80 80" width="68" height="68">${cells}</svg>`;
  }

  const app = {
    activeView: 'store',
    crmTab: 'chess',
    storeCategory: 'all',
    searchStart: addDaysStr(2),
    searchEnd: addDaysStr(4),
    searchGuests: 2,
    cabinetBookingId: null,
    modalUnitId: null,
    modalAddons: new Set()
  };

  function preset() { return window.FLAGSHIP_PRESETS[PRESET_ID]; }
  function dbState() { return DB.loadState(PRESET_ID); }

  function switchView(viewName) {
    app.activeView = viewName;
    document.querySelectorAll('.nav-link').forEach(b => b.classList.toggle('active', b.dataset.view === viewName));
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + viewName));

    const dockHint = document.getElementById('dockHint');
    const dockBtn = document.getElementById('dockToggleCrm');
    if (viewName === 'crm') {
      dockHint.textContent = 'Режим владельца: CRM и управление ценами';
      dockBtn.textContent = '← Вернуться на витрину';
    } else {
      const st = dbState();
      const newCount = st.bookings.filter(b => b.status === 'new').length;
      dockHint.textContent = `Режим клиента · В базе сейчас ${st.bookings.length} ${pluralRu(st.bookings.length, 'бронь', 'брони', 'броней')}${newCount ? ` (${newCount} ${pluralRu(newCount, 'новая', 'новые', 'новых')})` : ''}`;
      dockBtn.textContent = 'Открыть CRM владельца →';
    }
    window.scrollTo(0, 0);
    renderCurrentView();
  }

  document.querySelectorAll('.nav-link').forEach(btn => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  document.getElementById('dockToggleCrm').addEventListener('click', () => {
    switchView(app.activeView === 'crm' ? 'store' : 'crm');
  });

  // ==================== VIEW 1: STOREFRONT ====================
  const searchStartEl = document.getElementById('searchStart');
  const searchEndEl = document.getElementById('searchEnd');
  const searchGuestsEl = document.getElementById('searchGuests');
  searchStartEl.value = app.searchStart;
  searchEndEl.value = app.searchEnd;

  document.getElementById('applyDatesBtn').addEventListener('click', () => {
    const s = searchStartEl.value;
    const e = searchEndEl.value;
    if (!s || !e || s >= e) { toast('Дата выезда должна быть позже даты заезда'); return; }
    app.searchStart = s;
    app.searchEnd = e;
    app.searchGuests = parseInt(searchGuestsEl.value, 10) || 2;
    renderStore();
  });

  function renderStore() {
    const p = preset();
    const st = dbState();
    const days = Math.max(1, diffDays(app.searchStart, app.searchEnd));

    document.getElementById('datesSummary').textContent =
      `${fmtShortDate(app.searchStart)} — ${fmtShortDate(app.searchEnd)} · ${days} ${pluralRu(days, 'день', 'дня', 'дней')}${days >= 3 ? ' · скидка 10%' : ''}`;

    const catBox = document.getElementById('storeCategories');
    catBox.innerHTML = p.categories.map(c => `
      <button type="button" class="filter-tab ${app.storeCategory === c.id ? 'active' : ''}" data-cat="${c.id}">${c.label}</button>
    `).join('');
    catBox.querySelectorAll('.filter-tab').forEach(btn => {
      btn.addEventListener('click', () => { app.storeCategory = btn.dataset.cat; renderStore(); });
    });

    const visibleUnits = st.units.filter(u => u.active && (app.storeCategory === 'all' || u.category === app.storeCategory));
    const grid = document.getElementById('unitsGrid');

    const totalVisible = visibleUnits.length;
    grid.innerHTML = visibleUnits.map((u, idx) => {
      const avail = DB.isUnitAvailable(st, u.id, app.searchStart, app.searchEnd);
      const rawTotal = u.pricePerUnit * days;
      const finalTotal = days >= 3 ? Math.round(rawTotal * 0.9) : rawTotal;
      const imgSrc = u.image || 'm1.jpg';
      const meta = u.metaLine || u.areaInfo || `до ${u.capacity} гостей`;
      const idxLabel = `${String(idx + 1).padStart(2, '0')} / ${String(totalVisible).padStart(2, '0')}`;

      return `
        <article class="unit-card">
          <div class="unit-photo-wrap" data-book-unit="${u.id}">
            <img class="unit-photo" src="${imgSrc}" alt="${u.name}" loading="lazy" />
            <div class="photo-hud">
              <span class="vf-corner vf-tl"></span>
              <span class="vf-corner vf-tr"></span>
              <span class="vf-corner vf-bl"></span>
              <span class="vf-corner vf-br"></span>
              <span class="photo-index">${idxLabel}</span>
              <span class="photo-cta-tag">Открыть →</span>
            </div>
          </div>
          <div class="unit-top-row">
            <h3 class="unit-name">${u.name}</h3>
            <span class="status-inline ${avail ? 'status-ok' : 'status-busy'}">
              <span class="status-dot"></span>${avail ? 'Свободно' : 'Занято'}
            </span>
          </div>
          <div class="unit-meta-line">${meta}</div>
          <div class="unit-bottom-row">
            <div>
              <div class="unit-price-main">${fmtMoney(finalTotal)}</div>
              <div class="unit-price-sub">${fmtMoney(u.pricePerUnit)} / ${p.unitWord}</div>
            </div>
            <button type="button" class="btn ${avail ? 'btn-accent' : 'btn-muted'}" data-book-unit="${u.id}">
              ${avail ? 'Забронировать <span class="arrow">→</span>' : 'Другие даты'}
            </button>
          </div>
        </article>
      `;
    }).join('');

    grid.querySelectorAll('[data-book-unit]').forEach(el => {
      el.addEventListener('click', () => openBookingModal(el.dataset.bookUnit, app.searchStart, app.searchEnd));
    });
  }

  // ==================== BOOKING MODAL ====================
  const bookingModal = document.getElementById('bookingModal');
  const bmStart = document.getElementById('bmStart');
  const bmEnd = document.getElementById('bmEnd');

  function openBookingModal(unitId, startDate, endDate) {
    app.modalUnitId = unitId;
    app.modalAddons = new Set();
    bmStart.value = startDate || app.searchStart;
    bmEnd.value = endDate || app.searchEnd;
    document.getElementById('bmFormStep').style.display = 'block';
    document.getElementById('bmSuccessStep').style.display = 'none';
    renderBookingModalContent();
    bookingModal.classList.add('open');
  }

  function closeBookingModal() { bookingModal.classList.remove('open'); }
  document.getElementById('bmCloseBtn').addEventListener('click', closeBookingModal);
  document.getElementById('bmSuccessCloseBtn').addEventListener('click', closeBookingModal);
  bookingModal.addEventListener('click', e => { if (e.target === bookingModal) closeBookingModal(); });
  bmStart.addEventListener('change', renderBookingModalContent);
  bmEnd.addEventListener('change', renderBookingModalContent);

  function renderBookingModalContent() {
    const p = preset();
    const st = dbState();
    const unit = st.units.find(u => u.id === app.modalUnitId);
    if (!unit) return;

    const unitIdx = st.units.findIndex(u => u.id === unit.id);
    document.getElementById('bmDrawerPhoto').src = unit.image || 'm1.jpg';
    document.getElementById('bmDrawerIdx').textContent = `ОБЪЕКТ ${String(unitIdx + 1).padStart(2, '0')} / ${String(st.units.length).padStart(2, '0')}`;
    document.getElementById('bmUnitTitle').textContent = unit.name;
    document.getElementById('bmUnitMeta').textContent = unit.metaLine || '';
    const blocked = DB.getBlockedDates(st, unit.id);
    const s = bmStart.value, e = bmEnd.value;
    let calHtml = '';
    for (let i = 0; i < 14; i++) {
      const iso = addDaysStr(i);
      const isBusy = blocked.has(iso);
      const inRange = s && e && iso >= s && iso < e;
      calHtml += `<div class="cal-day ${isBusy ? 'busy' : inRange ? 'in-range' : ''}">${fmtShortDate(iso)}</div>`;
    }
    document.getElementById('bmCalendarStrip').innerHTML = calHtml;

    const addonsBox = document.getElementById('bmAddonsList');
    addonsBox.innerHTML = p.addons.map(a => {
      const checked = app.modalAddons.has(a.id);
      return `
        <div class="addon-row ${checked ? 'checked' : ''}" data-addon="${a.id}">
          <div>
            <div style="font-size:13.5px;font-weight:600;">${a.name}</div>
            <div style="font-size:12px;color:var(--text-muted);">${a.desc}</div>
          </div>
          <div class="num" style="font-weight:600;white-space:nowrap;">+${fmtMoney(a.price)}</div>
        </div>
      `;
    }).join('');
    addonsBox.querySelectorAll('.addon-row').forEach(row => {
      row.addEventListener('click', () => {
        const id = row.dataset.addon;
        if (app.modalAddons.has(id)) app.modalAddons.delete(id);
        else app.modalAddons.add(id);
        renderBookingModalContent();
      });
    });

    const days = diffDays(s, e);
    const validRange = days > 0;
    const avail = validRange && DB.isUnitAvailable(st, unit.id, s, e);
    const errBox = document.getElementById('bmConflictErr');
    const submitBtn = document.getElementById('bmSubmitBtn');

    if (!validRange) {
      errBox.style.display = 'block'; errBox.textContent = 'Дата выезда должна быть позже заезда.'; submitBtn.disabled = true;
    } else if (!avail) {
      errBox.style.display = 'block'; errBox.textContent = 'Выбранные даты заняты. Выберите свободные дни.'; submitBtn.disabled = true;
    } else {
      errBox.style.display = 'none'; submitBtn.disabled = false;
    }

    const calcDays = Math.max(1, days);
    const baseTotal = unit.pricePerUnit * calcDays;
    const discountAmount = calcDays >= 3 ? Math.round(baseTotal * 0.1) : 0;
    let addonsTotal = 0;
    p.addons.forEach(a => { if (app.modalAddons.has(a.id)) addonsTotal += a.price; });
    const total = baseTotal - discountAmount + addonsTotal;

    document.getElementById('bmPriceBox').innerHTML = `
      <div style="display:flex;justify-content:space-between;margin-bottom:4px;"><span>${fmtMoney(unit.pricePerUnit)} × ${calcDays} ${p.unitWord}</span><strong class="num">${fmtMoney(baseTotal)}</strong></div>
      ${discountAmount > 0 ? `<div style="display:flex;justify-content:space-between;color:var(--ok);margin-bottom:4px;"><span>Скидка 10% (от 3 дней)</span><strong class="num">−${fmtMoney(discountAmount)}</strong></div>` : ''}
      ${addonsTotal > 0 ? `<div style="display:flex;justify-content:space-between;margin-bottom:4px;"><span>Допуслуги</span><strong class="num">+${fmtMoney(addonsTotal)}</strong></div>` : ''}
      <div style="display:flex;justify-content:space-between;border-top:1px solid var(--border);margin-top:8px;padding-top:8px;font-size:16px;font-weight:700;">
        <span>Итого</span><span class="num">${fmtMoney(total)}</span>
      </div>
    `;
  }

  document.getElementById('bmForm').addEventListener('submit', async e => {
    e.preventDefault();
    const p = preset();
    const st = dbState();
    const unit = st.units.find(u => u.id === app.modalUnitId);
    if (!unit) return;
    const s = bmStart.value, end = bmEnd.value;
    const days = diffDays(s, end);
    const baseTotal = unit.pricePerUnit * days;
    const discountAmount = days >= 3 ? Math.round(baseTotal * 0.1) : 0;
    const pickedAddons = p.addons.filter(a => app.modalAddons.has(a.id)).map(a => ({ id: a.id, name: a.name, price: a.price }));
    const addonsTotal = pickedAddons.reduce((acc, a) => acc + a.price, 0);

    const res = await DB.createBooking(PRESET_ID, {
      unitId: unit.id, unitName: unit.name, startDate: s, endDate: end, guests: app.searchGuests,
      addons: pickedAddons, baseTotal, addonsTotal, discountAmount, totalPrice: baseTotal - discountAmount + addonsTotal,
      clientName: document.getElementById('bmName').value.trim(),
      clientPhone: document.getElementById('bmPhone').value.trim(),
      clientComment: document.getElementById('bmComment').value.trim()
    });
    if (!res.ok) { toast(res.error); return; }

    app.cabinetBookingId = res.booking.id;
    document.getElementById('bmCreatedCode').textContent = res.booking.code;
    document.getElementById('bmTgPreview').textContent = res.telegramPreview;
    document.getElementById('bmFormStep').style.display = 'none';
    document.getElementById('bmSuccessStep').style.display = 'block';
    document.getElementById('bmForm').reset();
    renderStore();
  });

  document.getElementById('goToCabinetAfterBook').addEventListener('click', () => { closeBookingModal(); switchView('cabinet'); });
  document.getElementById('goToCrmAfterBook').addEventListener('click', () => { closeBookingModal(); switchView('crm'); });

  // ==================== VIEW 2: CLIENT CABINET ====================
  document.getElementById('cabinetFindBtn').addEventListener('click', () => {
    const q = document.getElementById('cabinetSearch').value.trim().toLowerCase();
    if (!q) return;
    const found = dbState().bookings.find(b => b.code.toLowerCase().includes(q) || b.clientPhone.toLowerCase().includes(q));
    if (!found) { toast('Бронь не найдена'); return; }
    app.cabinetBookingId = found.id;
    renderCabinet();
  });

  function renderCabinet() {
    const p = preset();
    const st = dbState();
    const quickBox = document.getElementById('quickCodes');
    quickBox.innerHTML = st.bookings.slice(0, 6).map(b => `
      <button type="button" class="code-chip" data-pick-bk="${b.id}">${b.code}</button>
    `).join('');
    quickBox.querySelectorAll('[data-pick-bk]').forEach(btn => {
      btn.addEventListener('click', () => { app.cabinetBookingId = btn.dataset.pickBk; renderCabinet(); });
    });

    if (!app.cabinetBookingId && st.bookings.length > 0) app.cabinetBookingId = st.bookings[0].id;
    const bk = st.bookings.find(b => b.id === app.cabinetBookingId);
    const details = document.getElementById('cabinetDetails');
    if (!bk) { details.innerHTML = '<h2>Нет активных броней</h2>'; return; }

    const orderSteps = [
      { label: '01 · Создана' },
      { label: '02 · Предоплата' },
      { label: '03 · Подтверждена' },
      { label: '04 · Заезд' }
    ];
    const rank = { new: 0, pending: 1, confirmed: 2, active: 3, completed: 4, cancelled: -1 };
    const curRank = rank[bk.status] ?? 0;
    const stMeta = STATUS_META[bk.status] || STATUS_META.new;
    const availableAddons = p.addons.filter(a => !bk.addons.some(x => x.id === a.id));

    details.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:10px;margin-bottom:6px;">
        <h2 style="margin:0;">${bk.code} · ${bk.unitName}</h2>
        <span class="chess-bar ${stMeta.cls}" style="cursor:default;">${stMeta.label}</span>
      </div>
      <div style="font-size:13.5px;color:var(--text-muted);" class="num">
        ${bk.startDate} — ${bk.endDate} · ${bk.clientName} · ${bk.clientPhone}
      </div>

      ${bk.status === 'cancelled'
        ? `<div style="margin:18px 0;padding:12px;border:1px solid var(--busy);color:var(--busy);font-size:13px;">Бронь отменена, даты освобождены.</div>`
        : `<div class="stepper">${orderSteps.map((s, idx) => `<div class="step-cell ${idx < curRank ? 'done' : idx === curRank ? 'current' : ''}">${s.label}</div>`).join('')}</div>`
      }

      <div class="pass-grid">
        <div style="flex:1;min-width:220px;">
          <div style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.06em;color:var(--text-muted);margin-bottom:5px;">Заезд и оплата</div>
          <div style="font-size:13.5px;margin-bottom:8px;">${p.checkinRules}</div>
          <div style="font-size:14px;" class="num">
            Сумма: <strong>${fmtMoney(bk.totalPrice)}</strong> · Предоплата: <strong>${bk.prepaymentPaid ? 'оплачена' : 'ожидается'}</strong>
          </div>
        </div>
        <div class="qr-frame">${makeQrSvg(bk.code)}</div>
      </div>

      <div style="font-size:13px;color:var(--text-sec);line-height:1.8;margin-bottom:18px;" class="num">
        Аренда — <strong>${fmtMoney(bk.baseTotal)}</strong><br/>
        ${bk.addons.map(a => `${a.name} — <strong>+${fmtMoney(a.price)}</strong><br/>`).join('')}
        ${bk.discountAmount > 0 ? `Скидка — <strong>−${fmtMoney(bk.discountAmount)}</strong><br/>` : ''}
      </div>

      ${bk.status !== 'cancelled' && availableAddons.length > 0 ? `
        <div style="border-top:1px solid var(--border);padding-top:16px;margin-bottom:16px;">
          <div style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.06em;color:var(--text-muted);margin-bottom:10px;">Добавить к заезду</div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            ${availableAddons.map(a => `<button type="button" class="btn btn-muted btn-sm" data-upsell-addon="${a.id}">+ ${a.name} (${fmtMoney(a.price)})</button>`).join('')}
          </div>
        </div>
      ` : ''}

      ${bk.status !== 'cancelled' ? `<div style="border-top:1px solid var(--border);padding-top:16px;"><button type="button" class="btn btn-danger btn-sm" id="cabCancelBtn">Отменить бронь</button></div>` : ''}
    `;

    details.querySelectorAll('[data-upsell-addon]').forEach(btn => {
      btn.addEventListener('click', () => {
        const addon = p.addons.find(a => a.id === btn.dataset.upsellAddon);
        if (!addon) return;
        DB.addAddonToBooking(PRESET_ID, bk.id, addon);
        toast(`Добавлено: ${addon.name}`);
        renderCabinet();
      });
    });

    const cancelBtn = document.getElementById('cabCancelBtn');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        DB.updateBooking(PRESET_ID, bk.id, { status: 'cancelled' }, `Клиент отменил бронь ${bk.code}`);
        toast('Бронь отменена');
        renderCabinet();
      });
    }
  }

  // ==================== VIEW 3: CRM ====================
  document.querySelectorAll('#crmSubTabs .filter-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      app.crmTab = btn.dataset.crm;
      document.querySelectorAll('#crmSubTabs .filter-tab').forEach(x => x.classList.toggle('active', x.dataset.crm === app.crmTab));
      ['chess', 'kanban', 'inventory', 'settings'].forEach(id => {
        document.getElementById('crm-' + id).style.display = id === app.crmTab ? 'block' : 'none';
      });
      renderCrm();
    });
  });

  document.getElementById('exportCsvBtn').addEventListener('click', () => { DB.exportBookingsCSV(PRESET_ID); toast('CSV скачан'); });
  document.getElementById('resetDemoBtn').addEventListener('click', () => { DB.resetState(PRESET_ID); app.cabinetBookingId = null; renderCrm(); toast('Демо-данные сброшены'); });

  function renderCrm() {
    const st = dbState();
    const active = st.bookings.filter(b => b.status !== 'cancelled');
    const revenue = active.reduce((s, b) => s + b.totalPrice, 0);
    const savedOta = Math.round(revenue * 0.15);
    const activeUnits = st.units.filter(u => u.active);
    let bookedSlots = 0;
    const totalSlots = Math.max(1, activeUnits.length * 14);
    activeUnits.forEach(u => {
      const blocked = DB.getBlockedDates(st, u.id);
      for (let i = 0; i < 14; i++) if (blocked.has(addDaysStr(i))) bookedSlots++;
    });

    document.getElementById('kpiGrid').innerHTML = `
      <div class="kpi-cell"><div class="kpi-label">Выручка в бронях</div><div class="kpi-val">${fmtMoney(revenue)}</div><div class="kpi-sub">Средний чек: ${active.length ? fmtMoney(revenue / active.length) : '0 ₽'}</div></div>
      <div class="kpi-cell"><div class="kpi-label">Активных броней</div><div class="kpi-val">${active.length}</div><div class="kpi-sub">Новых: ${st.bookings.filter(b => b.status === 'new').length}</div></div>
      <div class="kpi-cell"><div class="kpi-label">Загрузка (14 дней)</div><div class="kpi-val">${Math.round((bookedSlots / totalSlots) * 100)}%</div><div class="kpi-sub">${bookedSlots} из ${totalSlots} дней</div></div>
      <div class="kpi-cell"><div class="kpi-label">Экономия на комиссиях</div><div class="kpi-val" style="color:var(--ok);">+${fmtMoney(savedOta)}</div><div class="kpi-sub">vs 15% агрегаторы</div></div>
    `;

    if (app.crmTab === 'chess') renderChess(st);
    if (app.crmTab === 'kanban') renderKanban(st);
    if (app.crmTab === 'inventory') renderInventory(st);
    if (app.crmTab === 'settings') renderSettings(st);
  }

  function renderChess(st) {
    const days = [];
    for (let i = 0; i < 14; i++) days.push(addDaysStr(i));
    let html = `<table class="chess-table"><thead><tr><th class="unit-col">Объект</th>${days.map(d => `<th>${fmtShortDate(d)}</th>`).join('')}</tr></thead><tbody>`;
    st.units.forEach(u => {
      html += `<tr><td class="unit-col">${u.name}<div style="font-size:11px;font-weight:400;color:var(--text-muted);">${fmtMoney(u.pricePerUnit)}</div></td>`;
      let i = 0;
      while (i < days.length) {
        const day = days[i];
        const bk = st.bookings.find(b => b.unitId === u.id && b.status !== 'cancelled' && day >= b.startDate && day < b.endDate);
        if (bk) {
          let span = 1;
          while (i + span < days.length && days[i + span] < bk.endDate) span++;
          const meta = STATUS_META[bk.status] || STATUS_META.new;
          html += `<td colspan="${span}"><span class="chess-bar ${meta.cls}" data-open-bk="${bk.id}">${bk.code} · ${bk.clientName.split(' ')[0]}</span></td>`;
          i += span;
        } else {
          html += `<td class="chess-empty" data-quick-unit="${u.id}" data-quick-day="${day}">+</td>`;
          i++;
        }
      }
      html += `</tr>`;
    });
    html += `</tbody></table>`;
    const box = document.getElementById('chessContainer');
    box.innerHTML = html;
    box.querySelectorAll('[data-open-bk]').forEach(el => el.addEventListener('click', () => openCrmDetail(el.dataset.openBk)));
    box.querySelectorAll('[data-quick-unit]').forEach(td => td.addEventListener('click', () => {
      const start = td.dataset.quickDay;
      const nd = new Date(start + 'T00:00:00'); nd.setDate(nd.getDate() + 2);
      openBookingModal(td.dataset.quickUnit, start, nd.toISOString().slice(0, 10));
    }));
  }

  function renderKanban(st) {
    const cols = [
      { key: 'new', title: 'Новые' },
      { key: 'pending', title: 'Ждут оплату' },
      { key: 'confirmed', title: 'Подтверждены' },
      { key: 'active', title: 'Заезд / Архив' }
    ];
    const grid = document.getElementById('kanbanGrid');
    grid.innerHTML = cols.map(col => {
      const items = st.bookings.filter(b => col.key === 'active' ? (b.status === 'active' || b.status === 'completed') : b.status === col.key);
      return `
        <div class="kanban-col">
          <div class="kanban-head"><span>${col.title}</span><span>${items.length}</span></div>
          ${items.length === 0 ? '<div style="font-size:12px;color:var(--text-muted);">Нет заявок</div>' : items.map(b => `
            <div class="bk-card">
              <div style="display:flex;justify-content:space-between;margin-bottom:5px;"><span class="bk-code">${b.code}</span><strong class="num" style="font-size:13px;">${fmtMoney(b.totalPrice)}</strong></div>
              <div style="font-size:13.5px;font-weight:600;margin-bottom:4px;">${b.unitName}</div>
              <div style="font-size:12px;color:var(--text-muted);margin-bottom:10px;" class="num">${b.startDate} — ${b.endDate}<br/>${b.clientName} · ${b.clientPhone}</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                ${b.status === 'new' ? `<button class="btn btn-accent btn-sm" data-move="${b.id}:confirmed">Подтвердить</button>` : ''}
                ${b.status === 'pending' ? `<button class="btn btn-accent btn-sm" data-move="${b.id}:confirmed">Оплачено</button>` : ''}
                ${b.status === 'confirmed' ? `<button class="btn btn-black btn-sm" data-move="${b.id}:active">Заезд</button>` : ''}
                <button class="btn btn-muted btn-sm" data-open-bk="${b.id}">Детали</button>
              </div>
            </div>
          `).join('')}
        </div>
      `;
    }).join('');

    grid.querySelectorAll('[data-move]').forEach(btn => btn.addEventListener('click', () => {
      const [id, nextStatus] = btn.dataset.move.split(':');
      DB.updateBooking(PRESET_ID, id, { status: nextStatus, ...(nextStatus === 'confirmed' ? { prepaymentPaid: true } : {}) }, `Статус изменён: ${STATUS_META[nextStatus].label}`);
      renderCrm();
      toast('Статус обновлён');
    }));
    grid.querySelectorAll('[data-open-bk]').forEach(btn => btn.addEventListener('click', () => openCrmDetail(btn.dataset.openBk)));
  }

  function renderInventory(st) {
    const p = preset();
    document.getElementById('newUnitCat').innerHTML = p.categories.filter(c => c.id !== 'all').map(c => `<option value="${c.id}">${c.label}</option>`).join('');
    const list = document.getElementById('inventoryList');
    list.innerHTML = st.units.map(u => `
      <div class="inv-row">
        <div>
          <div style="font-weight:600;font-size:14px;">${u.name}</div>
          <div style="font-size:12px;color:var(--text-muted);">${u.metaLine || ''} · ${u.active ? 'На сайте' : 'Скрыт'}</div>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <input type="number" class="input num" style="width:110px;padding:7px 9px;" value="${u.pricePerUnit}" data-price-unit="${u.id}" />
          <button type="button" class="btn btn-outline btn-sm" data-save-price="${u.id}">Сохранить</button>
          <button type="button" class="btn btn-muted btn-sm" data-toggle-unit="${u.id}">${u.active ? 'Скрыть' : 'Показать'}</button>
        </div>
      </div>
    `).join('');

    list.querySelectorAll('[data-save-price]').forEach(btn => btn.addEventListener('click', () => {
      const id = btn.dataset.savePrice;
      const val = parseInt(list.querySelector(`[data-price-unit="${id}"]`).value, 10);
      if (!val || val < 100) return;
      const u = st.units.find(x => x.id === id);
      DB.upsertUnit(PRESET_ID, { id, name: u.name, pricePerUnit: val });
      renderCrm(); toast('Цена обновлена на сайте');
    }));
    list.querySelectorAll('[data-toggle-unit]').forEach(btn => btn.addEventListener('click', () => {
      const id = btn.dataset.toggleUnit;
      const u = st.units.find(x => x.id === id);
      DB.upsertUnit(PRESET_ID, { id, name: u.name, pricePerUnit: u.pricePerUnit, active: !u.active });
      renderCrm();
    }));
  }

  document.getElementById('addUnitForm').addEventListener('submit', e => {
    e.preventDefault();
    DB.upsertUnit(PRESET_ID, {
      name: document.getElementById('newUnitName').value.trim(),
      category: document.getElementById('newUnitCat').value,
      pricePerUnit: parseInt(document.getElementById('newUnitPrice').value, 10) || 12000,
      capacity: parseInt(document.getElementById('newUnitCap').value, 10) || 4,
      metaLine: document.getElementById('newUnitArea').value.trim(),
      image: 'm1.jpg'
    });
    e.target.reset();
    renderCrm();
    toast('Объект добавлен');
  });

  function renderSettings(st) {
    const s = DB.getSettings();
    document.getElementById('setSupaUrl').value = s.supabaseUrl;
    document.getElementById('setSupaKey').value = s.supabaseKey;
    document.getElementById('setBotToken').value = s.botToken;
    document.getElementById('setChatId').value = s.chatId;
    document.getElementById('activityLogs').innerHTML = (st.logs || []).slice(0, 20).map(l => `
      <div style="padding:8px 10px;border:1px solid var(--border);background:var(--surface-subtle);">
        <div style="font-size:11px;color:var(--text-muted);">${new Date(l.time).toLocaleString('ru-RU')}</div>
        <div>${l.text}</div>
      </div>
    `).join('');
  }

  document.getElementById('settingsForm').addEventListener('submit', e => {
    e.preventDefault();
    DB.saveSettings({
      supabaseUrl: document.getElementById('setSupaUrl').value.trim(),
      supabaseKey: document.getElementById('setSupaKey').value.trim(),
      botToken: document.getElementById('setBotToken').value.trim(),
      chatId: document.getElementById('setChatId').value.trim()
    });
    toast('Настройки сохранены');
  });

  // CRM Detail Modal
  const crmDetailModal = document.getElementById('crmDetailModal');
  document.getElementById('cdCloseBtn').addEventListener('click', () => crmDetailModal.classList.remove('open'));
  crmDetailModal.addEventListener('click', e => { if (e.target === crmDetailModal) crmDetailModal.classList.remove('open'); });

  function openCrmDetail(bookingId) {
    const b = dbState().bookings.find(x => x.id === bookingId);
    if (!b) return;
    document.getElementById('cdTitle').textContent = `${b.code} · ${b.unitName}`;
    document.getElementById('cdBody').innerHTML = `
      <div style="font-size:13.5px;line-height:1.7;margin-bottom:16px;" class="num">
        <div><strong>Клиент:</strong> ${b.clientName} (${b.clientPhone})</div>
        <div><strong>Даты:</strong> ${b.startDate} — ${b.endDate} · Гостей: ${b.guests}</div>
        <div><strong>Сумма:</strong> ${fmtMoney(b.totalPrice)}</div>
        ${b.clientComment ? `<div><strong>Комментарий:</strong> ${b.clientComment}</div>` : ''}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
        <div class="field"><label>Статус</label><select id="cdStatus" class="input">${Object.entries(STATUS_META).map(([k, v]) => `<option value="${k}" ${b.status === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select></div>
        <div class="field"><label>Предоплата</label><select id="cdPaid" class="input"><option value="1" ${b.prepaymentPaid ? 'selected' : ''}>Получена</option><option value="0" ${!b.prepaymentPaid ? 'selected' : ''}>Не получена</option></select></div>
      </div>
      <div class="field"><label>Заметка менеджера</label><textarea id="cdNote" class="input" rows="2">${b.managerNote || ''}</textarea></div>
      <div style="display:flex;gap:8px;">
        <button type="button" class="btn btn-accent" id="cdSaveBtn" style="flex:1;">Сохранить</button>
        <button type="button" class="btn btn-muted" id="cdOpenInCab">Открыть ЛК</button>
      </div>
    `;
    document.getElementById('cdSaveBtn').addEventListener('click', () => {
      const nextStatus = document.getElementById('cdStatus').value;
      DB.updateBooking(PRESET_ID, b.id, { status: nextStatus, prepaymentPaid: document.getElementById('cdPaid').value === '1', managerNote: document.getElementById('cdNote').value.trim() }, `Обновлена бронь ${b.code}`);
      crmDetailModal.classList.remove('open');
      renderCrm();
      toast('Сохранено');
    });
    document.getElementById('cdOpenInCab').addEventListener('click', () => {
      app.cabinetBookingId = b.id;
      crmDetailModal.classList.remove('open');
      switchView('cabinet');
    });
    crmDetailModal.classList.add('open');
  }

  function renderCurrentView() {
    if (app.activeView === 'store') renderStore();
    if (app.activeView === 'cabinet') renderCabinet();
    if (app.activeView === 'crm') renderCrm();
  }

  switchView('store');
})();
