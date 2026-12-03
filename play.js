const $ = (selector) => document.querySelector(selector);
const RACE_SECONDS = 60;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/* Front page */

const prefs = store.read("prefs", {});
const topic = $("#topic");
topic.append(new Option("All topics", "all"), ...DECKS.map((d) => new Option(d.name, d.id)));
topic.value = prefs.quiz || "all";
if (!topic.value) topic.value = "all";
topic.addEventListener("change", () => store.write("prefs", { ...store.read("prefs", {}), quiz: topic.value }));

const savedTest = () => {
  const t = store.read("test", null);
  return t && Array.isArray(t.ids) && t.ids.every((id) => cardById.get(id)?.options) ? t : null;
};

function showHome() {
  const n = streak();
  const doneToday = dayTotal(dayKey());
  const left = DAY_GOAL - doneToday;
  $("#streak").textContent =
    n && left <= 0 ? `${plural(n, "day")} in a row`
    : n ? `${plural(n, "day")} in a row. Answer ${left} more today to keep it going.`
    : left <= 0 ? "Today is stamped"
    : doneToday ? `Answer ${left} more to stamp today`
    : `Answer ${DAY_GOAL} a day to stamp the day`;

  $("#week").replaceChildren(
    ...[6, 5, 4, 3, 2, 1, 0].map((ago) => {
      const key = daysAgo(ago);
      const done = dayCounts(key);
      const li = el("li", (done ? "on" : "") + (ago ? "" : " now"));
      const name = dateOf(key).toLocaleDateString("en-GB", { weekday: "short" });
      li.append(el("span", "", dateOf(key).getDate()), el("small", "", name));
      li.setAttribute("aria-label", `${name} ${shortDate(key)}: ${done ? "stamped" : "not stamped"}`);
      return li;
    })
  );

  const next = nextStamp();
  $("#prize").replaceChildren();
  if (next) {
    const words = el("p");
    words.append(el("b", "", "Next stamp"), `${plural(next.left, "more card")} to know in ${next.stamp.deck.name}`);
    $("#prize").append(words, stampNode(next.stamp));
  }

  const test = savedTest();
  const last = progress.tests.at(-1);
  const mins = test && Math.max(0, Math.ceil((test.ends - Date.now()) / 60000));
  $("#start-race i").textContent = progress.bestRace ? `Best ${progress.bestRace}` : "";
  $("#start-test i").textContent = test ? `Carry on, ${plural(mins, "minute")} left` : last ? `Last ${last.score} of ${TEST.questions}` : "";
  $("#go-cards i").textContent = known.size ? `${knownIn("all")} of ${CARDS.length} known` : `${CARDS.length} cards`;
}

/* Choosing questions */

function pickRound(deckId) {
  const pool = shuffled(inDeck(deckId).filter((c) => c.options));
  const of = (test) => pool.filter((c) => test(progress.cards[c.id], known.has(c.id)));
  const wrong = of((p) => p && p.row === 0).slice(0, 4);
  const nearly = of((p, k) => p && p.row > 0 && !k).slice(0, 3);
  const fresh = of((p, k) => !p && !k);
  const rest = of((p, k) => k || p);
  return shuffled([...new Set([...wrong, ...nearly, ...fresh, ...rest])].slice(0, 10));
}

// One question from every topic, then the rest from the whole set.
function pickTest() {
  const all = shuffled(CARDS.filter((c) => c.options));
  const each = DECKS.map((d) => all.find((c) => c.deck === d)).filter(Boolean);
  return shuffled([...each, ...all.filter((c) => !each.includes(c))].slice(0, TEST.questions));
}

/* Playing. kind is "round", "race" or "test". */

let game = null;
let clock = 0;
let pause = 0;

const deal = (cards) => cards.map((card) => ({ card, order: shuffled([0, 1, 2, 3]), pick: null }));

function begin(kind, cards, extra = {}) {
  game = { kind, items: deal(cards), at: 0, run: 0, done: false, ...extra };
  open();
}

function open() {
  if (!history.state?.playing) history.pushState({ playing: true }, "");
  document.body.classList.add("playing");
  $("#home").hidden = true;
  $("#game").hidden = false;
  $("#game").dataset.kind = game.kind;
  scrollTo(0, 0);
  clearInterval(clock);
  if (game.ends) {
    clock = setInterval(tick, 200);
    if (!tick()) return;
  }
  ask();
}

