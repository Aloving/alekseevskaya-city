/**
 * Enriched cards for key civic, educational, medical, and cultural buildings of Stanitsa Alexeyevskaya:
 * - Алексеевский районный суд (b263386943) + Отдел образования (b263386942) + смежные учреждения
 * - Поликлиника (b377683195), Алексеевская ЦРБ (b377683099), Стоматология (b377683060), Роддом (b377683213)
 * - Храм Михаила Архангела (ms-church-michael) с отрывным церковно-народным календарём
 */

export interface BuildingPhoneEntry {
  readonly label: string;
  readonly phone: string;
}

export interface BuildingDepartmentEntry {
  readonly name: string;
  readonly hours?: string;
  readonly note?: string;
}

export interface RelatedInstitutionLink {
  readonly buildingId?: string;
  readonly shopId?: string;
  readonly label: string;
  readonly icon: string;
}

export interface FolkChurchCalendarEntry {
  readonly month: number; // 1..12
  readonly day: number;   // 1..31
  readonly dateLabel: string;
  readonly feast: string;
  readonly folkName: string;
  readonly proverb: string;
  readonly serviceHint: string;
  readonly isMajor?: boolean;
}

export interface EnrichedBuildingProfile {
  readonly buildingId: string;
  readonly photoUrl: string;
  readonly badge: string;
  readonly scheduleText: string;
  readonly receptionNote?: string;
  readonly phones: readonly BuildingPhoneEntry[];
  readonly email?: string;
  readonly website?: string;
  readonly description: string;
  readonly departments?: readonly BuildingDepartmentEntry[];
  readonly services: readonly string[];
  readonly relatedLinks?: readonly RelatedInstitutionLink[];
  readonly tips?: string;
  readonly isChurchCalendar?: boolean;
}

