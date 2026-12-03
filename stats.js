const $ = (selector) => document.querySelector(selector);
const percent = (right, wrong) => Math.round((100 * right) / (right + wrong));

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function link(text, href) {
  const a = el("a", "button", text);
  a.href = href;
  return a;
}

// A labelled bar for one topic. Pressing it starts ten questions on that topic.
function meter(deck, share, value) {
  const a = el("a", "meter");
  a.href = "./#topic-" + deck.id;
  a.style.setProperty("--own", deck.colour);
  a.style.setProperty("--share", share);
  a.append(el("span", "name", deck.name), el("span", "value", value), el("span", "track"));
  return a;
}

// A table holding the same numbers as a chart.
function table(heads, rows) {
  const details = el("details");
  details.append(el("summary", "", "Show as a table"));
  const t = el("table");
  const line = (cells, tag) => {
    const tr = el("tr");
    tr.append(...cells.map((c) => el(tag, "", c)));
    return tr;
  };
  const head = el("thead");
  head.append(line(heads, "th"));
  const body = el("tbody");
  body.append(...rows.map((r) => line(r, "td")));
  t.append(head, body);
  details.append(t);
  return details;
}

// Lets a pointer, a tap or the arrow keys pick out one mark in a chart.
function readable(plot, count, show) {
  let at = -1;
  const pick = (i) => {
    at = i;
    [...plot.querySelectorAll(".slot")].forEach((s, n) => s.classList.toggle("on", n === i));
    show(i);
  };
  plot.tabIndex = 0;
  const under = (e) => {
    const box = plot.querySelector(".slots").getBoundingClientRect();
    pick(Math.max(0, Math.min(count - 1, Math.floor(((e.clientX - box.left) / box.width) * count))));
  };
  plot.addEventListener("pointermove", under);
  plot.addEventListener("pointerdown", under);
  plot.addEventListener("pointerleave", (e) => e.pointerType === "mouse" && pick(-1));
  plot.addEventListener("blur", () => pick(-1));
  plot.addEventListener("keydown", (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    pick(at < 0 ? count - 1 : Math.max(0, Math.min(count - 1, at + step)));
  });
}

/* Cards you know */

$("#known").textContent = known.size ? knownIn("all").toLocaleString("en-GB") : "0";
$("#known-of").textContent = `of ${CARDS.length} cards`;
$("#topics").append(
  ...DECKS.map((deck) => meter(deck, knownIn(deck.id) / deck.cards.length, `${knownIn(deck.id)} of ${deck.cards.length}`))
);

/* Practice, for the chosen period */

const SERIES = [["right", "Right"], ["wrong", "Wrong"], ["cards", "Flashcards"]];
const blank = () => ({ right: 0, wrong: 0, cards: 0 });
const sum = (keys) =>
  keys.reduce((t, k) => {
    const d = progress.days[k];
    if (d) for (const [s] of SERIES) t[s] += d[s];
    return t;
  }, blank());

// The bars: one a day, or one a week or month when looking at all time.
function bars(range, keys) {
  if (range !== "all" || keys.length <= 31) {
    return keys.map((k) => ({
      name: dateOf(k).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }),
      tick: keys.length <= 7 ? dateOf(k).toLocaleDateString("en-GB", { weekday: "short" }) : shortDate(k),
      ...sum([k]),
    }));
  }
  const byWeek = keys.length <= 26 * 7;
  const groups = new Map();
  for (const k of keys) {
    const d = dateOf(k);
    if (byWeek) d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    else d.setDate(1);
    const g = dayKey(d);
    groups.set(g, [...(groups.get(g) || []), k]);
  }
  return [...groups].map(([g, days]) => ({
    name: byWeek ? `Week from ${shortDate(g)}` : dateOf(g).toLocaleDateString("en-GB", { month: "long", year: "numeric" }),
    tick: byWeek ? shortDate(g) : dateOf(g).toLocaleDateString("en-GB", { month: "short" }),
    ...sum(days),
  }));
}

function ceiling(n) {
  for (let unit = 10; ; unit *= 10) for (const m of [1, 2, 4, 6, 8]) if (n <= unit * m) return unit * m;
}