function close() {
  clearInterval(clock);
  clearTimeout(pause);
  if (game?.kind === "test" && !game.done) saveTest();
  game = null;
  document.body.classList.remove("playing");
  $("#game").hidden = true;
  $("#home").hidden = false;
  showHome();
  scrollTo(0, 0);
}

const leave = () => (history.state?.playing ? history.back() : close());

const saveTest = () =>
  store.write("test", { ids: game.items.map((i) => i.card.id), order: game.items.map((i) => i.order), pick: game.items.map((i) => i.pick), at: game.at, ends: game.ends });

function startTest() {
  const t = savedTest();
  if (!t) return begin("test", pickTest(), { ends: Date.now() + TEST.minutes * 60000 });
  game = {
    kind: "test", at: t.at, ends: t.ends, run: 0, done: false,
    items: t.ids.map((id, i) => ({ card: cardById.get(id), order: t.order[i], pick: t.pick[i] })),
  };
  open();
}

function startRace() {
  begin("race", shuffled(inDeck(topic.value).filter((c) => c.options)), { ends: Date.now() + RACE_SECONDS * 1000, score: 0 });
}

// Returns false once time has run out.
function tick() {
  const left = Math.max(0, game.ends - Date.now());
  const s = Math.ceil(left / 1000);
  $("#meter").textContent = game.kind === "race" ? s : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  $("#meter").classList.toggle("low", game.kind === "race" ? s <= 10 : s <= 300);
  if (game.kind === "race") $("#pips").style.setProperty("--left", left / (RACE_SECONDS * 1000));
  if (left > 0) return true;
  finish(true);
  return false;
}

function drawBar() {
  const { kind, items, at } = game;
  $("#leave").textContent = "Leave";
  const pips = $("#pips");
  pips.className = kind;
  if (kind === "race") return pips.replaceChildren();
  pips.replaceChildren(
    ...items.map((item, i) =>
      el("span", (item.pick === null ? "" : kind === "test" ? "picked" : item.pick === 0 ? "right" : "wrong") + (i === at ? " here" : ""))
    )
  );
  if (kind === "round") $("#meter").textContent = `${Math.min(at + 1, items.length)} of ${items.length}`;
}

function ask() {
  const { kind, items, at } = game;
  const item = items[at];
  const { card } = item;
  $("#play").hidden = false;
  $("#check").hidden = $("#result").hidden = true;
  document.documentElement.style.setProperty("--deck", card.deck.colour);
  drawBar();

  $("#ask").querySelector(".postmark")?.remove();
  $("#ask .deck-name").textContent = card.deck.name;
  $("#ask .question").textContent = card.asked;
  $("#ask .place").textContent = kind === "test" ? `${at + 1} of ${items.length}` : "";
  $("#options").replaceChildren(
    ...item.order.map((option, i) => {
      const b = el("button", "option");
      b.type = "button";
      b.dataset.option = option;
      b.append(el("kbd", "", i + 1), el("span", "", card.options[option]));
      b.addEventListener("click", () => choose(option));
      if (kind === "test") b.setAttribute("aria-pressed", item.pick === option);
      return b;
    })
  );
  $("#after").replaceChildren();
  $("#previous").hidden = kind !== "test";
  $("#previous").disabled = at === 0;
  $("#next").hidden = kind !== "test";
  $("#next").textContent = kind === "test" && at === items.length - 1 ? "Check answers" : "Next";
  $("#ask .question").focus({ preventScroll: true });
}

