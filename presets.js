// Standalone Yacht, Boat & Offroad Rental Dataset — Editorial 0px Design with Real Photos
(function () {
  function addDays(offset) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + offset);
    return d.toISOString().slice(0, 10);
  }

  window.FLAGSHIP_PRESETS = {
    yacht: {
      id: 'yacht',
      label: 'Яхты и техника',
      unitWord: 'день',
      unitForms: ['день', 'дня', 'дней'],
      checkinRules: 'Посадка на причале или старт маршрута за 15 минут до времени выхода. Инструктаж и экипировка включены.',
      categories: [
        { id: 'all', label: 'Весь флот и парк' },
        { id: 'yacht', label: 'Моторные яхты' },
        { id: 'boat', label: 'Катера' },
        { id: 'atv', label: 'Квадроциклы / Багги' }
      ],
      addons: [
        { id: 'captain', name: 'Сопровождение капитана / гида', desc: 'Построит лучший маршрут по бухтам, каналам или горам', price: 4000 },
        { id: 'photo', name: 'Фото и видеосъёмка с дрона', desc: 'Готовый ролик и исходники на следующий день', price: 5500 },
        { id: 'catering', name: 'Фуршет и фрукты на борт', desc: 'Свежие закуски и прохладительные напитки на компанию', price: 6500 },
        { id: 'equip', name: 'Снасти / дополнительная экипировка', desc: 'Снасти для рыбалки или защитные комплекты', price: 2000 }
      ],
      units: [
        {
          id: 'y_azimut',
          name: 'Моторная яхта Azimut 42 Fly',
          category: 'yacht',
          capacity: 10,
          pricePerUnit: 48000,
          metaLine: '13 м · до 10 гостей · 2 каюты, флайбридж и аудио',
          image: 'm1.jpg',
          active: true
        },
        {
          id: 'y_kater',
          name: 'Скоростной катер Sea Ray 270',
          category: 'boat',
          capacity: 7,
          pricePerUnit: 24000,
          metaLine: '8.5 м · до 7 гостей · тент, музыка и быстрый выход',
          image: 'm2.jpg',
          active: true
        },
        {
          id: 'y_quad',
          name: 'Квадроцикл CFMOTO CFORCE 1000',
          category: 'atv',
          capacity: 2,
          pricePerUnit: 11500,
          metaLine: '1000 см³ · 4x4 · 2 места · экипировка и гид',
          image: 'm3.jpg',
          active: true
        },
        {
          id: 'y_princess',
          name: 'Яхта Princess 50 VIP',
          category: 'yacht',
          capacity: 12,
          pricePerUnit: 69000,
          metaLine: '15.5 м · до 12 гостей · 3 каюты и лаунж-палуба',
          image: 'm4.jpg',
          active: true
        }
      ],
      initialBookings: [
        {
          id: 'y_301',
          code: 'YT-9041',
          unitId: 'y_azimut',
          unitName: 'Моторная яхта Azimut 42 Fly',
          startDate: addDays(1),
          endDate: addDays(2),
          guests: 8,
          addons: [{ id: 'catering', name: 'Фуршет и фрукты на борт', price: 6500 }],
          baseTotal: 48000,
          addonsTotal: 6500,
          discountAmount: 0,
          totalPrice: 54500,
          prepaymentPaid: true,
          status: 'confirmed',
          clientName: 'Сергей Павлов',
          clientPhone: '+7 (988) 211-05-40',
          clientComment: 'Выход на закат в 17:00',
          managerNote: 'Капитан назначен, предоплата 15 000 ₽ получена',
          createdAt: new Date(Date.now() - 86400000).toISOString()
        },
        {
          id: 'y_302',
          code: 'YT-9188',
          unitId: 'y_quad',
          unitName: 'Квадроцикл CFMOTO CFORCE 1000',
          startDate: addDays(2),
          endDate: addDays(3),
          guests: 2,
          addons: [{ id: 'photo', name: 'Фото и видеосъёмка с дрона', price: 5500 }],
          baseTotal: 11500,
          addonsTotal: 5500,
          discountAmount: 0,
          totalPrice: 17000,
          prepaymentPaid: false,
          status: 'new',
          clientName: 'Никита Орлов',
          clientPhone: '+7 (928) 774-90-12',
          clientComment: 'Маршрут на смотровую площадку',
          managerNote: '',
          createdAt: new Date(Date.now() - 3600000 * 4).toISOString()
        },
        {
          id: 'y_303',
          code: 'YT-9305',
          unitId: 'y_kater',
          unitName: 'Скоростной катер Sea Ray 270',
          startDate: addDays(0),
          endDate: addDays(1),
          guests: 5,
          addons: [{ id: 'captain', name: 'Сопровождение капитана / гида', price: 4000 }],
          baseTotal: 24000,
          addonsTotal: 4000,
          discountAmount: 0,
          totalPrice: 28000,
          prepaymentPaid: true,
          status: 'active',
          clientName: 'Ольга Романова',
          clientPhone: '+7 (911) 442-18-90',
          clientComment: 'Причал №1, посадка в 13:00',
          managerNote: 'Вышли по расписанию',
          createdAt: new Date(Date.now() - 86400000 * 2).toISOString()
        }
      ]
    }
  };
})();
