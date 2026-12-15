// Persistent Database Layer (LocalStorage Demo DB + Optional Live Supabase PostgreSQL Sync + Telegram Notifications)

window.FlagshipDB = (function () {
  const STORAGE_PREFIX = 'vibe_flagship_db_v3_';
  const SETTINGS_KEY = 'vibe_flagship_settings_v1';

  function getSettings() {
    try {
      return Object.assign(
        { supabaseUrl: '', supabaseKey: '', botToken: '', chatId: '' },
        JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')
      );
    } catch (_) {
      return { supabaseUrl: '', supabaseKey: '', botToken: '', chatId: '' };
    }
  }

  function saveSettings(next) {
    const merged = Object.assign(getSettings(), next);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(merged));
    return merged;
  }

  function loadState(presetId) {
    const preset = window.FLAGSHIP_PRESETS[presetId] || window.FLAGSHIP_PRESETS.glamping;
    const key = STORAGE_PREFIX + preset.id;
    try {
      const raw = localStorage.getItem(key);
      if (raw) return JSON.parse(raw);
    } catch (_) {}

    const fresh = {
      units: structuredClone(preset.units),
      bookings: structuredClone(preset.initialBookings),
      logs: [
        { time: new Date().toISOString(), text: 'База данных инициализирована (демо-данные готовы к работе)' }
      ]
    };
    localStorage.setItem(key, JSON.stringify(fresh));
    return fresh;
  }

  function saveState(presetId, state) {
    localStorage.setItem(STORAGE_PREFIX + presetId, JSON.stringify(state));
  }

  function resetState(presetId) {
    localStorage.removeItem(STORAGE_PREFIX + presetId);
    return loadState(presetId);
  }

  // Date range overlap check: [s1, e1) overlaps [s2, e2) iff s1 < e2 && e1 > s2
  function isUnitAvailable(state, unitId, startDate, endDate, ignoreBookingId) {
    if (!startDate || !endDate || startDate >= endDate) return false;
    return !state.bookings.some(b => {
      if (b.id === ignoreBookingId) return false;
      if (b.unitId !== unitId) return false;
      if (b.status === 'cancelled') return false;
      return startDate < b.endDate && endDate > b.startDate;
    });
  }

  function getBlockedDates(state, unitId) {
    const set = new Set();
    state.bookings.forEach(b => {
      if (b.unitId !== unitId || b.status === 'cancelled') return;
      const cur = new Date(b.startDate + 'T00:00:00');
      const end = new Date(b.endDate + 'T00:00:00');
      while (cur < end) {
        set.add(cur.toISOString().slice(0, 10));
        cur.setDate(cur.getDate() + 1);
      }
    });
    return set;
  }

  function generateCode(presetId) {
    const prefix = presetId === 'auto' ? 'AR' : presetId === 'yacht' ? 'YT' : 'BK';
    return `${prefix}-${Math.floor(1000 + Math.random() * 9000)}`;
  }

  async function syncToSupabase(table, row) {
    const s = getSettings();
    if (!s.supabaseUrl || !s.supabaseKey) return { synced: false };
    try {
      const url = `${s.supabaseUrl.replace(/\/$/, '')}/rest/v1/${table}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          apikey: s.supabaseKey,
          Authorization: `Bearer ${s.supabaseKey}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates'
        },
        body: JSON.stringify(row)
      });
      return { synced: res.ok, status: res.status };
    } catch (err) {
      return { synced: false, error: err.message };
    }
  }

  async function notifyTelegram(text) {
    const s = getSettings();
    if (!s.botToken || !s.chatId) return { sent: false };
    try {
      const res = await fetch(`https://api.telegram.org/bot${s.botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: s.chatId, text })
      });
      return { sent: res.ok };
    } catch (_) {
      return { sent: false };
    }
  }

  async function createBooking(presetId, payload) {
    const state = loadState(presetId);
    if (!isUnitAvailable(state, payload.unitId, payload.startDate, payload.endDate)) {
      return { ok: false, error: 'Выбранные даты уже заняты. Пожалуйста, выберите другой период.' };
    }

    const booking = {
      id: 'b_' + Date.now(),
      code: generateCode(presetId),
      unitId: payload.unitId,
      unitName: payload.unitName,
      startDate: payload.startDate,
      endDate: payload.endDate,
      guests: payload.guests || 2,
      addons: payload.addons || [],
      baseTotal: payload.baseTotal,
      addonsTotal: payload.addonsTotal || 0,
      discountAmount: payload.discountAmount || 0,
      totalPrice: payload.totalPrice,
      prepaymentPaid: Boolean(payload.prepaymentPaid),
      status: payload.status || 'new',
      clientName: payload.clientName,
      clientPhone: payload.clientPhone,
      clientComment: payload.clientComment || '',
      managerNote: payload.managerNote || '',
      createdAt: new Date().toISOString()
    };

    state.bookings.unshift(booking);
    state.logs.unshift({
      time: new Date().toISOString(),
      text: `Новая бронь ${booking.code}: ${booking.unitName} (${booking.startDate} → ${booking.endDate}) — ${booking.clientName}`
    });
    saveState(presetId, state);

    // Optional live Supabase sync
    await syncToSupabase('bookings', {
      id: booking.id,
      code: booking.code,
      preset: presetId,
      unit_id: booking.unitId,
      unit_name: booking.unitName,
      start_date: booking.startDate,
      end_date: booking.endDate,
      guests: booking.guests,
      addons: booking.addons,
      base_total: booking.baseTotal,
      addons_total: booking.addonsTotal,
      discount_amount: booking.discountAmount,
      total_price: booking.totalPrice,
      prepayment_paid: booking.prepaymentPaid,
      status: booking.status,
      client_name: booking.clientName,
      client_phone: booking.clientPhone,
      client_comment: booking.clientComment,
      manager_note: booking.managerNote
    });

    const msg = formatTelegramMessage(booking);
    await notifyTelegram(msg);

    return { ok: true, booking, telegramPreview: msg };
  }

  function updateBooking(presetId, bookingId, patch, logText) {
    const state = loadState(presetId);
    const idx = state.bookings.findIndex(b => b.id === bookingId);
    if (idx === -1) return null;
    state.bookings[idx] = Object.assign({}, state.bookings[idx], patch);
    if (logText) {
      state.logs.unshift({ time: new Date().toISOString(), text: logText });
    }
    saveState(presetId, state);
    return state.bookings[idx];
  }

  function addAddonToBooking(presetId, bookingId, addon) {
    const state = loadState(presetId);
    const b = state.bookings.find(x => x.id === bookingId);
    if (!b) return null;
    if (b.addons.some(a => a.id === addon.id)) return b;
    b.addons.push({ id: addon.id, name: addon.name, price: addon.price });
    b.addonsTotal += addon.price;
    b.totalPrice = Math.max(0, b.baseTotal + b.addonsTotal - b.discountAmount);
    state.logs.unshift({
      time: new Date().toISOString(),
      text: `Клиент (${b.code}) добавил допуслугу: ${addon.name} (+${addon.price.toLocaleString('ru-RU')} ₽)`
    });
    saveState(presetId, state);
    return b;
  }

  function upsertUnit(presetId, unit) {
    const state = loadState(presetId);
    const idx = state.units.findIndex(u => u.id === unit.id);
    if (idx >= 0) {
      state.units[idx] = Object.assign({}, state.units[idx], unit);
      state.logs.unshift({ time: new Date().toISOString(), text: `Обновлён объект: ${unit.name} (${unit.pricePerUnit.toLocaleString('ru-RU')} ₽)` });
    } else {
      const created = Object.assign({
        id: 'u_' + Date.now(),
        active: true,
        accent: '#2563eb',
        features: ['Онлайн-бронирование', 'Свежий ремонт']
      }, unit);
      state.units.push(created);
      state.logs.unshift({ time: new Date().toISOString(), text: `Добавлен новый объект в каталог: ${created.name}` });
    }
    saveState(presetId, state);
    return state;
  }

  function formatTelegramMessage(b) {
    const addonLines = b.addons.length
      ? b.addons.map(a => `  + ${a.name} (${a.price.toLocaleString('ru-RU')} ₽)`).join('\n')
      : '  без допуслуг';
    return [
      `Новая бронь ${b.code}`,
      `Объект: ${b.unitName}`,
      `Даты: ${b.startDate} → ${b.endDate} (гостей: ${b.guests})`,
      `Дополнительно:\n${addonLines}`,
      `Сумма: ${b.totalPrice.toLocaleString('ru-RU')} ₽`,
      `Клиент: ${b.clientName} (${b.clientPhone})`,
      b.clientComment ? `Комментарий: ${b.clientComment}` : null
    ].filter(Boolean).join('\n');
  }

  function exportBookingsCSV(presetId) {
    const state = loadState(presetId);
    const headers = ['Код', 'Статус', 'Объект', 'Заезд', 'Выезд', 'Гостей', 'Сумма ₽', 'Предоплата', 'Клиент', 'Телефон', 'Комментарий'];
    const rows = state.bookings.map(b => [
      b.code, b.status, b.unitName, b.startDate, b.endDate, b.guests,
      b.totalPrice, b.prepaymentPaid ? 'Да' : 'Нет', b.clientName, b.clientPhone, (b.clientComment || '').replace(/[\r\n;]+/g, ' ')
    ]);
    const csv = '\uFEFF' + [headers, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `bookings-${presetId}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  }

  return {
    getSettings,
    saveSettings,
    loadState,
    saveState,
    resetState,
    isUnitAvailable,
    getBlockedDates,
    createBooking,
    updateBooking,
    addAddonToBooking,
    upsertUnit,
    formatTelegramMessage,
    exportBookingsCSV
  };
})();