function choose(option) {
  const { kind, items, at } = game;
  const item = items[at];
  if (game.done) return;

  if (kind === "test") {
    item.pick = option;
    saveTest();
    for (const b of $("#options").children) b.setAttribute("aria-pressed", +b.dataset.option === option);
    return drawBar();
  }

  if (item.pick !== null) return;
  item.pick = option;
  const right = option === 0;
  game.run = right ? game.run + 1 : 0;
  progress.bestRun = Math.max(progress.bestRun, game.run);
  recordAnswer(item.card, right);
  navigator.vibrate?.(right ? 15 : [40, 50, 40]);

  for (const b of $("#options").children) {
    const o = +b.dataset.option;
    b.disabled = true;
    b.classList.add(o === 0 ? "right" : o === option ? "wrong" : "other");
    if (o === 0 || o === option) b.append(el("i", "", o === 0 ? "✓" : "✗"));
  }
  if (right) $("#ask .face").append(postmark(game.run > 2 ? game.run : "Right", game.run > 2 ? "in a row" : ""));
  drawBar();

  if (kind === "race") {
    if (right) game.score++;
    $("#after").append(el("p", "tally", `${game.score} right`));
    pause = setTimeout(nextQuestion, right ? 450 : 1600);
    return;
  }

  // The full answer often says more than the short option did.
  const { answer, note } = item.card;
  const bare = (s) => s.replace(/[.\s]+$/, "").toLowerCase();
  const words = el("p");
  words.append(el("b", "", right ? "Right. " : "Not this time. "), bare(answer) === bare(item.card.options[0]) ? "" : answer);
  $("#after").append(words);
  if (note) $("#after").append(el("p", "extra", note));
  $("#next").hidden = false;
  $("#next").textContent = at === items.length - 1 ? "See how you did" : "Next";
  $("#next").focus({ preventScroll: true });
}

function nextQuestion() {
  if (!game || game.done) return;
  const { kind, items } = game;
  if (kind === "round" && items[game.at].pick === null) return;
  if (game.at < items.length - 1) {
    game.at++;
    if (kind === "test") saveTest();
    scrollTo(0, 0);
    return ask();
  }
  if (kind === "test") return checkAnswers();
  if (kind === "race") {
    // Out of questions before time: go round again.
    game.items.push(...deal(shuffled(items.map((i) => i.card))));
    return nextQuestion();
  }
  finish();
}

function checkAnswers() {
  $("#play").hidden = $("#result").hidden = true;
  $("#check").hidden = false;
  const blank = game.items.filter((i) => i.pick === null).length;
  $("#check p").textContent = blank
    ? `${plural(blank, "question")} not answered yet. Pick a number to go back to it.`
    : "Every question has an answer. Pick a number to go back to one.";
  $("#numbers").replaceChildren(
    ...game.items.map((item, i) => {
      const b = el("button", item.pick === null ? "" : "picked", i + 1);
      b.type = "button";
      b.setAttribute("aria-label", `Question ${i + 1}, ${item.pick === null ? "not answered" : "answered"}`);
      b.addEventListener("click", () => {
        game.at = i;
        ask();
      });
      return b;
    })
  );
  scrollTo(0, 0);
  $("#check h2").focus({ preventScroll: true });
}

/* Results */

