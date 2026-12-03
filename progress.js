// What the player has done: answers by day, practice tests, streaks and stamps.

const DAY_GOAL = 10;  // answers or cards that make a day count
const TEST = { questions: 24, pass: 18, minutes: 45 };

const blankProgress = () => ({ days: {}, cards: {}, tests: [], stamps: {}, bestRun: 0, bestRace: 0, answers: 0 });
let progress = { ...blankProgress(), ...store.read("progress", {}) };

function saveProgress() {
  store.write("known", [...known]);
  store.write("progress", progress);
}

// Days are named in the player's own time zone, as 2026-12-03.
const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dateOf = (key) => new Date(key + "T12:00:00");
function daysAgo(n) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - n);
  return dayKey(d);
}
const shortDate = (key) => dateOf(key).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

const plural = (n, one, many = one + "s") => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;

function today() {
  return (progress.days[dayKey()] ??= { right: 0, wrong: 0, cards: 0, topics: {} });
}
function dayTotal(key) {
  const d = progress.days[key];
  return d ? d.right + d.wrong + d.cards : 0;
}
const dayCounts = (key) => dayTotal(key) >= DAY_GOAL;

function streak() {
  let i = dayCounts(daysAgo(0)) ? 0 : 1; // today can still be played
  let n = 0;
  while (dayCounts(daysAgo(i++))) n++;
  return n;
}
function bestStreak() {
  let best = 0, run = 0, last = null;
  for (const key of Object.keys(progress.days).filter(dayCounts).sort()) {
    run = last && Math.round((dateOf(key) - dateOf(last)) / 864e5) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    last = key;
  }
  return best;
}

// Two right answers in a row make a card known. One wrong answer makes it not known.
function recordAnswer(card, right) {
  const day = today();
  const topic = (day.topics[card.deck.id] ??= [0, 0]);
  const c = (progress.cards[card.id] ??= { right: 0, wrong: 0, row: 0 });
  day[right ? "right" : "wrong"]++;
  topic[right ? 0 : 1]++;
  c[right ? "right" : "wrong"]++;
  c.row = right ? c.row + 1 : 0;
  progress.answers++;
  if (!right) known.delete(card.id);
  else if (c.row >= 2) known.add(card.id);
  saveProgress();
}

function recordFlashcard(by = 1) {
  today().cards = Math.max(0, today().cards + by);
  saveProgress();
}

const knownIn = (deckId) => inDeck(deckId).filter((card) => known.has(card.id)).length;

// Cards missed in quizzes and not yet put right, worst first.
const missed = () =>
  CARDS.filter((card) => card.options && progress.cards[card.id]?.wrong && !known.has(card.id))
    .sort((a, b) => progress.cards[b.id].wrong - progress.cards[a.id].wrong || progress.cards[a.id].right - progress.cards[b.id].right);

/* Stamps. Each topic is one picture in four colours, like a set of ordinary postage stamps.
   The value printed on a stamp is the number of cards you must know to earn it. */

const passes = () => progress.tests.filter((t) => t.score >= TEST.pass).length;

const STAMPS = [
  ...DECKS.flatMap((deck) => {
    const n = deck.cards.length;
    return [5, Math.round(n * 0.4), Math.round(n * 0.7), n].map((need, i) => ({
      id: `${deck.id}-${i + 1}`, deck, tier: i + 1, need,
      earned: () => knownIn(deck.id) >= need,
    }));
  }),
  { id: "run10", value: "10", text: "right in a row", colour: "#20508a", earned: () => progress.bestRun >= 10 },
  { id: "run25", value: "25", text: "right in a row", colour: "#6b3f8f", earned: () => progress.bestRun >= 25 },
  { id: "week", value: "7", text: "days in a row", colour: "#1d6b4f", earned: () => bestStreak() >= 7 },
  { id: "month", value: "30", text: "days in a row", colour: "#0e6472", earned: () => bestStreak() >= 30 },
  { id: "race", value: "15", text: "in 60 seconds", colour: "#a63f24", earned: () => progress.bestRace >= 15 },
  { id: "thousand", value: "1,000", text: "questions answered", colour: "#3f5168", earned: () => progress.answers >= 1000 },
  { id: "pass", value: "18", text: "practice test passed", colour: "#8c1f3b", earned: () => passes() >= 1 },
  { id: "full", value: "24", text: "full marks in a test", colour: "#7d5200", earned: () => progress.tests.some((t) => t.score === TEST.questions) },
];

