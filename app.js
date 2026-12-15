(function () {
  'use strict';

  const DB = window.FlagshipDB;

  const STATUS_META = {
    new: { label: 'РќРѕРІР°СЏ Р·Р°СЏРІРєР°', cls: 'st-new' },
    pending: { label: 'Р–РґС‘С‚ РѕРїР»Р°С‚Сѓ', cls: 'st-pending' },
    confirmed: { label: 'РџРѕРґС‚РІРµСЂР¶РґРµРЅР°', cls: 'st-confirmed' },
    active: { label: 'РђРєС‚РёРІРЅР° / Р—Р°РµР·Рґ', cls: 'st-active' },
    completed: { label: 'Р—Р°РІРµСЂС€РµРЅР°', cls: 'st-completed' },
    cancelled: { label: 'РћС‚РјРµРЅРµРЅР°', cls: 'st-cancelled' }
  };

  function addDaysStr(offset) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + offset);
    return d.toISOString().slice(0, 10);
  }

  function diffDays(s, e) {
    const a = new Date(s + 'T00:00:00');
    const b = new Date(e + 'T00:00:00');
    return Math.round((b - a) / 86400000);
  }

  function fmtMoney(v) {
    return `${Math.round(v).toLocaleString('ru-RU')} в‚Ѕ`;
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
    window.__toastTimer = setTimeout(() => { el.style.display = 'none'; }, 2400);
  }

  function getCoverSvg(presetId) {
    if (presetId === 'auto') {
      return `<svg class="bg-art" viewBox="0 0 140 80" fill="none"><path d="M10 56L22 36L48 32L66 18H102L122 34L134 40V56H118C116 48 110 44 103 44C96 44 90 48 88 56H48C46 48 40 44 33 44C26 44 20 48 18 56H10Z" stroke="white" stroke-width="3"/><circle cx="33" cy="57" r="10" stroke="white" stroke-width="3"/><circle cx="103" cy="57" r="10" stroke="white" stroke-width="3"/></svg>`;
    }
    if (presetId === 'yacht') {
      return `<svg class="bg-art" viewBox="0 0 140 80" fill="none"><path d="M12 54L26 66H114L130 48H48L36 32H18L12 54Z" stroke="white" stroke-width="3"/><path d="M56 48L72 16L108 48" stroke="white" stroke-width="3"/></svg>`;
    }
    return `<svg class="bg-art" viewBox="0 0 140 80" fill="none"><path d="M70 10L18 68H122L70 10Z" stroke="white" stroke-width="3"/><path d="M54 68V44H86V68" stroke="white" stroke-width="3"/><circle cx="70" cy="30" r="6" stroke="white" stroke-width="2.5"/></svg>`;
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
          cells += `<rect x="${c * 8 + 4}" y="${r * 8 + 4}" width="6.5" height="6.5" rx="1" fill="#0f172a"/>`;
        }
      }
    }
    return `<svg viewBox="0 0 80 80" width="70" height="70">${cells}</svg>`;
  }

  // --- App State ---
  const urlPreset = new URLSearchParams(window.location.search).get('preset');
  const app = {
    presetId: 'yacht',
    activeView: 'store',
    crmTab: 'chess',
    storeCategory: 'all',
    searchStart: addDaysStr(2),
    searchEnd: addDaysStr(4),
    searchGuests: 2,
    cabinetBookingId: null,
    modalUnitId: null,
    modalAddons: new Set(),
    lastCreatedBooking: null
  };

  function preset() {
    return window.FLAGSHIP_PRESETS[app.presetId];
  }

  function dbState() {
    return DB.loadState(app.presetId);
  }

  // --- Navigation ---
  function switchView(viewName) {
    app.activeView = viewName;
    document.querySelectorAll('.mode-btn').forEach(b => b.classList.toggle('active', b.dataset.view === viewName));
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + viewName));
    renderCurrentView();
  }

  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  const presetSelect = document.getElementById('presetSelect');
  presetSelect.value = app.presetId;
  presetSelect.addEventListener('change', () => {
    app.presetId = presetSelect.value;
    app.storeCategory = 'all';
    app.cabinetBookingId = null;
    renderCurrentView();
    toast(`РџРµСЂРµРєР»СЋС‡РµРЅРѕ РЅР° РЅРёС€Сѓ: ${preset().label}`);
  });

  // --- Topbar Badges ---
  function updateBadges() {
    const st = dbState();
    const newCount = st.bookings.filter(b => b.status === 'new').length;
    const badge = document.getElementById('newCountBadge');
    if (newCount > 0) {
      badge.style.display = 'inline-block';
      badge.textContent = String(newCount);
    } else {
      badge.style.display = 'none';
    }
  }

  // ==================== VIEW 1: STOREFRONT ====================
  const searchStartEl = document.getElementById('searchStart');
  const searchEndEl = document.getElementById('searchEnd');
  const searchGuestsEl = document.getElementById('searchGuests');
  searchStartEl.value = app.searchStart;
  searchEndEl.value = app.searchEnd;

  document.getElementById('applyDatesBtn').addEventListener('click', () => {
    const s = searchStartEl.value;
    const e = searchEndEl.value;
    if (!s || !e || s >= e) {
      toast('Р”Р°С‚Р° РІС‹РµР·РґР° РґРѕР»Р¶РЅР° Р±С‹С‚СЊ РїРѕР·Р¶Рµ РґР°С‚С‹ Р·Р°РµР·РґР°');
      return;
    }
    app.searchStart = s;
    app.searchEnd = e;
    app.searchGuests = parseInt(searchGuestsEl.value, 10) || 2;
    renderStore();
  });

  function renderStore() {
    const p = preset();
    const st = dbState();
    document.getElementById('heroTitle').textContent = p.siteTitle;
    document.getElementById('heroSubtitle').textContent = p.siteSubtitle;
    document.getElementById('lblCheckin').textContent = p.checkinLabel;
    document.getElementById('lblCheckout').textContent = p.checkoutLabel;
    document.getElementById('lblGuests').textContent = p.guestLabel;

    const days = Math.max(1, diffDays(app.searchStart, app.searchEnd));
    document.getElementById('datesSummary').textContent =
      `РџРµСЂРёРѕРґ: ${fmtShortDate(app.searchStart)} вЂ” ${fmtShortDate(app.searchEnd)} (${days} ${days === 1 ? p.unitWord : p.unitWordPlural})${days >= 3 ? ' вЂў РЎРєРёРґРєР° 10% РѕС‚ 3 РґРЅРµР№' : ''}`;

    // Categories
    const catBox = document.getElementById('storeCategories');
    catBox.innerHTML = p.categories.map(c => `
      <button type="button" class="pill ${app.storeCategory === c.id ? 'active' : ''}" data-cat="${c.id}">${c.label}</button>
    `).join('');
    catBox.querySelectorAll('.pill').forEach(btn => {
      btn.addEventListener('click', () => {
        app.storeCategory = btn.dataset.cat;
        renderStore();
      });
    });

    // Units
    const grid = document.getElementById('unitsGrid');
    const visibleUnits = st.units.filter(u => u.active && (app.storeCategory === 'all' || u.category === app.storeCategory));

    grid.innerHTML = visibleUnits.map(u => {
      const avail = DB.isUnitAvailable(st, u.id, app.searchStart, app.searchEnd);
      const rawTotal = u.pricePerUnit * days;
      const finalTotal = days >= 3 ? Math.round(rawTotal * 0.9) : rawTotal;

      return `
        <article class="unit-card">
          <div class="unit-cover" style="background:linear-gradient(135deg, ${u.accent || '#1e3a5f'}, #0f172a);">
            ${getCoverSvg(app.presetId)}
            <div class="unit-cover-top">
              <span class="cat-chip">${u.categoryLabel || p.label} вЂў РґРѕ ${u.capacity} С‡РµР».</span>
              <span class="avail-chip ${avail ? 'avail-ok' : 'avail-busy'}">
                ${avail ? 'РЎРІРѕР±РѕРґРЅРѕ РЅР° РІР°С€Рё РґР°С‚С‹' : 'Р—Р°РЅСЏС‚Рѕ РЅР° РІС‹Р±СЂР°РЅРЅС‹Рµ РґР°С‚С‹'}
              </span>
            </div>
            <div class="unit-cover-bottom">
              <h3>${u.name}</h3>
              <span>${u.areaInfo || ''}</span>
            </div>
          </div>
          <div class="unit-body">
            <p class="unit-desc">${u.description || ''}</p>
            <div class="features-row">
              ${(u.features || []).map(f => `<span class="feat-tag">${f}</span>`).join('')}
            </div>
            <div class="unit-footer">
              <div class="price-block">
                <strong>${fmtMoney(finalTotal)}</strong>
                <span>${fmtMoney(u.pricePerUnit)} / ${p.unitWord}${days >= 3 ? ' (СЃ СѓС‡С‘С‚РѕРј в€’10%)' : ''}</span>
              </div>
              <button type="button" class="btn ${avail ? 'btn-primary' : 'btn-outline'}" data-book-unit="${u.id}">
                ${avail ? 'Р—Р°Р±СЂРѕРЅРёСЂРѕРІР°С‚СЊ' : 'Р’С‹Р±СЂР°С‚СЊ РґСЂСѓРіРёРµ РґР°С‚С‹'}
              </button>
            </div>
          </div>
        </article>
      `;
    }).join('');

    grid.querySelectorAll('[data-book-unit]').forEach(btn => {
      btn.addEventListener('click', () => openBookingModal(btn.dataset.bookUnit, app.searchStart, app.searchEnd));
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

  function closeBookingModal() {
    bookingModal.classList.remove('open');
  }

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

    document.getElementById('bmUnitTitle').textContent = unit.name;

    // 14-day live conflict strip
    const blocked = DB.getBlockedDates(st, unit.id);
    const s = bmStart.value;
    const e = bmEnd.value;
    const strip = document.getElementById('bmCalendarStrip');
    let calHtml = '';
    for (let i = 0; i < 14; i++) {
      const iso = addDaysStr(i);
      const isBusy = blocked.has(iso);
      const inRange = s && e && iso >= s && iso < e;
      calHtml += `<div class="cal-day ${isBusy ? 'busy' : inRange ? 'in-range' : ''}">${fmtShortDate(iso)}</div>`;
    }
    strip.innerHTML = calHtml;

    // Addons
    const addonsBox = document.getElementById('bmAddonsList');
    addonsBox.innerHTML = p.addons.map(a => {
      const checked = app.modalAddons.has(a.id);
      return `
        <div class="addon-row ${checked ? 'checked' : ''}" data-addon="${a.id}">
          <div>
            <div style="font-size:13.5px;font-weight:700;">${a.name}</div>
            <div style="font-size:12px;color:var(--text-muted);">${a.desc}</div>
          </div>
          <div style="font-weight:700;white-space:nowrap;">+${fmtMoney(a.price)}</div>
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

    // Price & conflict check
    const days = diffDays(s, e);
    const validRange = days > 0;
    const avail = validRange && DB.isUnitAvailable(st, unit.id, s, e);
    const errBox = document.getElementById('bmConflictErr');
    const submitBtn = document.getElementById('bmSubmitBtn');

    if (!validRange) {
      errBox.style.display = 'block';
      errBox.textContent = 'Р’С‹Р±РµСЂРёС‚Рµ РєРѕСЂСЂРµРєС‚РЅС‹Р№ РїРµСЂРёРѕРґ (РґР°С‚Р° РѕРєРѕРЅС‡Р°РЅРёСЏ РґРѕР»Р¶РЅР° Р±С‹С‚СЊ РїРѕР·Р¶Рµ РЅР°С‡Р°Р»Р°).';
      submitBtn.disabled = true;
    } else if (!avail) {
      errBox.style.display = 'block';
      errBox.textContent = 'РќР° СЌС‚Рё РґР°С‚С‹ СѓР¶Рµ РµСЃС‚СЊ Р±СЂРѕРЅСЊ РІ Р±Р°Р·Рµ. Р’С‹Р±РµСЂРёС‚Рµ СЃРІРѕР±РѕРґРЅС‹Рµ РґРЅРё (Р±РµР»С‹Рµ РІ РєР°Р»РµРЅРґР°СЂРµ РІС‹С€Рµ).';
      submitBtn.disabled = true;
    } else {
      errBox.style.display = 'none';
      submitBtn.disabled = false;
    }

    const calcDays = Math.max(1, days);
    const baseTotal = unit.pricePerUnit * calcDays;
    const discountAmount = calcDays >= 3 ? Math.round(baseTotal * 0.1) : 0;
    let addonsTotal = 0;
    p.addons.forEach(a => { if (app.modalAddons.has(a.id)) addonsTotal += a.price; });
    const total = baseTotal - discountAmount + addonsTotal;

    document.getElementById('bmPriceBox').innerHTML = `
      <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
        <span>${fmtMoney(unit.pricePerUnit)} Г— ${calcDays} ${p.unitWord}</span>
        <strong>${fmtMoney(baseTotal)}</strong>
      </div>
      ${discountAmount > 0 ? `<div style="display:flex;justify-content:space-between;color:var(--green);margin-bottom:4px;"><span>РЎРєРёРґРєР° 10% (РѕС‚ 3 РґРЅРµР№)</span><strong>в€’${fmtMoney(discountAmount)}</strong></div>` : ''}
      ${addonsTotal > 0 ? `<div style="display:flex;justify-content:space-between;margin-bottom:4px;"><span>Р”РѕРїРѕР»РЅРёС‚РµР»СЊРЅС‹Рµ СѓСЃР»СѓРіРё</span><strong>+${fmtMoney(addonsTotal)}</strong></div>` : ''}
      <div style="display:flex;justify-content:space-between;border-top:1px solid var(--border);margin-top:8px;padding-top:8px;font-size:16px;font-weight:800;">
        <span>РС‚РѕРіРѕ Рє РѕРїР»Р°С‚Рµ</span>
        <span style="color:var(--accent);">${fmtMoney(total)}</span>
      </div>
    `;
  }

  document.getElementById('bmForm').addEventListener('submit', async e => {
    e.preventDefault();
    const p = preset();
    const st = dbState();
    const unit = st.units.find(u => u.id === app.modalUnitId);
    if (!unit) return;

    const s = bmStart.value;
    const end = bmEnd.value;
    const days = diffDays(s, end);
    const baseTotal = unit.pricePerUnit * days;
    const discountAmount = days >= 3 ? Math.round(baseTotal * 0.1) : 0;
    const pickedAddons = p.addons.filter(a => app.modalAddons.has(a.id)).map(a => ({ id: a.id, name: a.name, price: a.price }));
    const addonsTotal = pickedAddons.reduce((acc, a) => acc + a.price, 0);
    const totalPrice = baseTotal - discountAmount + addonsTotal;

    const res = await DB.createBooking(app.presetId, {
      unitId: unit.id,
      unitName: unit.name,
      startDate: s,
      endDate: end,
      guests: app.searchGuests,
      addons: pickedAddons,
      baseTotal,
      addonsTotal,
      discountAmount,
      totalPrice,
      clientName: document.getElementById('bmName').value.trim(),
      clientPhone: document.getElementById('bmPhone').value.trim(),
      clientComment: document.getElementById('bmComment').value.trim()
    });

    if (!res.ok) {
      toast(res.error);
      return;
    }

    app.lastCreatedBooking = res.booking;
    app.cabinetBookingId = res.booking.id;
    document.getElementById('bmCreatedCode').textContent = res.booking.code;
    document.getElementById('bmTgPreview').textContent = res.telegramPreview;
    document.getElementById('bmFormStep').style.display = 'none';
    document.getElementById('bmSuccessStep').style.display = 'block';
    document.getElementById('bmForm').reset();
    updateBadges();
    renderStore();
  });

  document.getElementById('goToCabinetAfterBook').addEventListener('click', () => {
    closeBookingModal();
    switchView('cabinet');
  });

  document.getElementById('goToCrmAfterBook').addEventListener('click', () => {
    closeBookingModal();
    switchView('crm');
  });

  // ==================== VIEW 2: CLIENT CABINET ====================
  document.getElementById('cabinetFindBtn').addEventListener('click', () => {
    const q = document.getElementById('cabinetSearch').value.trim().toLowerCase();
    if (!q) return;
    const st = dbState();
    const found = st.bookings.find(b =>
      b.code.toLowerCase().includes(q) || b.clientPhone.toLowerCase().includes(q)
    );
    if (!found) {
      toast('Р‘СЂРѕРЅСЊ РЅРµ РЅР°Р№РґРµРЅР°. РџРѕРїСЂРѕР±СѓР№С‚Рµ РѕРґРёРЅ РёР· РєРѕРґРѕРІ РЅРёР¶Рµ.');
      return;
    }
    app.cabinetBookingId = found.id;
    renderCabinet();
  });

  function renderCabinet() {
    const p = preset();
    const st = dbState();
    const quickBox = document.getElementById('quickCodes');
    quickBox.innerHTML = st.bookings.slice(0, 6).map(b => `
      <button type="button" class="code-chip" data-pick-bk="${b.id}">${b.code} (${b.clientName.split(' ')[0]})</button>
    `).join('');
    quickBox.querySelectorAll('[data-pick-bk]').forEach(btn => {
      btn.addEventListener('click', () => {
        app.cabinetBookingId = btn.dataset.pickBk;
        renderCabinet();
      });
    });

    if (!app.cabinetBookingId && st.bookings.length > 0) {
      app.cabinetBookingId = st.bookings[0].id;
    }

    const bk = st.bookings.find(b => b.id === app.cabinetBookingId);
    const details = document.getElementById('cabinetDetails');
    if (!bk) {
      details.innerHTML = '<h2>РќРµС‚ Р°РєС‚РёРІРЅС‹С… Р±СЂРѕРЅРµР№</h2><p style="color:var(--text-muted);">РћС„РѕСЂРјРёС‚Рµ Р±СЂРѕРЅСЊ РЅР° РІРєР»Р°РґРєРµ В«1. РЎР°Р№С‚В».</p>';
      return;
    }

    const orderSteps = [
      { key: 'new', label: '1. РЎРѕР·РґР°РЅР°' },
      { key: 'pending', label: '2. РџСЂРµРґРѕРїР»Р°С‚Р°' },
      { key: 'confirmed', label: '3. РџРѕРґС‚РІРµСЂР¶РґРµРЅР°' },
      { key: 'active', label: '4. Р—Р°РµР·Рґ / РђРєС‚РёРІРЅР°' }
    ];
    const rank = { new: 0, pending: 1, confirmed: 2, active: 3, completed: 4, cancelled: -1 };
    const curRank = rank[bk.status] ?? 0;
    const stMeta = STATUS_META[bk.status] || STATUS_META.new;

    const availableAddons = p.addons.filter(a => !bk.addons.some(x => x.id === a.id));

    details.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:6px;">
        <h2>Р‘СЂРѕРЅСЊ ${bk.code} вЂ” ${bk.unitName}</h2>
        <span class="chess-bar ${stMeta.cls}" style="cursor:default;">${stMeta.label}</span>
      </div>
      <div style="font-size:13.5px;color:var(--text-muted);">
        Р”Р°С‚С‹: <strong>${bk.startDate} в†’ ${bk.endDate}</strong> вЂў РљР»РёРµРЅС‚: <strong>${bk.clientName}</strong> (${bk.clientPhone})
      </div>

      ${bk.status === 'cancelled'
        ? `<div style="margin:14px 0;padding:12px;border-radius:10px;background:var(--red-soft);color:var(--red);font-size:13px;font-weight:600;">Р­С‚Р° Р±СЂРѕРЅСЊ РѕС‚РјРµРЅРµРЅР°. Р”Р°С‚С‹ СЃРЅРѕРІР° СЃРІРѕР±РѕРґРЅС‹ РЅР° СЃР°Р№С‚Рµ.</div>`
        : `<div class="stepper">${orderSteps.map((s, idx) => `
            <div class="step-item ${idx < curRank ? 'done' : idx === curRank ? 'current' : ''}">${s.label}</div>
          `).join('')}</div>`
      }

      <div class="pass-box">
        <div style="flex:1;min-width:200px;">
          <div style="font-size:12px;font-weight:700;color:var(--text-muted);text-transform:uppercase;margin-bottom:4px;">Р­Р»РµРєС‚СЂРѕРЅРЅС‹Р№ РїСЂРѕРїСѓСЃРє Рё РїСЂР°РІРёР»Р°</div>
          <div style="font-size:13.5px;margin-bottom:8px;">${p.checkinRules}</div>
          <div style="font-size:14px;">
            РС‚РѕРіРѕ: <strong>${fmtMoney(bk.totalPrice)}</strong> вЂў
            РџСЂРµРґРѕРїР»Р°С‚Р°: <strong style="color:${bk.prepaymentPaid ? 'var(--green)' : 'var(--amber)'};">${bk.prepaymentPaid ? 'РћРїР»Р°С‡РµРЅР° вњ“' : 'РћР¶РёРґР°РµС‚СЃСЏ'}</strong>
          </div>
        </div>
        <div class="qr-box">${makeQrSvg(bk.code)}</div>
      </div>

      <div style="margin-bottom:16px;">
        <div style="font-size:13px;font-weight:700;margin-bottom:8px;">РЎРѕСЃС‚Р°РІ Р±СЂРѕРЅРё:</div>
        <div style="font-size:13px;color:var(--text-sec);line-height:1.7;">
          вЂў Р‘Р°Р·РѕРІР°СЏ Р°СЂРµРЅРґР°: <strong>${fmtMoney(bk.baseTotal)}</strong><br/>
          ${bk.addons.map(a => `вЂў Р”РѕРїСѓСЃР»СѓРіР°: ${a.name} вЂ” <strong>+${fmtMoney(a.price)}</strong><br/>`).join('')}
          ${bk.discountAmount > 0 ? `вЂў РЎРєРёРґРєР°: <strong style="color:var(--green);">в€’${fmtMoney(bk.discountAmount)}</strong><br/>` : ''}
        </div>
      </div>

      ${bk.status !== 'cancelled' && availableAddons.length > 0 ? `
        <div style="border-top:1px solid var(--border);padding-top:14px;margin-bottom:14px;">
          <div style="font-size:13px;font-weight:700;margin-bottom:8px;">Р”РѕРєСѓРїРёС‚СЊ Рє Р·Р°РµР·РґСѓ РІ 1 РєР»РёРє (СЃСЂР°Р·Сѓ РѕР±РЅРѕРІРёС‚СЃСЏ РІ CRM):</div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            ${availableAddons.map(a => `
              <button type="button" class="btn btn-outline btn-sm" data-upsell-addon="${a.id}">+ ${a.name} (${fmtMoney(a.price)})</button>
            `).join('')}
          </div>
        </div>
      ` : ''}

      ${bk.status !== 'cancelled' ? `
        <div style="display:flex;gap:8px;flex-wrap:wrap;border-top:1px solid var(--border);padding-top:14px;">
          <button type="button" class="btn btn-danger btn-sm" id="cabCancelBtn">РћС‚РјРµРЅРёС‚СЊ Р±СЂРѕРЅСЊ</button>
        </div>
      ` : ''}
    `;

    details.querySelectorAll('[data-upsell-addon]').forEach(btn => {
      btn.addEventListener('click', () => {
        const addon = p.addons.find(a => a.id === btn.dataset.upsellAddon);
        if (!addon) return;
        DB.addAddonToBooking(app.presetId, bk.id, addon);
        toast(`Р”РѕР±Р°РІР»РµРЅРѕ РІ Р±СЂРѕРЅСЊ ${bk.code}: ${addon.name}`);
        renderCabinet();
      });
    });

    const cancelBtn = document.getElementById('cabCancelBtn');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        DB.updateBooking(app.presetId, bk.id, { status: 'cancelled' }, `РљР»РёРµРЅС‚ РѕС‚РјРµРЅРёР» Р±СЂРѕРЅСЊ ${bk.code} РёР· Р›Рљ`);
        toast(`Р‘СЂРѕРЅСЊ ${bk.code} РѕС‚РјРµРЅРµРЅР° вЂ” РґР°С‚С‹ РѕСЃРІРѕР±РѕР¶РґРµРЅС‹`);
        updateBadges();
        renderCabinet();
      });
    }
  }

  // ==================== VIEW 3: CRM & ADMIN ====================
  document.querySelectorAll('#crmSubTabs .pill').forEach(btn => {
    btn.addEventListener('click', () => {
      app.crmTab = btn.dataset.crm;
      document.querySelectorAll('#crmSubTabs .pill').forEach(x => x.classList.toggle('active', x.dataset.crm === app.crmTab));
      ['chess', 'kanban', 'inventory', 'settings'].forEach(id => {
        document.getElementById('crm-' + id).style.display = id === app.crmTab ? 'block' : 'none';
      });
      renderCrm();
    });
  });

  document.getElementById('exportCsvBtn').addEventListener('click', () => {
    DB.exportBookingsCSV(app.presetId);
    toast('Р¤Р°Р№Р» Excel (CSV) СЃРєР°С‡Р°РЅ');
  });

  document.getElementById('resetDemoBtn').addEventListener('click', () => {
    DB.resetState(app.presetId);
    app.cabinetBookingId = null;
    updateBadges();
    renderCrm();
    toast('Р”РµРјРѕ-Р±Р°Р·Р° СЃР±СЂРѕС€РµРЅР° Рє РёСЃС…РѕРґРЅС‹Рј РґР°РЅРЅС‹Рј');
  });

  function renderCrm() {
    const st = dbState();
    const activeBookings = st.bookings.filter(b => b.status !== 'cancelled');
    const revenue = activeBookings.reduce((sum, b) => sum + b.totalPrice, 0);
    const savedTravelLine = Math.round(revenue * 0.04);
    const savedOta = Math.round(revenue * 0.15);

    // Occupancy across next 14 days
    const activeUnits = st.units.filter(u => u.active);
    let bookedSlots = 0;
    const totalSlots = Math.max(1, activeUnits.length * 14);
    activeUnits.forEach(u => {
      const blocked = DB.getBlockedDates(st, u.id);
      for (let i = 0; i < 14; i++) {
        if (blocked.has(addDaysStr(i))) bookedSlots++;
      }
    });
    const occupancy = Math.round((bookedSlots / totalSlots) * 100);

    document.getElementById('kpiGrid').innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">Р’С‹СЂСѓС‡РєР° РІ Р°РєС‚РёРІРЅС‹С… Р±СЂРѕРЅСЏС…</div>
        <div class="kpi-val">${fmtMoney(revenue)}</div>
        <div class="kpi-sub">РЎСЂРµРґРЅРёР№ С‡РµРє: ${activeBookings.length ? fmtMoney(revenue / activeBookings.length) : '0 в‚Ѕ'}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Р’СЃРµРіРѕ Р°РєС‚РёРІРЅС‹С… Р±СЂРѕРЅРµР№</div>
        <div class="kpi-val">${activeBookings.length}</div>
        <div class="kpi-sub" style="color:var(--amber);">РќРѕРІС‹С… РЅРµСЂР°Р·РѕР±СЂР°РЅРЅС‹С…: ${st.bookings.filter(b => b.status === 'new').length}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Р—Р°РіСЂСѓР·РєР° РЅР° 14 РґРЅРµР№</div>
        <div class="kpi-val">${occupancy}%</div>
        <div class="kpi-sub" style="color:var(--accent);">${bookedSlots} РёР· ${totalSlots} СЃР»РѕС‚РѕРІ Р·Р°РЅСЏС‚Рѕ</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Р­РєРѕРЅРѕРјРёСЏ РЅР° РєРѕРјРёСЃСЃРёСЏС… (СЃРІРѕР№ СЃР°Р№С‚)</div>
        <div class="kpi-val" style="color:var(--green);">+${fmtMoney(savedOta)}</div>
        <div class="kpi-sub">vs 15% Р°РіСЂРµРіР°С‚РѕСЂС‹ (РёР»Рё ${fmtMoney(savedTravelLine)} vs 4% TL)</div>
      </div>
    `;

    if (app.crmTab === 'chess') renderChess(st);
    if (app.crmTab === 'kanban') renderKanban(st);
    if (app.crmTab === 'inventory') renderInventory(st);
    if (app.crmTab === 'settings') renderSettings(st);
  }

  function renderChess(st) {
    const days = [];
    for (let i = 0; i < 14; i++) days.push(addDaysStr(i));

    let html = `<table class="chess-table"><thead><tr><th class="unit-col">РћР±СЉРµРєС‚</th>`;
    days.forEach(d => { html += `<th>${fmtShortDate(d)}</th>`; });
    html += `</tr></thead><tbody>`;

    st.units.forEach(u => {
      html += `<tr><td class="unit-col">${u.name}<div style="font-size:11px;font-weight:500;color:var(--text-muted);">${fmtMoney(u.pricePerUnit)}</div></td>`;
      let i = 0;
      while (i < days.length) {
        const day = days[i];
        const bk = st.bookings.find(b => b.unitId === u.id && b.status !== 'cancelled' && day >= b.startDate && day < b.endDate);
        if (bk) {
          let span = 1;
          while (i + span < days.length && days[i + span] < bk.endDate) span++;
          const meta = STATUS_META[bk.status] || STATUS_META.new;
          html += `<td colspan="${span}"><span class="chess-bar ${meta.cls}" data-open-bk="${bk.id}">${bk.code} вЂў ${bk.clientName.split(' ')[0]} (${fmtMoney(bk.totalPrice)})</span></td>`;
          i += span;
        } else {
          html += `<td class="chess-cell-empty" data-quick-unit="${u.id}" data-quick-day="${day}" title="РЎРѕР·РґР°С‚СЊ Р±СЂРѕРЅСЊ СЃ ${fmtShortDate(day)}">+</td>`;
          i++;
        }
      }
      html += `</tr>`;
    });

    html += `</tbody></table>`;
    const box = document.getElementById('chessContainer');
    box.innerHTML = html;

    box.querySelectorAll('[data-open-bk]').forEach(el => {
      el.addEventListener('click', () => openCrmDetail(el.dataset.openBk));
    });
    box.querySelectorAll('[data-quick-unit]').forEach(td => {
      td.addEventListener('click', () => {
        const start = td.dataset.quickDay;
        const nextD = new Date(start + 'T00:00:00');
        nextD.setDate(nextD.getDate() + 2);
        openBookingModal(td.dataset.quickUnit, start, nextD.toISOString().slice(0, 10));
      });
    });
  }

  function renderKanban(st) {
    const cols = [
      { key: 'new', title: 'РќРѕРІС‹Рµ Р·Р°СЏРІРєРё' },
      { key: 'pending', title: 'РћР¶РёРґР°СЋС‚ РѕРїР»Р°С‚Сѓ' },
      { key: 'confirmed', title: 'РџРѕРґС‚РІРµСЂР¶РґРµРЅС‹' },
      { key: 'active', title: 'РђРєС‚РёРІРЅС‹Рµ / Р—Р°РІРµСЂС€РµРЅС‹' }
    ];

    const grid = document.getElementById('kanbanGrid');
    grid.innerHTML = cols.map(col => {
      const items = st.bookings.filter(b =>
        col.key === 'active' ? (b.status === 'active' || b.status === 'completed') : b.status === col.key
      );
      return `
        <div class="kanban-col">
          <div class="kanban-head">
            <span>${col.title}</span>
            <span style="color:var(--text-muted);">${items.length}</span>
          </div>
          <div class="kanban-cards">
            ${items.length === 0 ? '<div style="font-size:12px;color:var(--text-dim);padding:10px 4px;">РџСѓСЃС‚Рѕ</div>' : items.map(b => `
              <div class="bk-card">
                <div class="bk-card-top">
                  <span class="bk-code">${b.code}</span>
                  <strong>${fmtMoney(b.totalPrice)}</strong>
                </div>
                <div class="bk-title">${b.unitName}</div>
                <div class="bk-meta">${b.startDate} в†’ ${b.endDate}<br/>${b.clientName} вЂў ${b.clientPhone}</div>
                <div class="bk-actions">
                  ${b.status === 'new' ? `<button class="btn btn-primary btn-sm" data-move="${b.id}:confirmed">РџРѕРґС‚РІРµСЂРґРёС‚СЊ</button>` : ''}
                  ${b.status === 'pending' ? `<button class="btn btn-green btn-sm" data-move="${b.id}:confirmed">РћРїР»Р°С‡РµРЅРѕ вњ“</button>` : ''}
                  ${b.status === 'confirmed' ? `<button class="btn btn-green btn-sm" data-move="${b.id}:active">Р—Р°РµР·Рґ / Р’С‹РґР°РЅ</button>` : ''}
                  <button class="btn btn-outline btn-sm" data-open-bk="${b.id}">Р”РµС‚Р°Р»Рё</button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }).join('');

    grid.querySelectorAll('[data-move]').forEach(btn => {
      btn.addEventListener('click', () => {
        const [id, nextStatus] = btn.dataset.move.split(':');
        const patch = { status: nextStatus };
        if (nextStatus === 'confirmed') patch.prepaymentPaid = true;
        DB.updateBooking(app.presetId, id, patch, `РЎС‚Р°С‚СѓСЃ Р±СЂРѕРЅРё РёР·РјРµРЅС‘РЅ РЅР° В«${STATUS_META[nextStatus].label}В»`);
        updateBadges();
        renderCrm();
        toast('РЎС‚Р°С‚СѓСЃ РѕР±РЅРѕРІР»С‘РЅ (СЃРёРЅС…СЂРѕРЅРёР·РёСЂРѕРІР°РЅРѕ СЃ Р›Рљ РєР»РёРµРЅС‚Р°)');
      });
    });

    grid.querySelectorAll('[data-open-bk]').forEach(btn => {
      btn.addEventListener('click', () => openCrmDetail(btn.dataset.openBk));
    });
  }

  function renderInventory(st) {
    const p = preset();
    const catSel = document.getElementById('newUnitCat');
    catSel.innerHTML = p.categories.filter(c => c.id !== 'all').map(c => `<option value="${c.id}">${c.label}</option>`).join('');

    const list = document.getElementById('inventoryList');
    list.innerHTML = st.units.map(u => `
      <div class="inv-row">
        <div>
          <div style="font-weight:700;font-size:14.5px;">${u.name}</div>
          <div style="font-size:12px;color:var(--text-muted);">${u.areaInfo || ''} вЂў РґРѕ ${u.capacity} С‡РµР». вЂў ${u.active ? 'РћРїСѓР±Р»РёРєРѕРІР°РЅ РЅР° СЃР°Р№С‚Рµ' : 'РЎРєСЂС‹С‚'}</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <input type="number" class="input" style="width:110px;padding:6px 9px;" value="${u.pricePerUnit}" data-price-unit="${u.id}" />
          <button type="button" class="btn btn-outline btn-sm" data-save-price="${u.id}">РЎРѕС…СЂР°РЅРёС‚СЊ</button>
          <button type="button" class="btn ${u.active ? 'btn-outline' : 'btn-primary'} btn-sm" data-toggle-unit="${u.id}">${u.active ? 'РЎРєСЂС‹С‚СЊ' : 'РџРѕРєР°Р·Р°С‚СЊ'}</button>
        </div>
      </div>
    `).join('');

    list.querySelectorAll('[data-save-price]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.savePrice;
        const val = parseInt(list.querySelector(`[data-price-unit="${id}"]`).value, 10);
        if (!val || val < 100) return;
        const unit = st.units.find(x => x.id === id);
        DB.upsertUnit(app.presetId, { id, name: unit.name, pricePerUnit: val });
        toast(`РќРѕРІР°СЏ С†РµРЅР° ${fmtMoney(val)} СЃСЂР°Р·Сѓ РѕР±РЅРѕРІР»РµРЅР° РЅР° СЃР°Р№С‚Рµ!`);
        renderCrm();
      });
    });

    list.querySelectorAll('[data-toggle-unit]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.toggleUnit;
        const unit = st.units.find(x => x.id === id);
        DB.upsertUnit(app.presetId, { id, name: unit.name, pricePerUnit: unit.pricePerUnit, active: !unit.active });
        renderCrm();
        toast(unit.active ? 'РћР±СЉРµРєС‚ СЃРєСЂС‹С‚ СЃ СЃР°Р№С‚Р°' : 'РћР±СЉРµРєС‚ СЃРЅРѕРІР° РІРёРґРµРЅ РЅР° СЃР°Р№С‚Рµ');
      });
    });
  }

  document.getElementById('addUnitForm').addEventListener('submit', e => {
    e.preventDefault();
    const p = preset();
    const catId = document.getElementById('newUnitCat').value;
    const catObj = p.categories.find(c => c.id === catId);
    DB.upsertUnit(app.presetId, {
      name: document.getElementById('newUnitName').value.trim(),
      category: catId,
      categoryLabel: catObj ? catObj.label : p.label,
      pricePerUnit: parseInt(document.getElementById('newUnitPrice').value, 10) || 10000,
      capacity: parseInt(document.getElementById('newUnitCap').value, 10) || 4,
      areaInfo: document.getElementById('newUnitArea').value.trim(),
      description: document.getElementById('newUnitDesc').value.trim()
    });
    e.target.reset();
    renderCrm();
    toast('РќРѕРІС‹Р№ РѕР±СЉРµРєС‚ РґРѕР±Р°РІР»РµРЅ РЅР° СЃР°Р№С‚ Рё РІ С€Р°С…РјР°С‚РєСѓ!');
  });

  function renderSettings(st) {
    const s = DB.getSettings();
    document.getElementById('setSupaUrl').value = s.supabaseUrl;
    document.getElementById('setSupaKey').value = s.supabaseKey;
    document.getElementById('setBotToken').value = s.botToken;
    document.getElementById('setChatId').value = s.chatId;

    document.getElementById('activityLogs').innerHTML = (st.logs || []).slice(0, 25).map(l => `
      <div style="padding:8px 10px;background:var(--surface-alt);border:1px solid var(--border);border-radius:8px;">
        <div style="font-size:11px;color:var(--text-dim);">${new Date(l.time).toLocaleString('ru-RU')}</div>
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
    toast('РќР°СЃС‚СЂРѕР№РєРё Supabase Рё Telegram СЃРѕС…СЂР°РЅРµРЅС‹');
  });

  // ==================== CRM DETAIL MODAL ====================
  const crmDetailModal = document.getElementById('crmDetailModal');
  document.getElementById('cdCloseBtn').addEventListener('click', () => crmDetailModal.classList.remove('open'));
  crmDetailModal.addEventListener('click', e => { if (e.target === crmDetailModal) crmDetailModal.classList.remove('open'); });

  function openCrmDetail(bookingId) {
    const st = dbState();
    const b = st.bookings.find(x => x.id === bookingId);
    if (!b) return;
    document.getElementById('cdTitle').textContent = `Р‘СЂРѕРЅСЊ ${b.code} вЂў ${b.unitName}`;

    document.getElementById('cdBody').innerHTML = `
      <div style="font-size:13.5px;line-height:1.7;margin-bottom:14px;">
        <div><strong>РљР»РёРµРЅС‚:</strong> ${b.clientName} (${b.clientPhone})</div>
        <div><strong>РџРµСЂРёРѕРґ:</strong> ${b.startDate} в†’ ${b.endDate} (РіРѕСЃС‚РµР№: ${b.guests})</div>
        <div><strong>РЎСѓРјРјР°:</strong> ${fmtMoney(b.totalPrice)}</div>
        ${b.clientComment ? `<div><strong>РљРѕРјРјРµРЅС‚Р°СЂРёР№ РіРѕСЃС‚СЏ:</strong> ${b.clientComment}</div>` : ''}
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px;">
        <div class="field">
          <label>РЎС‚Р°С‚СѓСЃ Р±СЂРѕРЅРё</label>
          <select id="cdStatus" class="input">
            ${Object.entries(STATUS_META).map(([k, v]) => `<option value="${k}" ${b.status === k ? 'selected' : ''}>${v.label}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label>РџСЂРµРґРѕРїР»Р°С‚Р°</label>
          <select id="cdPaid" class="input">
            <option value="1" ${b.prepaymentPaid ? 'selected' : ''}>РџРѕР»СѓС‡РµРЅР° вњ“</option>
            <option value="0" ${!b.prepaymentPaid ? 'selected' : ''}>РќРµ РїРѕР»СѓС‡РµРЅР°</option>
          </select>
        </div>
      </div>

      <div class="field" style="margin-bottom:14px;">
        <label>Р’РЅСѓС‚СЂРµРЅРЅСЏСЏ Р·Р°РјРµС‚РєР° РјРµРЅРµРґР¶РµСЂР°</label>
        <textarea id="cdNote" class="input" rows="2">${b.managerNote || ''}</textarea>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn btn-primary" id="cdSaveBtn" style="flex:1;">РЎРѕС…СЂР°РЅРёС‚СЊ РІ Р‘Р”</button>
        <button type="button" class="btn btn-outline" id="cdOpenInCab">РћС‚РєСЂС‹С‚СЊ РєР°Рє РєР»РёРµРЅС‚ (Р›Рљ)</button>
      </div>
    `;

    document.getElementById('cdSaveBtn').addEventListener('click', () => {
      const nextStatus = document.getElementById('cdStatus').value;
      const paid = document.getElementById('cdPaid').value === '1';
      const note = document.getElementById('cdNote').value.trim();
      DB.updateBooking(app.presetId, b.id, { status: nextStatus, prepaymentPaid: paid, managerNote: note }, `РњРµРЅРµРґР¶РµСЂ РѕР±РЅРѕРІРёР» Р±СЂРѕРЅСЊ ${b.code} (${STATUS_META[nextStatus].label})`);
      crmDetailModal.classList.remove('open');
      updateBadges();
      renderCrm();
      toast('РР·РјРµРЅРµРЅРёСЏ СЃРѕС…СЂР°РЅРµРЅС‹ РІ Р‘Р”');
    });

    document.getElementById('cdOpenInCab').addEventListener('click', () => {
      app.cabinetBookingId = b.id;
      crmDetailModal.classList.remove('open');
      switchView('cabinet');
    });

    crmDetailModal.classList.add('open');
  }

  function renderCurrentView() {
    updateBadges();
    if (app.activeView === 'store') renderStore();
    if (app.activeView === 'cabinet') renderCabinet();
    if (app.activeView === 'crm') renderCrm();
  }

  renderCurrentView();
})();