function finish(timeUp = false) {
  if (game.done) return;
  game.done = true;
  clearInterval(clock);
  clearTimeout(pause);
  const { kind, items } = game;
  const answered = items.filter((i) => i.pick !== null);
  const rightOnes = answered.filter((i) => i.pick === 0).length;
  let title, text, mark;

  if (kind === "test") {
    for (const item of answered) recordAnswer(item.card, item.pick === 0);
    const seconds = Math.min(TEST.minutes * 60, Math.round(TEST.minutes * 60 - (game.ends - Date.now()) / 1000));
    progress.tests.push({ day: dayKey(), score: rightOnes, seconds });
    store.write("test", null);
    const passed = rightOnes >= TEST.pass;
    title = passed ? "You passed" : "Not a pass this time";
    text = (timeUp ? "Time ran out. " : `You took ${plural(Math.max(1, Math.round(seconds / 60)), "minute")}. `) +
      (passed ? `The pass mark is ${TEST.pass} out of ${TEST.questions}.` : `You needed ${plural(TEST.pass - rightOnes, "more right answer")} to reach ${TEST.pass}.`);
    mark = postmark(rightOnes, `out of ${TEST.questions}`);
  } else if (kind === "race") {
    const before = progress.bestRace;
    progress.bestRace = Math.max(before, game.score);
    title = game.score > before && before ? "A new best" : "Time’s up";
    text = game.score > before ? (before ? `Your best was ${before}.` : "That’s your score to beat.") : `Your best is ${before}.`;
    mark = postmark(game.score, "in 60 seconds");
  } else {
    title = rightOnes === items.length ? "All of them right" : rightOnes >= items.length * 0.7 ? "Good round" : "Round finished";
    const left = DAY_GOAL - dayTotal(dayKey());
    text = left <= 0 ? `Today is stamped. That’s ${plural(streak(), "day")} in a row.` : `Answer ${left} more to stamp today.`;
    mark = postmark(rightOnes, `out of ${items.length}`);
  }
  saveProgress();
  const fresh = claimStamps();

  const box = $("#result");
  const head = el("div", "score");
  const words = el("div");
  const h = el("h2", "", title);
  h.tabIndex = -1;
  words.append(h, el("p", "", text));
  head.append(mark, words);
  box.replaceChildren(head);

  if (fresh.length) {
    const won = el("section", "won");
    won.append(el("h3", "", fresh.length === 1 ? "You earned a stamp" : `You earned ${fresh.length} stamps`));
    const row = el("div", "row");
    for (const s of fresh) {
      const fig = el("figure");
      fig.append(stampNode(s), el("figcaption", "", stampName(s)));
      row.append(fig);
    }
    won.append(row);
    box.append(won);
  }

  const wrong = [...new Map((kind === "test" ? items : answered).filter((i) => i.pick !== 0).map((i) => [i.card.id, i])).values()];
  const buttons = el("div", "actions");
  const button = (label, main, action) => {
    const b = el("button", "button" + (main ? " main" : ""), label);
    b.type = "button";
    b.addEventListener("click", action);
    buttons.append(b);
  };
  if (wrong.length) button(wrong.length === 1 ? "Try the one you missed" : `Try the ${wrong.length} you missed`, true, () => begin("round", shuffled(wrong.map((i) => i.card))));
  if (kind === "round") button("Ten more", !wrong.length, () => begin("round", pickRound(topic.value)));
  if (kind === "race") button("Race again", !wrong.length, startRace);
  button("Done", !buttons.children.length, leave);
  box.append(buttons);

  if (wrong.length) {
    const list = el("section", "misses");
    list.append(el("h3", "", "The ones you missed"));
    for (const { card, pick } of wrong) {
      const item = el("div", "miss");
      item.style.setProperty("--own", card.deck.colour);
      item.append(el("p", "q", card.asked), el("p", "a", card.options[0]));
      item.append(el("p", "yours", pick === null ? "You didn’t answer" : `You said: ${card.options[pick]}`));
      list.append(item);
    }
    box.append(list);
  }

  $("#play").hidden = $("#check").hidden = true;
  box.hidden = false;
  $("#pips").replaceChildren();
  $("#pips").className = $("#meter").textContent = "";
  $("#meter").classList.remove("low");
  $("#leave").textContent = "Back";
  scrollTo(0, 0);
  h.focus({ preventScroll: true });
}

/* Controls */

$("#start-round").addEventListener("click", () => begin("round", pickRound(topic.value)));
$("#start-race").addEventListener("click", startRace);
$("#start-test").addEventListener("click", startTest);
$("#leave").addEventListener("click", leave);
$("#next").addEventListener("click", nextQuestion);
$("#previous").addEventListener("click", () => {
  if (game.at) game.at--;
  ask();
});
$("#finish").addEventListener("click", () => {
  const blank = game.items.filter((i) => i.pick === null).length;
  if (!blank || confirm(`Finish with ${plural(blank, "question")} not answered?`)) finish();
});

document.addEventListener("keydown", (e) => {
  if (!game || game.done || $("#play").hidden || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const b = /^[1-4]$/.test(e.key) && $("#options").children[e.key - 1];
  if (b && !b.disabled) b.click();
  else if (e.key === "Enter" && !e.target.closest("button, a") && !$("#next").hidden) nextQuestion();
  else return;
  e.preventDefault();
});

// The phone's back button leaves a game instead of leaving the site.
addEventListener("popstate", () => {
  if (game) close();
});
addEventListener("pageshow", (e) => {
  if (e.persisted && !game) showHome();
});

if (history.state?.playing) history.replaceState(null, "");
showHome();

// Links from the progress page: #missed, or #topic-early.
const wanted = location.hash.slice(1);
if (wanted) {
  history.replaceState(null, "", location.pathname);
  if (wanted === "missed" && missed().length) begin("round", shuffled(missed().slice(0, 10)));
  else if (DECKS.some((d) => "topic-" + d.id === wanted)) {
    topic.value = wanted.slice(6);
    topic.dispatchEvent(new Event("change"));
    begin("round", pickRound(topic.value));
  }
}