/** Folk-orthodox tear-off calendar entries styled in Don / Khopyor local traditions. */
export const CHURCH_FOLK_CALENDAR: readonly FolkChurchCalendarEntry[] = [
  {
    month: 1, day: 7, dateLabel: '7 января',
    feast: 'Рождество Христово',
    folkName: 'Святки · Коляда на Дону',
    proverb: 'На Рождество метель — пчёлы хорошо роиться будут.',
    serviceHint: 'Ночная Литургия 00:00 · Утренняя 08:30',
    isMajor: true,
  },
  {
    month: 1, day: 19, dateLabel: '19 января',
    feast: 'Крещение Господне (Богоявление)',
    folkName: 'Водокрещи на Бузулуке',
    proverb: 'Ясный и холодный день на Крещение — к сухому и жаркому лету.',
    serviceHint: 'Литургия 08:00 · Великое освящение воды',
    isMajor: true,
  },
  {
    month: 2, day: 15, dateLabel: '15 февраля',
    feast: 'Сретение Господне',
    folkName: 'Зима с весной встречаются',
    proverb: 'Какова погода на Сретение — такова и весна в степи будет.',
    serviceHint: 'Литургия 08:00 · Освящение свечей',
    isMajor: true,
  },
  {
    month: 4, day: 7, dateLabel: '7 апреля',
    feast: 'Благовещение Пресвятой Богородицы',
    folkName: 'Птица гнезда не вьёт',
    proverb: 'На Благовещение весна зиму поборола — жди первого тепла.',
    serviceHint: 'Литургия 08:00 · Вечерняя накануне 16:00',
    isMajor: true,
  },
  {
    month: 4, day: 20, dateLabel: 'Апрель (переходящий)',
    feast: 'Светлое Христово Воскресение (Пасха)',
    folkName: 'Великдень станичный',
    proverb: 'Звон пасхальный по Бузулуку — к доброму урожаю и миру в доме.',
    serviceHint: 'Крестный ход 00:00 · Освящение куличей с Сб 14:00',
    isMajor: true,
  },
  {
    month: 5, day: 22, dateLabel: '22 мая',
    feast: 'Никола Вешний',
    folkName: 'Никола Тёплый · Травный день',
    proverb: 'До Николы крепись, а с Николы — высаживай огурцы и травы собирай.',
    serviceHint: 'Литургия 08:00 · Молебен о дожде и урожае',
  },
  {
    month: 6, day: 8, dateLabel: 'Июнь (50-й день)',
    feast: 'День Святой Троицы (Пятидесятница)',
    folkName: 'Зелёные святки · Чёбр и мята',
    proverb: 'На Троицу храм и хаты украшают душистым чёбром, мятой и берёзой.',
    serviceHint: 'Литургия 08:00 · Вечерня с коленопреклонёнными молитвами',
    isMajor: true,
  },
  {
    month: 7, day: 12, dateLabel: '12 июля',
    feast: 'День святых апостолов Петра и Павла',
    folkName: 'Петров день · Макушка лета',
    proverb: 'С Петрова дня зарница хлеб зорит, а рыба на перекатах играет.',
    serviceHint: 'Литургия 08:00',
  },
  {
    month: 8, day: 2, dateLabel: '2 августа',
    feast: 'День пророка Илии',
    folkName: 'Ильин день',
    proverb: 'До Ильи мужик купается, а с Ильи с рекой Бузулук прощается.',
    serviceHint: 'Литургия 08:00 · Молебен',
  },
  {
    month: 8, day: 19, dateLabel: '19 августа',
    feast: 'Преображение Господне',
    folkName: 'Яблочный Спас',
    proverb: 'Пришёл Спас — всему часу запас: несут яблоки, мёд и степные травы.',
    serviceHint: 'Литургия 08:00 · Освящение плодов нового урожая',
    isMajor: true,
  },
  {
    month: 9, day: 21, dateLabel: '21 сентября',
    feast: 'Рождество Пресвятой Богородицы',
    folkName: 'Осенины · Малая Пречистая',
    proverb: 'Хорошая погода на Осенины — осень будет долгой и тихой.',
    serviceHint: 'Литургия 08:00',
    isMajor: true,
  },
  {
    month: 10, day: 14, dateLabel: '14 октября',
    feast: 'Покров Пресвятой Богородицы',
    folkName: 'Казачий Покров',
    proverb: 'На Покров до обеда осень, а после обеда — зимушка-зима.',
    serviceHint: 'Литургия 08:00 · Казачий молебен',
    isMajor: true,
  },
  {
    month: 11, day: 21, dateLabel: '21 ноября',
    feast: 'Собор Архистратига Михаила',
    folkName: 'Михайлов день — престольный праздник храма!',
    proverb: 'Главный престольный день нашего храма: если иней на деревьях — к снежной зиме.',
    serviceHint: 'Праздничная Литургия 08:30 · Крестный ход вокруг храма',
    isMajor: true,
  },
  {
    month: 12, day: 19, dateLabel: '19 декабря',
    feast: 'День святителя Николая Чудотворца',
    folkName: 'Никола Зимний',
    proverb: 'Хвали зиму после Николина дня — с этого дня ледостав на Цаплино крепнет.',
    serviceHint: 'Литургия 08:00 · Вечерняя накануне 16:00',
    isMajor: true,
  },
];

/** Returns today's calendar leaf index + next 3 upcoming church-folk dates relative to current date. */
export function resolveChurchCalendarState(now = new Date(), dayOffset = 0): {
  readonly currentIndex: number;
  readonly active: FolkChurchCalendarEntry;
  readonly upcoming: readonly FolkChurchCalendarEntry[];
} {
  const m = now.getMonth() + 1;
  const d = now.getDate();
  const score = m * 100 + d;
  let baseIdx = CHURCH_FOLK_CALENDAR.findIndex((e) => e.month * 100 + e.day >= score);
  if (baseIdx === -1) baseIdx = 0;
  const len = CHURCH_FOLK_CALENDAR.length;
  const currentIndex = ((baseIdx + dayOffset) % len + len) % len;
  const active = CHURCH_FOLK_CALENDAR[currentIndex];
  const upcoming: FolkChurchCalendarEntry[] = [];
  for (let i = 1; i <= 3; i++) {
    upcoming.push(CHURCH_FOLK_CALENDAR[(currentIndex + i) % len]);
  }
  return { currentIndex, active, upcoming };
}

