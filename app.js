(() => {
  'use strict';

  const STORE_KEY = 'schoolSchedule.v1';
  const THEME_KEY = 'schoolSchedule.theme';
  const SWIPE = { edge: 24, minDx: 70, maxMs: 700 };

  // ---------- состояние ----------
  let selectedDay = appDayOfWeek(new Date());
  let days = loadDays();
  let theme = loadTheme();
  let toastTimer = null;

  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  const tabsEl = $('tabs');
  const listEl = $('list');
  const mainEl = $('main');
  const overlay = $('overlay');
  const sheetEl = $('sheet');
  const toastEl = $('toast');

  // ---------- хранилище ----------
  function cloneDefault() {
    const out = {};
    for (let d = 1; d <= 7; d++) out[d] = (DEFAULT_SCHEDULE[d] || []).map((l) => ({ ...l }));
    return out;
  }

  function normalizeDays(src) {
    const out = {};
    for (let d = 1; d <= 7; d++) {
      const arr = Array.isArray(src[d]) ? src[d] : [];
      out[d] = arr
        .map(normalizeLesson)
        .filter((l) => l.subject && Number.isFinite(l.startMinutes) && Number.isFinite(l.endMinutes))
        .sort((a, b) => a.startMinutes - b.startMinutes);
    }
    return out;
  }

  function loadDays() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY));
      if (raw && raw.days) return normalizeDays(raw.days);
    } catch (e) { /* битые данные — покажем стандартное расписание */ }
    return cloneDefault();
  }

  function saveDays() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ version: 1, days }));
    } catch (e) {
      showToast('Не удалось сохранить данные');
    }
  }

  function loadTheme() {
    return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';
  }

  function getLessons(day) {
    return days[day] ? days[day].slice() : [];
  }

  function setDay(day, list) {
    days[day] = list.slice().sort((a, b) => a.startMinutes - b.startMinutes);
    saveDays();
  }

  // ---------- тема ----------
  function applyTheme() {
    document.documentElement.dataset.theme = theme;
    $('btnTheme').textContent = theme === 'dark' ? '☀️' : '🌙';
  }

  $('btnTheme').addEventListener('click', () => {
    theme = theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem(THEME_KEY, theme);
    applyTheme();
  });

  // ---------- вкладки дней ----------
  function buildTabs() {
    tabsEl.replaceChildren();
    DAY_SHORT.forEach((name, i) => {
      const b = el('button', 'tab', name);
      b.setAttribute('role', 'tab');
      b.dataset.day = String(i + 1);
      b.addEventListener('click', () => selectDay(i + 1));
      tabsEl.append(b);
    });
    updateTabs();
  }

  function updateTabs() {
    for (const b of tabsEl.children) {
      b.setAttribute('aria-selected', String(Number(b.dataset.day) === selectedDay));
    }
  }

  function selectDay(day) {
    if (day < 1 || day > 7 || day === selectedDay) return;
    const dir = day > selectedDay ? 1 : -1;
    selectedDay = day;
    updateTabs();
    renderLessons(dir);
  }

  // ---------- список уроков ----------
  function renderLessons(dir = 0) {
    listEl.replaceChildren();
    const lessons = getLessons(selectedDay);

    if (lessons.length === 0) {
      const empty = el('div', 'empty');
      empty.append(
        el('div', 'empty-icon', '📅'),
        el('div', 'empty-title', 'Уроков пока нет'),
        el('div', null, 'На этот день уроков пока нет. Нажми «+ Добавить урок» внизу.')
      );
      listEl.append(empty);
    } else {
      lessons.forEach((lesson, i) => listEl.append(lessonNode(lesson, i)));
    }

    listEl.classList.remove('anim-left', 'anim-right');
    if (dir) {
      void listEl.offsetWidth; // перезапуск анимации
      listEl.classList.add(dir > 0 ? 'anim-right' : 'anim-left');
    }
  }

  function lessonNode(lesson, index) {
    const item = el('button', 'lesson');
    item.append(el('div', 'lesson-icon', subjectEmoji(lesson.subject)));

    const body = el('div', 'lesson-body');
    body.append(
      el('div', 'lesson-subject', lesson.subject),
      el(
        'div',
        'lesson-time',
        `${index + 1}-й · ${formatMinutes(lesson.startMinutes)} – ${formatMinutes(lesson.endMinutes)} · ` +
          `${Math.max(0, lesson.endMinutes - lesson.startMinutes)} мин`
      )
    );
    item.append(body);

    if (lesson.room) item.append(el('div', 'pill', roomLabel(lesson.room)));
    item.addEventListener('click', () => openActions(lesson));
    return item;
  }

  // ---------- шторка ----------
  function openSheet(nodes) {
    sheetEl.replaceChildren(el('div', 'sheet-handle'), ...nodes);
    overlay.hidden = false;
  }

  function closeSheet() {
    overlay.hidden = true;
    sheetEl.replaceChildren();
  }

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeSheet();
  });

  function actionRow(icon, label, danger, onClick) {
    const b = el('button', 'action-row' + (danger ? ' danger' : ''));
    b.append(el('span', 'ico', icon), el('span', null, label));
    b.addEventListener('click', onClick);
    return b;
  }

  function openActions(lesson) {
    const title = el('h2', null, lesson.subject);
    const sub = el(
      'div',
      'sub',
      `${DAY_FULL[selectedDay - 1]} · ${formatMinutes(lesson.startMinutes)} – ${formatMinutes(lesson.endMinutes)}`
    );
    openSheet([
      title,
      sub,
      actionRow('✏️', 'Изменить', false, () => {
        closeSheet();
        openEditor(lesson);
      }),
      actionRow('🗑️', 'Удалить урок', true, () => {
        closeSheet();
        confirmDelete(lesson);
      }),
    ]);
  }

  function confirmDelete(lesson) {
    const msg = el(
      'div',
      'sub',
      `«${lesson.subject}» (${formatMinutes(lesson.startMinutes)}–${formatMinutes(lesson.endMinutes)}) пропадёт из расписания.`
    );
    const cancel = el('button', 'btn ghost', 'Отмена');
    cancel.addEventListener('click', closeSheet);
    const ok = el('button', 'btn danger', 'Удалить');
    ok.addEventListener('click', () => {
      closeSheet();
      deleteWithUndo(lesson);
    });
    openSheet([el('h2', null, 'Удалить урок?'), msg, el('div', 'btn-row', null)]);
    sheetEl.querySelector('.btn-row').append(cancel, ok);
  }

  /** Удаляет урок и даёт вернуть его кнопкой «Отменить». */
  function deleteWithUndo(lesson) {
    const day = selectedDay;
    setDay(day, getLessons(day).filter((l) => l.id !== lesson.id));
    renderLessons();
    showToast(`Урок «${lesson.subject}» удалён`, 'Отменить', () => {
      setDay(day, getLessons(day).concat(lesson));
      if (day === selectedDay) renderLessons();
    }, 5000);
  }

  // ---------- уведомления ----------
  function showToast(text, actionLabel, onAction, duration = 3000) {
    toastEl.replaceChildren(el('span', null, text));
    if (actionLabel) {
      const b = el('button', null, actionLabel);
      b.addEventListener('click', () => {
        hideToast();
        onAction && onAction();
      });
      toastEl.append(b);
    }
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, duration);
  }

  function hideToast() {
    toastEl.hidden = true;
    clearTimeout(toastTimer);
  }

  // ---------- редактор урока ----------
  function parseTime(value) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(value || '');
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  }

  function timeInput(labelText, value) {
    const wrap = el('label', 'field');
    wrap.append(el('span', 'field-label', labelText));
    const input = el('input');
    input.type = 'time';
    input.step = '60';
    input.value = formatMinutes(value);
    wrap.append(input);
    return { wrap, input };
  }

  function openEditor(editing) {
    const existing = getLessons(selectedDay);

    // Для нового урока: после последнего + перемена 10 минут, длительность 45
    const defaultStart = Math.min(
      existing.length ? Math.max(...existing.map((l) => l.endMinutes)) + 10 : 8 * 60 + 30,
      22 * 60
    );

    let startVal = editing ? editing.startMinutes : defaultStart;
    let endVal = editing ? editing.endMinutes : startVal + 45;

    // Поле предмета
    const subjField = el('label', 'field');
    subjField.append(el('span', 'field-label', 'Предмет'));
    const subjInput = el('input');
    subjInput.type = 'text';
    subjInput.autocapitalize = 'sentences';
    subjInput.value = editing ? editing.subject : '';
    subjField.append(subjInput);
    subjField.append(el('div', 'field-error', 'Введи название предмета'));

    // Быстрый выбор предмета из стандартного списка
    const chips = el('div', 'chips');
    const suggestions = [...new Set(Object.values(DEFAULT_SCHEDULE).flat().map((l) => l.subject))];
    suggestions.forEach((name) => {
      const c = el('button', 'chip', `${subjectEmoji(name)} ${name}`);
      c.type = 'button';
      c.addEventListener('click', () => {
        subjInput.value = name;
        subjField.classList.remove('error');
        subjInput.focus();
      });
      chips.append(c);
    });

    // Кабинет
    const roomField = el('label', 'field');
    roomField.append(el('span', 'field-label', 'Кабинет (необязательно)'));
    const roomInput = el('input');
    roomInput.type = 'text';
    roomInput.value = editing ? editing.room : '';
    roomField.append(roomInput);

    // Время
    const start = timeInput('Начало', startVal);
    const end = timeInput('Конец', endVal);
    start.input.addEventListener('change', () => {
      const s = parseTime(start.input.value);
      if (s == null) return;
      startVal = s;
      // как в Android: при выборе начала конец сдвигается, если он стал раньше или для нового урока
      if (!editing || endVal <= startVal) {
        endVal = Math.min(startVal + 45, 24 * 60 - 1);
        end.input.value = formatMinutes(endVal);
      }
    });
    end.input.addEventListener('change', () => {
      const e2 = parseTime(end.input.value);
      if (e2 != null) endVal = e2;
    });

    const timesRow = el('div', 'row2');
    timesRow.append(start.wrap, end.wrap);

    // Кнопки
    const cancel = el('button', 'btn ghost', 'Отмена');
    cancel.addEventListener('click', closeSheet);
    const save = el('button', 'btn primary', 'Сохранить');
    save.addEventListener('click', () => {
      const subj = subjInput.value.trim();
      const room = roomInput.value.trim();

      if (!subj) {
        subjField.classList.add('error');
        return;
      }
      subjField.classList.remove('error');

      const s = parseTime(start.input.value);
      const e2 = parseTime(end.input.value);
      if (s == null || e2 == null) {
        showToast('Укажи время начала и конца');
        return;
      }
      if (e2 <= s) {
        showToast('Конец должен быть позже начала');
        return;
      }
      const clash = existing.find(
        (l) => (!editing || l.id !== editing.id) && s < l.endMinutes && e2 > l.startMinutes
      );
      if (clash) {
        showToast(
          `Пересекается с уроком «${clash.subject}» (${formatMinutes(clash.startMinutes)}–${formatMinutes(clash.endMinutes)})`,
          null, null, 4500
        );
        return;
      }

      const saved = {
        id: editing ? editing.id : Date.now(),
        subject: subj,
        room,
        startMinutes: s,
        endMinutes: e2,
      };
      setDay(selectedDay, existing.filter((l) => !editing || l.id !== editing.id).concat(saved));
      closeSheet();
      renderLessons();
    });

    const btnRow = el('div', 'btn-row');
    btnRow.append(cancel, save);

    openSheet([
      el('h2', null, editing ? 'Изменить урок' : 'Новый урок'),
      el('div', 'sub', DAY_FULL[selectedDay - 1]),
      subjField,
      chips,
      roomField,
      timesRow,
      btnRow,
    ]);

    if (!editing) setTimeout(() => subjInput.focus(), 250);
  }

  // ---------- экспорт / импорт (для виджета на iPhone) ----------
  function exportJson() {
    const payload = JSON.stringify({ format: 'school-schedule', version: 1, days }, null, 2);
    const file = new File([payload], 'schedule.json', { type: 'application/json' });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: 'Расписание' }).catch(() => {});
      return;
    }
    const url = URL.createObjectURL(file);
    const a = el('a');
    a.href = url;
    a.download = 'schedule.json';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast('Файл schedule.json сохранён');
  }

  $('btnExport').addEventListener('click', exportJson);

  $('btnImport').addEventListener('click', () => $('fileImport').click());

  $('fileImport').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!data || typeof data.days !== 'object') throw new Error('bad format');
      if (!confirm('Заменить текущее расписание данными из файла?')) return;
      days = normalizeDays(data.days);
      saveDays();
      renderLessons();
      showToast('Расписание загружено');
    } catch (err) {
      showToast('Не удалось прочитать файл расписания');
    }
  });

  $('btnAdd').addEventListener('click', () => openEditor(null));

  // ---------- свайп влево/вправо меняет день ----------
  let sx = 0, sy = 0, st = 0, track = false;
  const appEl = $('app');

  appEl.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) { track = false; return; }
    const t = e.touches[0];
    // у краёв работает жест «назад» в Safari — не трогаем
    track = t.clientX > SWIPE.edge && t.clientX < window.innerWidth - SWIPE.edge;
    sx = t.clientX;
    sy = t.clientY;
    st = e.timeStamp;
  }, { passive: true });

  appEl.addEventListener('touchmove', (e) => {
    if (e.touches.length !== 1) track = false;
  }, { passive: true });

  appEl.addEventListener('touchend', (e) => {
    if (!track) return;
    track = false;
    const t = e.changedTouches[0];
    const dx = t.clientX - sx;
    const dy = t.clientY - sy;
    const fast = e.timeStamp - st < SWIPE.maxMs;
    if (fast && Math.abs(dx) > SWIPE.minDx && Math.abs(dx) > Math.abs(dy) * 2) {
      // палец влево → следующий день, вправо → предыдущий
      selectDay(selectedDay + (dx < 0 ? 1 : -1));
    }
  }, { passive: true });

  // ---------- запуск ----------
  applyTheme();
  buildTabs();
  renderLessons();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
