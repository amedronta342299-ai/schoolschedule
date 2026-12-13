// Общие данные и утилиты. Логика перенесена из Android-версии (DefaultSchedule.kt, Lesson.kt).

// номер урока -> [начало, конец] в минутах от полуночи
const BELLS = {
  1: [480, 520],   // 8:00–8:40
  2: [530, 570],   // 8:50–9:30
  3: [580, 620],   // 9:40–10:20
  4: [630, 670],   // 10:30–11:10
  5: [690, 730],   // 11:30–12:10
  6: [750, 790],   // 12:30–13:10
  7: [810, 850],   // 13:30–14:10
  8: [860, 900],   // 14:20–15:00
};

function makeLesson(day, n, subject, room) {
  const [startMinutes, endMinutes] = BELLS[n];
  return { id: day * 100 + n, subject, room, startMinutes, endMinutes };
}

// Расписание 8Г, загружается при первом запуске. Потом всё правится в приложении.
const DEFAULT_SCHEDULE = {
  1: [
    makeLesson(1, 1, 'Разговоры о важном', '3325'),
    makeLesson(1, 2, 'Химия', '4319'),
    makeLesson(1, 3, 'Химия', '4319'),
    makeLesson(1, 4, 'Иностранный язык', '4302, 3301'),
    makeLesson(1, 5, 'Иностранный язык', '4302, 3301'),
    makeLesson(1, 6, 'Физкультура', 'Спортзал'),
    makeLesson(1, 7, 'Русский язык', '3304'),
  ],
  2: [
    makeLesson(2, 2, 'Литература', '3304'),
    makeLesson(2, 3, 'Физика', '2322'),
    makeLesson(2, 4, 'Основы безопасности', '4304'),
    makeLesson(2, 5, 'Алгебра', '4316'),
    makeLesson(2, 6, 'Алгебра', '4316'),
    makeLesson(2, 7, 'История', '2303'),
    makeLesson(2, 8, 'Информатика', '2307, 2310'),
  ],
  3: [
    makeLesson(3, 2, 'Биология', '3323'),
    makeLesson(3, 3, 'Геометрия', '4316'),
    makeLesson(3, 4, 'Геометрия', '4316'),
    makeLesson(3, 5, 'УК', '2310'),
    makeLesson(3, 6, 'Русский язык', '3304'),
    makeLesson(3, 7, 'География', '2301'),
    makeLesson(3, 8, 'География', '2301'),
  ],
  4: [
    makeLesson(4, 2, 'Физика', '2322'),
    makeLesson(4, 3, 'Музыка', '2318'),
    makeLesson(4, 4, 'Алгебра', '4316'),
    makeLesson(4, 5, 'Литература', '3304'),
    makeLesson(4, 6, 'Биология', '3323'),
    makeLesson(4, 7, 'Физкультура', 'Спортзал'),
    makeLesson(4, 8, 'Физкультура', 'Спортзал'),
  ],
  5: [
    makeLesson(5, 1, 'Вероятность и статистика', '4316'),
    makeLesson(5, 2, 'Труд', '2310'),
    makeLesson(5, 3, 'Русский язык', '3304'),
    makeLesson(5, 4, 'Иностранный язык', '4302, 3301'),
    makeLesson(5, 5, 'История', '2303'),
    makeLesson(5, 6, 'История', '2303'),
  ],
  6: [],
  7: [],
};

// Дни: 1 = Пн ... 7 = Вс
const DAY_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const DAY_FULL = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];

/** 510 -> "08:30" */
function formatMinutes(total) {
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}

/** 510 -> "8:30" (без ведущего нуля, как в виджете) */
function shortTime(total) {
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return h + ':' + String(m).padStart(2, '0');
}

/** День недели по JS Date в нашем формате: 1 = Пн ... 7 = Вс */
function appDayOfWeek(date) {
  const d = date.getDay(); // 0 = Вс
  return d === 0 ? 7 : d;
}

/** «каб. 304» для номеров, «Спортзал» и т. п. — как есть */
function roomLabel(room) {
  return /^\d/.test(room) ? 'каб. ' + room : room;
}

/** Значок предмета подбирается по названию */
function subjectEmoji(subject) {
  const s = subject.toLowerCase();
  const has = (...parts) => parts.some((p) => s.includes(p));
  if (has('алгебр')) return '➗';
  if (has('геометр')) return '📐';
  if (has('вероятн', 'статист')) return '🎲';
  if (has('физкульт', 'физическая культ', 'модули')) return '🏃';
  if (has('физик')) return '⚛️';
  if (has('хими')) return '🧪';
  if (has('биолог')) return '🧬';
  if (has('истор')) return '🏛️';
  if (has('географ')) return '🌍';
  if (has('литератур')) return '📖';
  if (has('русск')) return '✍️';
  if (has('иностр', 'англ')) return '🌐';
  if (has('информат') || s === 'ук') return '💻';
  if (has('музык')) return '🎵';
  if (has('труд', 'технолог')) return '🔧';
  if (has('безопасн', 'обзр', 'обж')) return '🦺';
  if (s === 'изо' || has('рисован')) return '🎨';
  if (has('разговор')) return '💬';
  return '📚';
}

/** Нормализует урок из JSON (защита от кривых данных) */
function normalizeLesson(o) {
  return {
    id: Number(o.id),
    subject: String(o.subject ?? '').trim(),
    room: String(o.room ?? '').trim(),
    startMinutes: Number(o.startMinutes),
    endMinutes: Number(o.endMinutes),
  };
}
