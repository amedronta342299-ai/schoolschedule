// ============================================================
// Виджет расписания для iPhone (приложение Scriptable).
// Читает schedule.json, который экспортирует веб-приложение.
//
// Установка:
// 1. Установи Scriptable из App Store.
// 2. Создай новый скрипт, вставь этот код и назови «Расписание».
// 3. На экран «Домой»: долгое нажатие → «+» → Scriptable → виджет
//    «Scriptable» (small или medium) → в настройках виджета
//    Script = «Расписание».
// 4. Экспорт расписания из веб-приложения: кнопка ⤴ → «Сохранить в Файлы»
//    → папка Scriptable. Имя файла — schedule.json.
// ============================================================

// Адрес веб-приложения. По нажатию на виджет откроется оно.
const APP_URL = 'https://amedronta342299-ai.github.io/schoolschedule/';
const FILE_NAME = 'schedule.json';

// Запасное расписание, если файл ещё не экспортирован
const BELLS = {
  1: [480, 520], 2: [530, 570], 3: [580, 620], 4: [630, 670],
  5: [690, 730], 6: [750, 790], 7: [810, 850], 8: [860, 900],
};
const FALLBACK = {
  1: [[1,'Разговоры о важном','3325'],[2,'Химия','4319'],[3,'Химия','4319'],[4,'Иностранный язык','4302, 3301'],[5,'Иностранный язык','4302, 3301'],[6,'Физкультура','Спортзал'],[7,'Русский язык','3304']],
  2: [[2,'Литература','3304'],[3,'Физика','2322'],[4,'Основы безопасности','4304'],[5,'Алгебра','4316'],[6,'Алгебра','4316'],[7,'История','2303'],[8,'Информатика','2307, 2310']],
  3: [[2,'Биология','3323'],[3,'Геометрия','4316'],[4,'Геометрия','4316'],[5,'УК','2310'],[6,'Русский язык','3304'],[7,'География','2301'],[8,'География','2301']],
  4: [[2,'Физика','2322'],[3,'Музыка','2318'],[4,'Алгебра','4316'],[5,'Литература','3304'],[6,'Биология','3323'],[7,'Физкультура','Спортзал'],[8,'Физкультура','Спортзал']],
  5: [[1,'Вероятность и статистика','4316'],[2,'Труд','2310'],[3,'Русский язык','3304'],[4,'Иностранный язык','4302, 3301'],[5,'История','2303'],[6,'История','2303']],
  6: [], 7: [],
};

const DAY_FULL = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];

