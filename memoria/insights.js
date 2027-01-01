// Calendar keys represent civil days. UTC arithmetic keeps DST out of ranges and streaks.
const iso = (d) => d.toISOString().slice(0, 10);
const todayKey = () => {
  const d = new Date();
  return iso(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())));
};
const shift = (key, days) => iso(new Date(+new Date(key) + days * 86400000));
const pad = (n) => String(n).padStart(2, "0");
const avg = (values) => values.reduce((a, b) => a + b, 0) / values.length;
const num = (n) => n.toFixed(1).replace(".", ",");
const format = (key, opts = { month: "long", year: "numeric" }) =>
  new Date(key).toLocaleDateString("ru-RU", { ...opts, timeZone: "UTC" }).replace(/ г\.$/, "");
const periods = { day: "День", week: "Неделя", month: "Месяц", year: "Год" };
const start = (key, p) => {
  if (p === "year") return key.slice(0, 4) + "-01-01";
  if (p === "month") return key.slice(0, 7) + "-01";
  if (p === "week") return shift(key, -((new Date(key).getUTCDay() + 6) % 7));
  return key;
};
function step(first, p, count = 1) {
  if (p === "day" || p === "week") return shift(first, p === "day" ? count : count * 7);
  const d = new Date(first);
  d.setUTCMonth(d.getUTCMonth() + count * (p === "year" ? 12 : 1));
  return iso(d);
}
const rangeLabel = (first, p) => {
  if (p === "month") return format(first);
  if (p === "year") return first.slice(0, 4);
  const short = (key) => format(key, { day: "numeric", month: "short", year: "numeric" });
  return short(first) + (p === "week" ? " — " + short(shift(first, 6)) : "");
};

export function dayIndex(entries) {
  const days = new Map();
  for (const e of entries) {
    if (!days.has(e.date)) days.set(e.date, { sum: 0, count: 0, important: false, activities: new Set() });
    const day = days.get(e.date);
    day.sum += e.mood;
    day.mood = day.sum / ++day.count;
    day.important ||= e.important;
    for (const id of e.activities) day.activities.add(id);
  }
  return days;
}

// A day counts once per activity, irrespective of how many check-ins it contains.
export function compareDays(days, ids) {
  const withTag = [],
    without = [];
  for (const d of days) (ids.some((id) => d.activities.has(id)) ? withTag : without).push(d.mood);
  const stable = Math.min(withTag.length, without.length) >= 3;
  return {
    count: withTag.length,
    other: without.length,
    mean: avg(withTag),
    delta: stable ? avg(withTag) - avg(without) : null,
  };
}
export function progress(index, goal, today) {
  const { activity, period, target } = goal;
  const first = start(today, period);
  const counts = new Map();
  for (const [date, d] of index) {
    if (date > today || date < goal.start || (activity && !d.activities.has(activity))) continue;
    const k = start(date, period);
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  const done = counts.get(first) || 0;
  let streak = 0,
    record = 0,
    previous;
  for (const key of [...counts.keys()].sort()) {
    if (counts.get(key) < target) continue;
    streak = previous && step(previous, period) === key ? streak + 1 : 1;
    previous = key;
    record = Math.max(streak, record);
  }
  if (previous !== first && previous !== step(first, period, -1)) streak = 0;
  return { done, streak, record, first };
}

// No user strings go through HTML parsing or CSS selectors.
function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = "i-" + cls;
  if (text !== undefined) node.textContent = text;
  return node;
}
const block = (cls) => el("div", cls);
const hint = (text) => el("p", "hint", text);
function button(cls, text, label, fn) {
  const b = el("button", cls, text);
  b.type = "button";
  b.setAttribute("aria-label", label);
  b.addEventListener("click", fn);
  return b;
}
const tint = (value) => (value ? " i-m" + Math.round(value) : "");
function pager(root, first, period, goto) {
  const nav = block("pager");
  for (const direction of [-1, 1]) {
    const next = step(first, period, direction);
    const valid = next.length === 10 && !next.startsWith("0000");
    const b = button(
      "step",
      direction < 0 ? "←" : "→",
      valid ? rangeLabel(next, period) : "Граница календаря",
      () => goto(next)
    );
    b.disabled = !valid;
    nav.append(b);
    if (direction < 0) {
      const title = el("h3", "period", rangeLabel(first, period));
      title.setAttribute("aria-live", "polite");
      nav.append(title);
    }
  }
  root.append(nav);
}

