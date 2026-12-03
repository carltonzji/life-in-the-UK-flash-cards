// Shared by the study page and the print page.

// Straight apostrophes in the card files become proper ones on the page.
const tidy = (text) => (text || "").replace(/'/g, "’");

// A card's id comes from its question, so saved progress survives reordering.
function cardId(question) {
  let h = 5381;
  for (const ch of question) h = ((h * 33) ^ ch.codePointAt(0)) >>> 0;
  return h.toString(36);
}

const CARDS = DECKS.flatMap((deck) =>
  deck.cards.map(([question, answer, note], i) => ({
    id: cardId(question),
    deck,
    number: i + 1,
    question: tidy(question),
    answer: tidy(answer),
    note: tidy(note),
  }))
);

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