// ---------- утилиты (те же, что в веб-приложении) ----------
function fmtShort(total) {
  return Math.floor(total / 60) % 24 + ':' + String(total % 60).padStart(2, '0');
}
function appDayOfWeek(date) {
  const d = date.getDay();
  return d === 0 ? 7 : d;
}
function roomLabel(room) {
  return /^\d/.test(room) ? 'каб. ' + room : room;
}
function subjectEmoji(subject) {
  const s = subject.toLowerCase();
  const has = (...p) => p.some((x) => s.includes(x));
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

// ---------- загрузка расписания ----------
function loadDays() {
  // Ищем файл сначала в iCloud Drive, потом локально (папка Scriptable)
  let source = null;
  for (const fm of [FileManager.iCloud(), FileManager.local()]) {
    try {
      const path = fm.joinPath(fm.documentsDirectory(), FILE_NAME);
      if (!fm.fileExists(path)) continue;
      if (fm.isFileDownloaded(path) === false) fm.downloadFileFromiCloud(path);
      source = JSON.parse(fm.readString(path));
      break;
    } catch (e) { source = null; }
  }

  const days = {};
  for (let d = 1; d <= 7; d++) {
    const list = source && source.days && Array.isArray(source.days[d]) ? source.days[d] : null;
    if (list) {
      days[d] = list
        .filter((l) => l.subject && Number.isFinite(l.startMinutes) && Number.isFinite(l.endMinutes))
        .map((l) => ({ ...l }));
    } else if (!source) {
      days[d] = (FALLBACK[d] || []).map(([n, subject, room]) => ({
        subject, room, startMinutes: BELLS[n][0], endMinutes: BELLS[n][1],
      }));
    } else {
      days[d] = [];
    }
    days[d].sort((a, b) => a.startMinutes - b.startMinutes);
  }
  return days;
}

// ---------- логика выбора урока (как в Android-виджете) ----------
function millisAt(now, minutes) {
  const d = new Date(now);
  d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return d;
}

function nextDayLessons(days, now) {
  for (let offset = 1; offset <= 7; offset++) {
    const c = new Date(now);
    c.setDate(c.getDate() + offset);
    const d = appDayOfWeek(c);
    if (days[d].length) {
      return { label: offset === 1 ? 'Завтра' : DAY_FULL[d - 1], lessons: days[d] };
    }
  }
  return null;
}

function buildState(days, now) {
  const curMin = now.getHours() * 60 + now.getMinutes();
  const lessons = days[appDayOfWeek(now)];
  const current = lessons.find((l) => curMin >= l.startMinutes && curMin < l.endMinutes);
  const upcoming = lessons.find((l) => l.startMinutes > curMin);

  const midnight = new Date(now);
  midnight.setDate(midnight.getDate() + 1);
  midnight.setHours(0, 0, 0, 5);

  // дата, на которую виджет должен перерисоваться
  const ticks = [midnight];
  lessons.forEach((l) => {
    if (l.startMinutes > curMin) ticks.push(millisAt(now, l.startMinutes));
    if (l.endMinutes > curMin) ticks.push(millisAt(now, l.endMinutes));
  });

  if (current) {
    return {
      label: 'СЕЙЧАС ИДЁТ',
      featured: current,
      following: lessons.filter((l) => l.startMinutes > current.startMinutes).slice(0, 3),
      countdown: { to: millisAt(now, current.endMinutes), prefix: 'ост. ' },
      refresh: ticks,
    };
  }
  if (upcoming) {
    const beforeFirst = lessons.every((l) => l.endMinutes > curMin);
    return {
      label: beforeFirst ? 'УРОКИ НАЧНУТСЯ' : 'СЛЕДУЮЩИЙ УРОК',
      featured: upcoming,
      following: lessons.filter((l) => l.startMinutes > upcoming.startMinutes).slice(0, 3),
      countdown: { to: millisAt(now, upcoming.startMinutes), prefix: 'через ' },
      refresh: ticks,
    };
  }
  const nd = nextDayLessons(days, now);
  if (nd) {
    return {
      label: 'СЛЕДУЮЩИЙ УРОК',
      featured: nd.lessons[0],
      following: nd.lessons.slice(1, 4),
      subText: nd.label,
      refresh: ticks,
    };
  }
  return { label: 'РАСПИСАНИЕ', featured: null, following: [], refresh: ticks };
}

// ---------- построение виджета ----------
const COLORS = {
  bgTop: new Color('#262628'),
  bgBottom: new Color('#0a0a0b'),
  text: new Color('#ffffff'),
  text2: new Color('#e0e0e0'),
  muted: new Color('#9e9e9e'),
  pill: new Color('#ffffff', 0.15),
  glass: new Color('#ffffff', 0.12),
};

function makeBackground() {
  const g = new LinearGradient();
  g.colors = [COLORS.bgTop, COLORS.bgBottom];
  g.locations = [0, 1];
  g.startPoint = new Point(0, 0);
  g.endPoint = new Point(1, 1);
  return g;
}

function addCountdown(stack, state) {
  const row = stack.addStack();
  const t = row.addText(state.countdown.prefix);
  t.font = Font.boldSystemFont(14);
  t.textColor = COLORS.text2;
  const d = row.addDate(state.countdown.to);
  d.font = Font.boldSystemFont(14);
  d.textColor = COLORS.text2;
  d.applyTimerStyle(); // живой обратный отсчёт, обновляется системой
}

function buildWidget(days, now, family) {
  const widget = new ListWidget();
  widget.backgroundGradient = makeBackground();
  widget.setPadding(14, 14, 14, 14);
  widget.url = APP_URL;

  const state = buildState(days, now);
  const f = state.featured;

  // ----- левая часть: текущий/следующий урок -----
  const left = widget.addStack();
  left.layoutVertically();

  const status = left.addText(state.label);
  status.font = Font.boldSystemFont(11);
  status.textColor = COLORS.muted;
  status.lineLimit = 1;

  left.addSpacer(6);

  if (f) {
    const head = left.addStack();
    head.centerAlignContent();
    head.spacing = 8;
    const icon = head.addText(subjectEmoji(f.subject));
    icon.font = Font.systemFont(24);
    const titleStack = head.addStack();
    titleStack.layoutVertically();
    const title = titleStack.addText(f.subject);
    title.font = Font.boldSystemFont(family === 'small' ? 15 : 17);
    title.textColor = COLORS.text;
    title.lineLimit = 2;
    if (f.room) {
      const room = titleStack.addText(roomLabel(f.room));
      room.font = Font.boldSystemFont(11);
      room.textColor = COLORS.text;
    }
  } else {
    const t = left.addText('📅 Расписание пусто');
    t.font = Font.boldSystemFont(15);
    t.textColor = COLORS.text;
    left.addSpacer(4);
    const hint = left.addText('Добавь уроки в приложении');
    hint.font = Font.systemFont(12);
    hint.textColor = COLORS.muted;
  }

  left.addSpacer();

  if (f) {
    const time = left.addText(`${fmtShort(f.startMinutes)} – ${fmtShort(f.endMinutes)}`);
    time.font = Font.boldSystemFont(family === 'small' ? 20 : 24);
    time.textColor = COLORS.text;
    time.lineLimit = 1;
    time.minimumScaleFactor = 0.6;

    left.addSpacer(2);
    if (state.countdown) {
      addCountdown(left, state);
    } else if (state.subText) {
      const sub = left.addText(state.subText);
      sub.font = Font.boldSystemFont(14);
      sub.textColor = COLORS.text2;
    }
  }

  // ----- правая часть: «Дальше» (только для medium) -----
  if (family !== 'small') {
    widget.addSpacer(10);
    const right = widget.addStack();
    right.layoutVertically();
    right.backgroundColor = COLORS.glass;
    right.cornerRadius = 16;
    right.setPadding(10, 10, 10, 10);

    const next = right.addText('ДАЛЬШЕ');
    next.font = Font.boldSystemFont(11);
    next.textColor = COLORS.muted;
    right.addSpacer(6);

    if (state.following.length) {
      state.following.forEach((l) => {
        const row = right.addText(`${subjectEmoji(l.subject)} ${l.subject}`);
        row.font = Font.boldSystemFont(13);
        row.textColor = COLORS.text;
        row.lineLimit = 1;
        const info = right.addText(
          fmtShort(l.startMinutes) + (l.room ? ' · ' + roomLabel(l.room) : '')
        );
        info.font = Font.systemFont(11);
        info.textColor = COLORS.muted;
        right.addSpacer(5);
      });
    } else if (f) {
      const last = right.addText('Это последний');
      last.font = Font.boldSystemFont(13);
      last.textColor = COLORS.text;
      const last2 = right.addText('урок в этот день');
      last2.font = Font.systemFont(11);
      last2.textColor = COLORS.muted;
    }
  }

  // Обновление: на ближайшую смену урока или полночь
  const nextTick = state.refresh.filter((d) => d > now).sort((a, b) => a - b)[0];
  widget.refreshAfterDate = nextTick || new Date(now.getTime() + 30 * 60 * 1000);
  return widget;
}

// ---------- запуск ----------
const now = new Date();
const days = loadDays();
const family = config.widgetFamily || 'medium';
const widget = buildWidget(days, now, family);

if (config.runsInWidget) {
  Script.setWidget(widget);
} else {
  // Предпросмотр при запуске скрипта в приложении Scriptable
  if (family === 'small') widget.presentSmall();
  else widget.presentMedium();
}
Script.complete();
