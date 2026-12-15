// Standalone Yacht, Boat & Offroad/ATV Rental Platform Dataset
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
      siteTitle: 'Бронирование яхт, катеров и проката техники',
      siteSubtitle: 'Выберите даты — система покажет свободные суда, багги и квадроциклы, посчитает стоимость и закрепит слот в расписании',
      unitWord: 'день',
      unitWordPlural: 'дней',
      guestLabel: 'Участников',
      checkinLabel: 'Дата начала',
      checkoutLabel: 'Дата окончания',
      checkinRules: 'Посадка на причале или старт маршрута за 15 минут до времени выхода. Инструктаж и экипировка включены.',
      categories: [
        { id: 'all', label: 'Весь флот и парк' },
        { id: 'yacht', label: 'Моторные яхты' },
        { id: 'boat', label: 'Скоростные катера' },
        { id: 'atv', label: 'Квадроциклы / Багги' }
      ],
      addons: [
        { id: 'captain', name: 'Сопровождение капитана / гида', desc: 'Построит лучший маршрут по бухтам, каналам или горам', price: 4000 },
        { id: 'photo', name: 'Фото и видеосъёмка с дрона', desc: 'Готовый ролик и исходники на следующий день', price: 5500 },
        { id: 'catering', name: 'Фуршет и фрукты на борт', desc: 'Свежие закуски и прохладительные напитки на компанию', price: 6500 },
        { id: 'equip', name: 'Дополнительная экипировка / снасти', desc: 'Снасти для рыбалки или полные защитные комплекты', price: 2000 }
      ],
      units: [
        {
          id: 'y_azimut',
          name: 'Моторная яхта Azimut 42 Fly',
          category: 'yacht',
          categoryLabel: 'Моторная яхта',
          capacity: 10,
          pricePerUnit: 48000,
          areaInfo: '13 м • 2 каюты • флайбридж • до 10 гостей',
          accent: '#0369a1',
          features: ['Флайбридж с диванами', 'Аудиосистема', 'Камбуз и холодильник', 'Снасти для рыбалки'],
          description: 'Просторная итальянская яхта с верхней палубой для морских прогулок, закатов, праздников и корпоративов.',
          active: true
        },
        {
          id: 'y_princess',
          name: 'Яхта Princess 50 VIP',
          category: 'yacht',
          categoryLabel: 'Премиум яхта',
          capacity: 12,
          pricePerUnit: 69000,
          areaInfo: '15.5 м • 3 каюты • лаунж-зона • до 12 гостей',
          accent: '#0c4a6e',
          features: ['Большая корма', 'Кондиционер в каютах', 'Музыка Bluetooth', 'Тент от солнца'],
          description: 'Флагманская яхта для компаний до 12 человек. Комфортный выход в открытое море и тихие бухты.',
          active: true
        },
        {
          id: 'y_kater',
          name: 'Скоростной катер Sea Ray 270',
          category: 'boat',
          categoryLabel: 'Скоростной катер',
          capacity: 7,
          pricePerUnit: 24000,
          areaInfo: '8.5 м • до 7 гостей • быстрый выход',
          accent: '#0284c7',
          features: ['До 7 гостей', 'Тент от солнца и дождя', 'Столик на палубе', 'Пледы на борту'],
          description: 'Манёвренный катер для прогулок по рекам, каналам, островам или быстрого выхода на закат.',
          active: true
        },
        {
          id: 'y_buggy',
          name: 'Багги BRP Maverick X3 Turbo',
          category: 'atv',
          categoryLabel: 'Багги тур',
          capacity: 2,
          pricePerUnit: 18500,
          areaInfo: '195 л.с. • 2 места • экипировка + шлемы',
          accent: '#1e293b',
          features: ['Полная экипировка', 'Горный / лесной маршрут', 'Инструктаж', 'Чай на привале'],
          description: 'Мощный спортивный багги с каркасом безопасности для маршрутов по горным тропам и лесу.',
          active: true
        },
        {
          id: 'y_quad',
          name: 'Квадроцикл CFMOTO CFORCE 1000',
          category: 'atv',
          categoryLabel: 'Квадроцикл',
          capacity: 2,
          pricePerUnit: 11500,
          areaInfo: '1000 куб. см • полный привод • 2 места',
          accent: '#334155',
          features: ['Полный привод 4x4', 'Подогрев ручек', 'Шлемы и защита', 'Сопровождение гида'],
          description: 'Надёжный двухместный квадроцикл для семейных и экстремальных маршрутов круглый год.',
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
          clientComment: 'Выход на закат в 17:00, день рождения',
          managerNote: 'Капитан назначен, предоплата 15 000 ₽ получена',
          createdAt: new Date(Date.now() - 86400000).toISOString()
        },
        {
          id: 'y_302',
          code: 'YT-9188',
          unitId: 'y_buggy',
          unitName: 'Багги BRP Maverick X3 Turbo',
          startDate: addDays(2),
          endDate: addDays(3),
          guests: 2,
          addons: [{ id: 'photo', name: 'Фото и видеосъёмка с дрона', price: 5500 }],
          baseTotal: 18500,
          addonsTotal: 5500,
          discountAmount: 0,
          totalPrice: 24000,
          prepaymentPaid: false,
          status: 'new',
          clientName: 'Никита Орлов',
          clientPhone: '+7 (928) 774-90-12',
          clientComment: 'Хотим маршрут на смотровую площадку',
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