function calendar(root, index, db, openDay, today) {
  const body = block("calendar");
  const controls = block("toolbar");
  const jump = el("input", "jump");
  jump.type = "month";
  jump.min = "1000-01";
  jump.max = "9999-12";
  jump.setAttribute("aria-label", "Перейти к месяцу");
  jump.onchange = () => {
    if (/^\d{4}-(0[1-9]|1[012])$/.test(jump.value) && jump.validity.valid) draw(jump.value + "-01");
  };
  controls.append(
    jump,
    button("today", "Сегодня", "Текущий месяц", () => draw(start(today, "month")))
  );
  root.append(controls, body);

  function draw(first, focus) {
    body.replaceChildren();
    jump.value = first.slice(0, 7);
    const month = block("month");
    const year = block("year");
    const base = first.slice(0, 4);
    pager(month, first, "month", (next) => draw(next, next > first ? 1 : 0));
    const grid = block("grid");
    for (const weekday of ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"])
      grid.append(el("span", "weekday", weekday));
    for (let i = 0; i < (new Date(first).getUTCDay() + 6) % 7; i++) grid.append(block("offset"));
    for (let i = 0; i < 31; i++) {
      const key = shift(first, i);
      if (!key.startsWith(first.slice(0, 7))) break;
      const d = index.get(key);
      const label =
        format(key, { month: "long", day: "numeric" }) +
        (d ? " · записей " + d.count + " · среднее " + num(d.mood) : " · без записей");
      const b = button("day", i + 1, label + (d?.important ? " · важный день" : ""), () => openDay(key));
      if (key > today && !d) b.disabled = true;
      if (key === today) b.setAttribute("aria-current", "date");
      if (d) {
        b.append(el("span", "stripe" + tint(d.mood)));
        if (d.important) b.append(el("span", "star", "★"));
      }
      grid.append(b);
    }
    month.append(grid, hint("★ Важный день. Выберите дату, чтобы открыть записи за день."));
    year.append(
      el("h3", null, "Год в пикселях · " + base),
      hint("Слева направо — дни месяца. Цвет показывает среднее за день, округлённое до уровня настроения.")
    );
    const pixels = block("pixels");
    for (let m = 1; m <= 12; m++) {
      const key = base + "-" + pad(m) + "-01";
      const row = button("pixels-row", "", format(key), () => {
        draw(key, 0);
        body.scrollIntoView({ block: "nearest" });
      });
      row.append(el("span", null, format(key, { month: "short" }).replace(".", "")));
      let count = 0;
      for (let i = 0; i < 31; i++) {
        const date = shift(key, i);
        if (!date.startsWith(key.slice(0, 7))) break;
        const d = index.get(date);
        if (d) count++;
        const cell = el("span", "pixel" + tint(d?.mood));
        cell.title = date + (d ? " · " + num(d.mood) : "");
        row.append(cell);
      }
      row.setAttribute("aria-label", format(key) + ", дней с записями " + count);
      if (key === first) row.setAttribute("aria-current", "true");
      pixels.append(row);
    }
    const legend = block("legend");
    db.moods.forEach((m, i) => {
      const item = el("span", null, m.name);
      item.prepend(el("span", "key" + tint(i + 1)));
      legend.append(item);
    });
    year.append(pixels, legend);
    body.append(month, year);
    if (focus !== undefined) month.querySelectorAll("button")[focus].focus({ preventScroll: true });
  }
  draw(start(today, "month"));
}

function metric(title, value) {
  const cell = block("metric");
  cell.append(el("b", null, value), el("span", null, title));
  return cell;
}
function stats(root, index, db, today) {
  const controls = block("tabs");
  const body = block("stats");
  let view = "week",
    anchor = today;
  for (const p of ["week", "month", "year"]) {
    const b = button("tab", periods[p], periods[p], () => {
      view = p;
      draw();
    });
    b.dataset.period = p;
    controls.append(b);
  }
  root.append(controls, body);
  function draw(focus) {
    body.replaceChildren();
    for (const tab of controls.children)
      tab.setAttribute("aria-pressed", String(tab.dataset.period === view));
    const first = start(anchor, view);
    const end = step(first, view);
    pager(body, first, view, (next) => {
      anchor = next === start(today, view) ? today : next;
      draw(next > first ? 1 : 0);
    });
    if (focus !== undefined) body.querySelectorAll("button")[focus].focus({ preventScroll: true });
    const pairs = [...index].filter(([date]) => date >= first && (end.length > 10 || date < end));
    const days = pairs.map(([, d]) => d);
    if (!days.length) {
      body.append(hint("В этом периоде пока нет записей."));
      return;
    }
    const strip = block("metrics");
    strip.append(
      metric("Среднее из 5", num(avg(days.map((d) => d.mood)))),
      metric("Дней", days.length),
      metric(
        "Записей",
        days.reduce((n, d) => n + d.count, 0)
      )
    );
    const chart = block("chart");
    const unit = view === "year" ? "month" : "day";
    for (let i = 0; i < 31; i++) {
      const k = step(first, unit, i);
      if (k === end) break;
      const bucket = pairs.filter(([date]) => start(date, unit) === k).map(([, d]) => d.mood);
      const val = bucket.length ? avg(bucket) : 0;
      const col = block("bar" + tint(val));
      const small =
        view === "month"
          ? i % 5 === 0
            ? i + 1
            : ""
          : view === "week"
            ? format(k, { weekday: "short" })
            : i + 1;
      const label = rangeLabel(k, unit) + (val ? " · " + num(val) : " · без записей");
      col.setAttribute("role", "img");
      col.setAttribute("aria-label", label);
      col.title = label;
      const fill = block("fill");
      fill.style.height = val * 20 + "%";
      col.append(fill, el("span", null, small));
      chart.append(col);
    }
    body.append(
      strip,
      chart,
      hint(
        "Среднее по " +
          (unit === "month" ? "месяцам" : "дням") +
          ". Каждому отмеченному дню дан одинаковый вес. Пустые дни исключены."
      )
    );
    const distribution = block("dist");
    db.moods.forEach((m, i) => {
      const item = el("span", null, m.name);
      item.prepend(el("span", "key" + tint(i + 1)));
      const n = days.filter((d) => Math.round(d.mood) === i + 1).length;
      distribution.append(item, el("b", null, n));
    });
    body.append(
      el("h3", null, "Дни по настроению"),
      distribution,
      el("h3", null, "Связи с занятиями"),
      hint(
        "Сравнение средних оценок в дни с отметкой и без неё. Разница видна от трёх дней в каждой группе. Совпадение не доказывает причинную связь."
      )
    );
    const groups = new Map();
    for (const a of db.activities) {
      if (!groups.has(a.group)) groups.set(a.group, []);
      groups.get(a.group).push(a);
    }
    function row(name, ids, group) {
      const s = compareDays(days, ids);
      if (!s.count) return false;
      const line = block(group ? "group" : "activity");
      const delta =
        s.delta === null
          ? "Мало данных"
          : (s.delta >= 0.05 ? "+" : "") + num(Math.abs(s.delta) < 0.05 ? 0 : s.delta);
      line.append(
        el("strong", null, name),
        el("b", null, delta),
        hint("Дней с отметкой " + s.count + " · среднее " + num(s.mean) + " · без отметки " + s.other)
      );
      body.append(line);
      return true;
    }
    let any = false;
    for (const [group, items] of groups) {
      if (
        !row(
          group,
          items.map((a) => a.id),
          true
        )
      )
        continue;
      any = true;
      for (const a of items) row(a.icon + " " + a.name, [a.id], false);
    }
    if (!any) body.append(hint("Отметьте занятие в записи, чтобы увидеть его здесь."));
  }
  draw();
}

function select(options) {
  const box = el("select");
  for (const [key, text] of options) box.add(new Option(text, key));
  return box;
}
function field(name, input) {
  const label = el("label", "field", name);
  label.append(input);
  return label;
}
function goals(root, index, db, today, save, notify) {
  const journal = progress(index, { period: "day", target: 1, start: "0001-01-01" }, today);
  const metrics = block("metrics");
  metrics.append(
    metric("Дней подряд", journal.streak),
    metric("Рекорд", journal.record),
    metric("Целей", db.goals.length)
  );
  root.append(
    metrics,
    hint(
      "Серия продолжается, пока не закончился текущий период. Несколько отметок за день считаются один раз."
    )
  );
  const periodsText = { day: "дней", week: "недель", month: "месяцев" };
  let reached = false;
  for (const goal of db.goals) {
    const a = db.activities.find((a) => a.id === goal.activity);
    const { done, streak, record, first } = progress(index, goal, today);
    reached ||= record > 0;
    const card = block("goal");
    const name = a ? a.icon + " " + a.name : "Занятие удалено";
    const meter = el("progress");
    meter.max = goal.target;
    meter.value = Math.min(goal.target, done);
    meter.setAttribute("aria-label", name);
    const remove = button("remove", "Убрать цель", "Убрать цель «" + name + "»", async () => {
      if (!confirm("Убрать цель «" + name + "»? Записи сохранятся.")) return;
      remove.disabled = true;
      try {
        await save({ ...db, goals: db.goals.filter((g) => g.id !== goal.id) });
      } finally {
        remove.disabled = false;
      }
    });
    const dates = rangeLabel(first, goal.period);
    card.append(
      hint(periods[goal.period] + " · " + dates),
      el("h3", null, name),
      meter,
      el(
        "strong",
        null,
        (done >= goal.target ? "✓ Цель достигнута · " : "") + "дней " + done + " / " + goal.target
      ),
      hint(
        "Серия (" +
          periodsText[goal.period] +
          ") " +
          streak +
          " · рекорд " +
          record +
          " · с " +
          rangeLabel(goal.start, "day")
      ),
      remove
    );
    root.append(card);
  }
  root.append(el("h3", null, "Новая цель"));
  if (db.activities.length) {
    const form = el("form", "form");
    const activity = select(db.activities.map((a) => [a.id, a.icon + " " + a.name + " · " + a.group]));
    const period = select(["day", "week", "month"].map((p) => [p, periods[p]]));
    const target = select([]);
    period.onchange = () => {
      const limit = { day: 1, week: 7, month: 28 }[period.value];
      target.replaceChildren();
      for (let n = 1; n <= limit; n++) target.add(new Option(n, n));
    };
    period.onchange();
    const add = el("button", "add", "Добавить цель");
    add.type = "submit";
    form.append(field("Занятие", activity), field("Период", period), field("Сколько дней", target), add);
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (add.disabled) return;
      if (db.goals.some((g) => g.activity === activity.value && g.period === period.value)) {
        notify("Для этого занятия уже есть цель на выбранный период.");
        return;
      }
      const goal = {
        id: crypto.randomUUID(),
        activity: activity.value,
        period: period.value,
        target: Number(target.value),
        start: todayKey(),
      };
      add.disabled = true;
      try {
        if (await save({ ...db, goals: [...db.goals, goal] })) notify("Цель добавлена");
      } finally {
        add.disabled = false;
      }
    };
    root.append(
      form,
      hint(
        "Отмечайте занятие в записях. Отсчёт с сегодняшнего дня. Неделя начинается в понедельник, месяц — первого числа."
      )
    );
  } else root.append(hint("Сначала добавьте занятие."));
  const list = block("awards");
  for (const [name, earned] of [
    ["Первая запись", index.size > 0],
    ["Семь дней подряд", journal.record >= 7],
    ["Тридцать дней подряд", journal.record >= 30],
    ["Выполнена одна из текущих целей", reached],
  ]) {
    list.append(el("span", null, name), el("span", null, earned ? "✓ Есть" : "Впереди"));
  }
  root.append(el("h3", null, "Достижения"), list);
}

export function insights(root, page, db, { save, openDay, notify }) {
  const pane = block("pane");
  pane.append(el("h2", null, { calendar: "Календарь", stats: "Статистика", goals: "Цели и привычки" }[page]));
  root.append(pane);
  const index = dayIndex(db.entries);
  const today = todayKey();
  if (page === "calendar") calendar(pane, index, db, openDay, today);
  if (page === "stats") stats(pane, index, db, today);
  if (page === "goals") goals(pane, index, db, today, save, notify);
}