export const ENRICHED_BUILDINGS: Readonly<Record<string, EnrichedBuildingProfile>> = {
  // Алексеевский районный суд
  b263386943: {
    buildingId: 'b263386943',
    photoUrl: 'places/shop-post.svg',
    badge: '⚖️ Правосудие · Районный суд',
    scheduleText: 'Пн–Чт 09:00–18:00 · Пт 09:00–16:45 · обед 13:00–13:45 · Сб–Вс вых.',
    receptionNote: 'Приём исковых заявлений и выдача копий решений — в приёмной граждан (каб. 1) в рабочие часы.',
    phones: [
      { label: 'Приёмная / канцелярия', phone: '+7 (84446) 3-12-46' },
      { label: 'Канцелярия (доп.)', phone: '+7 (84446) 3-10-58' },
      { label: 'Приёмная председателя', phone: '+7 (84446) 3-14-44' },
    ],
    website: 'alekseevsky.vol.sudrf.ru',
    description:
      'Алексеевский районный суд Волгоградской области. Рассмотрение гражданских, уголовных и административных дел, выдача судебных актов и архивных справок.',
    departments: [
      { name: 'Приёмная граждан и канцелярия', hours: 'Пн–Чт 09:00–17:30 · Пт до 16:15', note: 'Подача заявлений, ознакомление с делами' },
      { name: 'Архив суда', hours: 'Вт, Чт 09:30–16:00', note: 'Копии решений и исполнительные листы' },
    ],
    services: ['Гражданские дела', 'Административные дела', 'Приёмная граждан', 'Архив и справки', 'ГАС «Правосудие»'],
    relatedLinks: [
      { buildingId: 'ms-prosecutor-oktyabrskaya', label: 'Прокуратура · Мировой судья', icon: '⚖️' },
      { buildingId: 'b263924457', label: 'Нотариус', icon: '📜' },
      { shopId: 'shop-mfc', label: 'МФЦ «Мои документы»', icon: '🗂️' },
      { buildingId: 'b377681897', label: 'МО МВД «Алексеевский»', icon: '🚓' },
    ],
    tips: 'Для входа нужен паспорт. Подать обращение и проверить дату заседания можно заранее на портале ГАС «Правосудие».',
  },

  // Отдел образования администрации района
  b263386942: {
    buildingId: 'b263386942',
    photoUrl: 'places/shop-post.svg',
    badge: '🎓 Образование и опека',
    scheduleText: 'Пн–Пт 08:00–17:00 · обед 12:00–13:00 · Сб–Вс вых.',
    receptionNote: 'Приём родителей по вопросам школ, детского сада, путёвок в лагеря и опеки.',
    phones: [
      { label: 'Приёмная отдела', phone: '+7 (84446) 3-14-41' },
      { label: 'Специалисты / дошкольный сектор', phone: '+7 (84446) 3-25-82' },
    ],
    email: 'alekseev_area@vlpost.ru',
    description:
      'Отдел образования администрации Алексеевского муниципального района: запись в детский сад «Сказка» и Алексеевскую СОШ, олимпиады, школьные автобусы, органы опеки и летний отдых детей.',
    departments: [
      { name: 'Дошкольное и школьное образование', hours: 'Пн–Пт 08:00–17:00', note: 'Очередь в д/с, перевод в школу, ЕГЭ/ОГЭ' },
      { name: 'Сектор опеки и попечительства', hours: 'Вт, Чт 09:00–16:00', note: 'Справки и консультации семьям' },
    ],
    services: ['Запись в д/с «Сказка»', 'Школы района', 'Летние путёвки', 'Опека и справки', 'Школьный транспорт'],
    relatedLinks: [
      { buildingId: 'b263386937', label: 'Алексеевская СОШ', icon: '🏫' },
      { buildingId: 'b332672528', label: 'Детский сад «Сказка»', icon: '🧸' },
      { buildingId: 'b263385762', label: 'Администрация района', icon: '🏛️' },
      { buildingId: 'b263924131', label: 'ЗАГС · Библиотека · Молодёжь', icon: '🎭' },
      { buildingId: 'b263385773', label: 'Отдел соцзащиты', icon: '🤝' },
    ],
    tips: 'Здание находится рядом с Администрацией и районным судом — удобно оформить смежные справки за один визит.',
  },

  // Прокуратура · Мировой судья (смежное с судом)
  'ms-prosecutor-oktyabrskaya': {
    buildingId: 'ms-prosecutor-oktyabrskaya',
    photoUrl: 'places/shop-post.svg',
    badge: '⚖️ Прокуратура и Мировой участок',
    scheduleText: 'Пн–Чт 09:00–18:00 · Пт 09:00–16:45 · обед 13:00–13:45',
    phones: [
      { label: 'Приёмная прокуратуры', phone: '+7 (84446) 3-14-48' },
      { label: 'Судебный участок (мировой судья)', phone: '+7 (84446) 3-15-20' },
    ],
    description:
      'Прокуратура Алексеевского района и судебный участок мирового судьи: приём обращений граждан, надзор и дела подсудности мирового судьи.',
    services: ['Приём граждан', 'Мировой судья', 'Подача жалоб и заявлений'],
    relatedLinks: [
      { buildingId: 'b263386943', label: 'Алексеевский районный суд', icon: '⚖️' },
      { buildingId: 'b263924457', label: 'Нотариус', icon: '📜' },
    ],
  },

  // Поликлиника (ГБУЗ «Алексеевская ЦРБ»)
  b377683195: {
    buildingId: 'b377683195',
    photoUrl: 'places/medical-clinic.svg',
    badge: '🏥 Поликлиника · ЦРБ',
    scheduleText: 'Пн–Пт 08:00–16:00 · Запись по телефону 09:00–12:00 · Сб–Вс вых.',
    receptionNote: 'Запись к терапевтам и узким специалистам через регистратуру, Госуслуги или сайт alex-crb.ru.',
    phones: [
      { label: 'Регистратура / колл-центр', phone: '+7 (84446) 3-15-51' },
      { label: 'Стоматологическое отделение', phone: '+7 (84446) 3-18-71' },
      { label: 'Скорая помощь (круглосуточно)', phone: '103 / 112' },
    ],
    email: 'alex-crb80@mail.ru',
    website: 'alex-crb.ru',
    description:
      'Районная поликлиника ГБУЗ «Алексеевская ЦРБ»: приём терапевтов, педиатров, узких специалистов, диспансеризация, процедурный кабинет, анализы и направления на рентген.',
    departments: [
      { name: 'Терапевты и педиатрия', hours: 'Пн–Пт 08:00–15:30', note: 'По талонам и записи через Госуслуги' },
      { name: '🧪 Сдача анализов (лаборатория)', hours: 'Пн–Пт 08:00–10:00', note: 'Кровь и моча натощак по направлению' },
      { name: '🩻 Рентген и флюорография', hours: 'Пн–Пт 08:30–13:30', note: 'Корпус ЦРБ, при себе полис и паспорт' },
      { name: '🦷 Стоматология ЦРБ', hours: 'Пн–Пт 08:00–15:00', note: 'Тел. +7 (84446) 3-18-71' },
    ],
    services: ['Терапевт и педиатр', 'Сдача анализов', 'Рентген и флюорография', 'Диспансеризация', 'Запись через Госуслуги'],
    relatedLinks: [
      { buildingId: 'b377683099', label: 'Стационар ЦРБ · Рентген', icon: '🏥' },
      { buildingId: 'b377683060', label: 'Стоматология ЦРБ', icon: '🦷' },
      { shopId: 'shop-dentist-private', label: 'Стоматология (центр)', icon: '🦷' },
      { shopId: 'shop-med-lab', label: 'Сдача анализов', icon: '🧪' },
      { shopId: 'shop-pharmacy', label: 'Аптека ЦРА (рядом)', icon: '💊' },
    ],
    tips: 'Анализы лучше приходить сдавать к 08:00 утра натощак; на флюорографию очередь обычно меньше после 11:00.',
  },

  // Алексеевская ЦРБ (главный корпус / стационар + рентген)
  b377683099: {
    buildingId: 'b377683099',
    photoUrl: 'places/medical-clinic.svg',
    badge: '🏥 ЦРБ · Стационар 24/7',
    scheduleText: 'Приёмный покой и скорая: круглосуточно 24/7 · Диагностика Пн–Пт 08:00–16:00',
    phones: [
      { label: 'Регистратура / справка ЦРБ', phone: '+7 (84446) 3-15-51' },
      { label: 'Скорая медицинская помощь', phone: '103 / 112' },
    ],
    website: 'alex-crb.ru',
    description:
      'Главный корпус ГБУЗ «Алексеевская ЦРБ» (ул. Красногвардейская, 88): круглосуточный приёмный покой, терапевтическое и хирургическое отделения, рентген-кабинет и клинико-диагностическая лаборатория.',
    departments: [
      { name: '🚑 Приёмный покой', hours: 'Круглосуточно 24/7', note: 'Экстренная помощь' },
      { name: '🩻 Рентген-кабинет и УЗИ', hours: 'Пн–Пт 08:30–14:00', note: 'По направлению врача' },
      { name: '🧪 Лаборатория анализов', hours: 'Пн–Пт 08:00–10:00', note: 'Клинические и биохимические анализы' },
    ],
    services: ['Приёмный покой 24/7', 'Стационар', 'Рентген', 'УЗИ и ЭКГ', 'Анализы'],
    relatedLinks: [
      { buildingId: 'b377683195', label: 'Поликлиника', icon: '🩺' },
      { buildingId: 'b377683060', label: 'Стоматологическое отделение', icon: '🦷' },
      { buildingId: 'b377683213', label: 'Роддом', icon: '👶' },
      { shopId: 'shop-pharmacy', label: 'Аптека ЦРА', icon: '💊' },
    ],
  },

  // Стоматологическое отделение ЦРБ
  b377683060: {
    buildingId: 'b377683060',
    photoUrl: 'places/medical-clinic.svg',
    badge: '🦷 Стоматология ЦРБ (№1)',
    scheduleText: 'Пн–Пт 08:00–15:00 · Острая боль — в день обращения · Сб–Вс вых.',
    phones: [
      { label: 'Стоматологическое отделение', phone: '+7 (84446) 3-18-71' },
      { label: 'Регистратура ЦРБ', phone: '+7 (84446) 3-15-51' },
    ],
    description:
      'Государственное стоматологическое отделение при Алексеевской ЦРБ (ул. Красногвардейская, 88): лечение по полису ОМС, удаление и неотложная помощь.',
    services: ['Лечение по ОМС', 'Хирургия / удаление', 'Неотложная помощь'],
    relatedLinks: [
      { shopId: 'shop-dentist-private', label: 'Стоматология №2 (частный кабинет)', icon: '🦷' },
      { buildingId: 'b377683195', label: 'Поликлиника', icon: '🏥' },
      { shopId: 'shop-pharmacy', label: 'Аптека ЦРА', icon: '💊' },
    ],
  },

  // Храм Михаила Архангела (Note 10: время прихода + отрывной церковно-народный календарь)
  'ms-church-michael': {
    buildingId: 'ms-church-michael',
    photoUrl: 'places/church-michael.svg',
    badge: '⛪ Приходской храм · Урюпинская епархия',
    scheduleText: 'Храм открыт: ежедневно 08:00–17:00 · Вечерняя Сб 16:00/17:00 · Литургия Вс 08:00',
    receptionNote: 'Записки о здравии и упокоении, свечная лавка и беседы со священником — в часы работы храма.',
    phones: [
      { label: 'Храм / приход', phone: '+7 (84446) 3-18-85' },
      { label: 'Дежурный телефон прихода', phone: '+7 (904) 419-51-03' },
    ],
    email: 'arhmihalex@yandex.ru',
    website: 'arhmiha.cerkov.ru',
    description:
      'Храм Архистратига Божия Михаила — духовный центр станицы Алексеевской на ул. Красногвардейской, 37. Престольный праздник — 21 ноября (Михайлов день).',
    departments: [
      { name: '🕯️ Вечернее богослужение (Всенощное бдение)', hours: 'Суббота и канун праздников · 16:00 (летом 17:00)' },
      { name: '🔔 Божественная литургия и Исповедь', hours: 'Воскресенье и великие праздники · 08:00–10:30' },
      { name: '📖 Свечная лавка и требы', hours: 'Ежедневно 08:00–16:30', note: 'Крещение, венчание и панихиды по записи' },
    ],
    services: ['Богослужения Сб/Вс', 'Свечная лавка', 'Крещение и требы', 'Престольный день 21 ноя'],
    tips: 'В великие и двунадесятые праздники уточняйте точное начало службы по телефону прихода.',
    isChurchCalendar: true,
  },
};

export function findEnrichedBuilding(buildingId: string): EnrichedBuildingProfile | null {
  return ENRICHED_BUILDINGS[buildingId] ?? null;
}