// Stamps are kept for good, even if cards are forgotten later.
function claimStamps() {
  const fresh = STAMPS.filter((s) => !progress.stamps[s.id] && s.earned());
  for (const s of fresh) progress.stamps[s.id] = dayKey();
  if (fresh.length) saveProgress();
  return fresh;
}

function nextStamp() {
  return STAMPS.filter((s) => s.deck && !progress.stamps[s.id])
    .map((stamp) => ({ stamp, left: stamp.need - knownIn(stamp.deck.id) }))
    .sort((a, b) => a.left - b.left)[0];
}

const ring = (n, draw) => Array.from({ length: n }, (_, i) => `<g transform="rotate(${(360 / n) * i} 50 50)">${draw}</g>`).join("");

// Pictures use two inks: a is the main one and b the second.
const PICTURES = {
  values: `<g class="b" fill="none" stroke-width="9"><path d="M0 8 100 92M100 8 0 92"/></g><path class="a" d="M39 0h22v37h39v26H61v37H39V63H0V37h39z"/><path class="c" d="M45 0h10v43h45v14H55v43H45V57H0V43h45z"/>`,
  early: `<circle class="b" cx="66" cy="36" r="18"/><path class="a" d="M8 34h38v10H8zM11 47h11v36H11zM32 47h11v36H32zM54 41h38v10H54zM57 54h11v29H57zM78 54h11v29H78z"/><path class="b" d="M0 86h100v5H0z"/>`,
  tudor: `${ring(5, '<path class="a" d="M50 50C30 34 30 10 42 9c4 0 6 2 8 4 2-2 4-4 8-4 12 1 12 25-8 41z"/>')}<g transform="rotate(36 50 50)">${ring(5, '<path class="b" d="M50 50C39 42 38 27 45 26c3 0 4 1 5 2 1-1 2-2 5-2 7 1 6 16-5 24z"/>')}</g><circle class="c" cx="50" cy="50" r="6"/>`,
  global: `<path class="a" d="M47 10h4v62h-4zM53 14c18 6 26 20 27 34H53zM45 22C34 28 25 38 22 48h23zM53 52h30c0 6-2 11-5 15H53zM45 52H20c1 6 3 11 6 15h19z"/><path class="a" d="M12 72h77l-9 14H22z"/><path class="b" d="M0 88c8-5 12-5 20 0s12 5 20 0 12-5 20 0 12 5 20 0 12-5 20 0v5c-8 5-12 5-20 0s-12-5-20 0-12 5-20 0-12-5-20 0-12 5-20 0z"/>`,
  modern: `<circle class="b" cx="50" cy="52" r="34"/><path class="a" d="M50 3c3 7 4 15 4 24l5 14 22 33v6l-20-3-5 4-2 13h-8l-2-13-5-4-20 3v-6l22-33 5-14c0-9 1-17 4-24z"/>`,
  people: `${ring(12, '<path class="a" d="M48.500 14h3l-.6 22h-1.800z"/><circle class="a" cx="50" cy="8" r="3.400"/>')}<g transform="rotate(15 50 50)">${ring(12, '<path class="b" d="M49 25h2l-.5 14h-1z"/><circle class="b" cx="50" cy="20" r="2.400"/>')}</g><circle class="a" cx="50" cy="50" r="5"/>`,
  sport: `<path class="a" d="M24 34h6v54h-6zM41 34h6v54h-6zM58 34h6v54h-6zM24 28h19v4H24zM45 28h19v4H45z"/><circle class="b" cx="80" cy="26" r="10"/><path class="b" d="M0 88h100v5H0z"/>`,
  arts: `<path class="a" d="M18 16c20 7 44 7 64 0 4 34-4 60-32 74C22 76 14 50 18 16z"/><path class="c" d="M28 40c5-7 13-7 17 0-5 3-12 3-17 0zM55 40c4-7 12-7 17 0-5 3-12 3-17 0zM31 56c12 7 26 7 38 0-3 14-10 20-19 20s-16-6-19-20z"/>`,
  leisure: `<path class="b" d="M47 46h6l20 46h-7L50 55 34 92h-7z"/><circle class="a" fill-opacity="0" cx="50" cy="44" r="33" style="fill:none;stroke:var(--a);stroke-width:3"/>${ring(16, '<path class="a" d="M49.500 12h1v32h-1z"/><ellipse class="a" cx="50" cy="8" rx="3.600" ry="4.600"/>')}<circle class="a" cx="50" cy="44" r="5"/>`,
  government: `<path class="a" d="M50 2l3 12 9 14v5H38v-5l9-14zM35 35h30v28H35zM38 65h24v25H38z"/><circle class="c" cx="50" cy="49" r="11"/><path class="a" d="M49 41h2v8l6 3-1 2-7-4z"/><path class="c" d="M43 68h3v19h-3zM48.500 68h3v19h-3zM54 68h3v19h-3z"/><path class="b" d="M0 76h32v16H0zM68 76h32v16H68z"/>`,
  law: `<path class="a" d="M48 12h4v70h-4zM34 82h32v7H34zM16 22h68v4H16z"/><circle class="a" cx="50" cy="12" r="5"/><path class="b" d="M20 25l14 32h-3L20 31 9 57H6zM80 25l14 32h-3L80 31 69 57h-3z"/><path class="a" d="M3 57h34c-2 10-8 14-17 14S5 67 3 57zM63 57h34c-2 10-8 14-17 14s-15-4-17-14z"/>`,
};