function drawDays(list, title, total) {
  const chart = $("#days");
  const top = ceiling(Math.max(...list.map((b) => b.right + b.wrong + b.cards)));
  const readout = el("div", "readout");
  const when = el("p", "");
  const keys = el("ul", "legend");
  readout.setAttribute("aria-live", "polite");
  const numbers = {};
  for (const [s, name] of SERIES) {
    const li = el("li", s);
    numbers[s] = el("b");
    li.append(numbers[s], " " + name);
    keys.append(li);
  }
  readout.append(when, keys);
  const show = (i) => {
    const b = i < 0 ? { name: title, ...total } : list[i];
    when.textContent = b.name;
    for (const [s] of SERIES) numbers[s].textContent = b[s].toLocaleString("en-GB");
  };

  const plot = el("div", "plot");
  plot.setAttribute("role", "group");
  plot.setAttribute("aria-label", "Answers over time. Use the left and right arrow keys to read each bar.");
  for (const n of [0, top / 2, top]) {
    const g = el("span", "line", n.toLocaleString("en-GB"));
    g.style.bottom = (100 * n) / top + "%";
    plot.append(g);
  }
  const slots = el("div", "slots");
  const every = Math.ceil(list.length / (innerWidth < 600 ? 4 : 8));
  list.forEach((b, i) => {
    const slot = el("div", "slot");
    const stack = el("div", "stack");
    for (const [s] of [...SERIES].reverse()) {
      if (!b[s]) continue;
      const part = el("span", s);
      part.style.height = (100 * b[s]) / top + "%";
      stack.append(part);
    }
    slot.append(stack);
    if (list.length <= 7 || (list.length - 1 - i) % every === 0) slot.append(el("small", "", b.tick));
    slots.append(slot);
  });
  plot.append(slots);
  readable(plot, list.length, show);
  show(-1);
  chart.replaceChildren(readout, plot, table(["When", ...SERIES.map(([, n]) => n)], list.map((b) => [b.name, b.right, b.wrong, b.cards])));
}

function drawPractice() {
  const range = document.querySelector("[name=range]:checked").value;
  const first = Object.keys(progress.days).sort()[0];
  const span = range !== "all" ? +range : first ? Math.max(7, Math.round((dateOf(dayKey()) - dateOf(first)) / 864e5) + 1) : 7;
  const keys = Array.from({ length: span }, (_, i) => daysAgo(span - 1 - i));
  const total = sum(keys);
  const answered = total.right + total.wrong;

  const tiles = [
    ["Right answers", answered ? percent(total.right, total.wrong) + "%" : "–"],
    ["Questions answered", answered.toLocaleString("en-GB")],
    ["Days practised", keys.filter(dayTotal).length],
    range === "all" ? ["Most days in a row", bestStreak()] : ["Days in a row now", streak()],
  ];
  $("#tiles").replaceChildren(
    ...tiles.map(([name, value]) => {
      const div = el("div");
      div.append(el("dt", "", name), el("dd", "", value));
      return div;
    })
  );

  if (answered + total.cards) drawDays(bars(range, keys), range === "all" ? "All time" : `Last ${range} days`, total);
  else $("#days").replaceChildren(el("p", "none", first ? "No practice in this period." : "Play a round and your answers will show here."));

  // Weakest topic first.
  const rows = DECKS.map((deck) => {
    const [right, wrong] = keys.reduce(
      (t, k) => {
        const n = progress.days[k]?.topics[deck.id];
        return n ? [t[0] + n[0], t[1] + n[1]] : t;
      },
      [0, 0]
    );
    return { deck, right, wrong };
  }).filter((r) => r.right + r.wrong);
  rows.sort((a, b) => a.right / (a.right + a.wrong) - b.right / (b.right + b.wrong));
  $("#accuracy").replaceChildren(
    ...(rows.length
      ? rows.map((r) => meter(r.deck, r.right / (r.right + r.wrong), `${percent(r.right, r.wrong)}% of ${r.right + r.wrong}`))
      : [el("p", "none", "No quiz answers in this period.")])
  );
}

const range = store.read("range", "7");
(document.querySelector(`[name=range][value="${range}"]`) || document.querySelector("[name=range]")).checked = true;
document.querySelectorAll("[name=range]").forEach((r) =>
  r.addEventListener("change", () => {
    store.write("range", r.value);
    drawPractice();
  })
);

/* Practice tests */

