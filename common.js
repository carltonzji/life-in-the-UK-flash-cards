// Shared by every page.

// Straight apostrophes in the card files become proper ones on the page.
const tidy = (text) => (text || "").replace(/'/g, "’");

// A card's id comes from its question, so saved progress survives reordering.
function cardId(question) {
  let h = 5381;
  for (const ch of question) h = ((h * 33) ^ ch.codePointAt(0)) >>> 0;
  return h.toString(36);
}

const CARDS = DECKS.flatMap((deck) =>
  deck.cards.map(([question, answer, note, options, asked], i) => ({
    id: cardId(question),
    deck,
    number: i + 1,
    question: tidy(question),
    answer: tidy(answer),
    note: tidy(note),
    // The first option is the right one. Cards without options are never asked in a quiz.
    options: options && options.map(tidy),
    asked: tidy(asked || question),
  }))
);
const cardById = new Map(CARDS.map((card) => [card.id, card]));
const inDeck = (id) => (id === "all" ? CARDS : CARDS.filter((card) => card.deck.id === id));

function shuffled(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Storage can be blocked (private windows), so the site must work without it.
const store = {
  read(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem("lituk-" + key)) ?? fallback;
    } catch {
      return fallback;
    }
  },
  write(key, value) {
    try {
      localStorage.setItem("lituk-" + key, JSON.stringify(value));
    } catch {}
  },
};

const known = new Set(store.read("known", []));