function stampNode(stamp, owned = true) {
  const node = document.createElement("div");
  node.className = "mini" + (stamp.deck ? ` tier${stamp.tier}` : " special") + (owned ? "" : " empty");
  node.style.setProperty("--deck", stamp.deck?.colour || stamp.colour);
  const face = document.createElement("div");
  face.className = "print";
  if (stamp.deck) {
    face.innerHTML = `<span></span><svg viewBox="0 0 100 100" aria-hidden="true">${PICTURES[stamp.deck.id] || ""}</svg>`;
    face.firstChild.textContent = stamp.need;
  } else {
    face.innerHTML = "<b></b><span></span>";
    face.firstChild.textContent = stamp.value;
    face.lastChild.textContent = stamp.text;
  }
  node.append(face);
  return node;
}

const stampName = (s) => (s.deck ? `${s.deck.name}, ${s.need} cards known` : `${s.value} ${s.text}`);

// A round postmark with wavy cancelling lines, as struck on a letter.
function postmark(big, small) {
  const node = document.createElement("div");
  node.className = "postmark";
  node.setAttribute("aria-hidden", "true");
  node.innerHTML = `<svg viewBox="0 0 190 120"><g fill="none" stroke="currentColor" stroke-width="3.500">
    <circle cx="130" cy="60" r="56"/><circle cx="130" cy="60" r="47" stroke-width="2"/>
    <path d="M2 34q9-8 18 0t18 0 18 0 18 0M2 52q9-8 18 0t18 0 18 0 14 0M2 70q9-8 18 0t18 0 18 0 14 0M2 88q9-8 18 0t18 0 18 0 18 0"/></g>
    <text x="130" text-anchor="middle" class="big"></text><text x="130" y="83" text-anchor="middle" class="small"></text></svg>`;
  const [b, s] = node.querySelectorAll("text");
  b.textContent = big;
  b.setAttribute("y", small ? 64 : 71);
  b.style.fontSize = (String(big).length > 4 ? 25 : 33) + "px";
  s.textContent = small || "";
  return node;
}

claimStamps(); // for anything learnt before stamps existed