function drawTests() {
  const chart = $("#tests");
  if (!progress.tests.length) {
    const none = el("p", "none", "You haven’t taken a practice test yet. Your scores will show here against the pass mark.");
    return chart.replaceChildren(none, link("Go to the practice test", "./"));
  }
  const list = progress.tests.slice(-20);
  const average = progress.tests.reduce((t, x) => t + x.score, 0) / progress.tests.length;
  const readout = el("p", "readout");
  readout.setAttribute("aria-live", "polite");
  const line = (t) => `${shortDate(t.day)}: ${t.score} out of ${TEST.questions}, ${t.score >= TEST.pass ? "a pass" : "not a pass"}, in ${plural(Math.max(1, Math.round(t.seconds / 60)), "minute")}`;
  const show = (i) =>
    (readout.textContent = i < 0
      ? `${passes()} passed out of ${plural(progress.tests.length, "test")}. Average score ${average.toFixed(1).replace(".0", "")} out of ${TEST.questions}.`
      : line(list[i]));

  const plot = el("div", "plot dots");
  plot.setAttribute("role", "group");
  plot.setAttribute("aria-label", "Practice test scores. Use the left and right arrow keys to read each one.");
  for (const n of [0, 6, 12, 18, 24]) {
    const g = el("span", "line" + (n === TEST.pass ? " pass" : ""), n);
    g.style.bottom = (100 * n) / TEST.questions + "%";
    plot.append(g);
  }
  const slots = el("div", "slots");
  list.forEach((t) => {
    const slot = el("div", "slot");
    const dot = el("span", "dot" + (t.score >= TEST.pass ? " passed" : ""));
    dot.style.bottom = (100 * t.score) / TEST.questions + "%";
    slot.append(dot);
    slots.append(slot);
  });
  plot.append(slots);
  readable(plot, list.length, show);
  show(-1);
  const legend = el("p", "dotkey");
  legend.append(el("span", "dot passed"), "Passed", el("span", "dot"), "Not passed", el("span", "rule"), `Pass mark, ${TEST.pass}`);
  chart.replaceChildren(
    readout, plot, legend,
    table(["Date", "Score", "Result", "Minutes"], [...progress.tests].reverse().map((t) => [shortDate(t.day), t.score, t.score >= TEST.pass ? "Pass" : "Not a pass", Math.max(1, Math.round(t.seconds / 60))]))
  );
}

/* Questions you miss most */

function drawMissed() {
  const list = missed();
  const box = $("#missed");
  if (!list.length) return box.replaceChildren(el("p", "none", "Questions you get wrong are kept here until you get them right twice running."));
  box.replaceChildren(
    ...list.slice(0, 10).map((card) => {
      const c = progress.cards[card.id];
      const item = el("div", "miss");
      item.style.setProperty("--own", card.deck.colour);
      item.append(el("p", "q", card.asked), el("p", "a", card.options[0]), el("p", "yours", `Wrong ${c.wrong} of ${plural(c.right + c.wrong, "time")}`));
      return item;
    })
  );
  const more = list.length > 10 ? `${list.length - 10} more not shown. ` : "";
  if (more) box.append(el("p", "none", more));
  box.append(link(list.length === 1 ? "Practise this one" : `Practise ${list.length > 10 ? "the top 10" : "these " + list.length}`, "./#missed"));
}

/* Your data */

$("#save").addEventListener("click", () => {
  const copy = JSON.stringify({ site: "life-in-the-uk-flashcards", known: [...known], progress });
  const a = el("a");
  a.href = URL.createObjectURL(new Blob([copy], { type: "application/json" }));
  a.download = `life-in-the-uk-progress-${dayKey()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  $("#data-status").textContent = `Saved as ${a.download}`;
});

$("#load").addEventListener("click", () => $("#file").click());
$("#file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  let copy;
  try {
    copy = JSON.parse(await file.text());
    const p = copy.progress;
    const whole = (n) => Number.isInteger(n) && n >= 0;
    const good =
      Array.isArray(copy.known) && copy.known.every((id) => typeof id === "string") &&
      Array.isArray(p.tests) && p.tests.every((t) => whole(t.score) && whole(t.seconds) && !isNaN(dateOf(t.day))) &&
      Object.entries(p.days).every(([k, d]) => !isNaN(dateOf(k)) && SERIES.every(([s]) => whole(d[s])) && Object.values(d.topics).every((t) => t.length === 2 && t.every(whole))) &&
      Object.values(p.cards).every((c) => whole(c.right) && whole(c.wrong) && whole(c.row)) &&
      Object.values(p.stamps).every((d) => !isNaN(dateOf(d))) &&
      [p.bestRun, p.bestRace, p.answers].every(whole);
    if (!good) throw new Error("Not a progress file");
  } catch {
    $("#data-status").textContent = "That file isn’t a copy of your progress. Pick the one whose name starts with life-in-the-uk-progress.";
    return;
  }
  if (!confirm(`Replace the progress in this browser with the copy, which has ${plural(copy.known.length, "known card")}?`)) return;
  known.clear();
  copy.known.forEach((id) => known.add(id));
  progress = { ...blankProgress(), ...copy.progress };
  saveProgress();
  location.reload();
});

$("#reset").addEventListener("click", () => {
  if (!confirm("Clear everything: known cards, answers, test scores, streak and stamps? This can’t be undone.")) return;
  known.clear();
  progress = blankProgress();
  saveProgress();
  store.write("test", null);
  location.reload();
});

drawPractice();
drawTests();
drawMissed();
