const $ = (selector) => document.querySelector(selector);

const prefs = { deck: "all", shuffle: true, skip: true, ...store.read("prefs", {}) };
if (prefs.deck !== "all" && !DECKS.some((d) => d.id === prefs.deck)) prefs.deck = "all";

let queue = [];    // cards still to see; queue[0] is on screen
let past = [];  // earlier states, for "Previous card"
let turned = false;

const inDeck = (id) => (id === "all" ? CARDS : CARDS.filter((c) => c.deck.id === id));

function shuffled(cards) {
  const a = [...cards];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function deal({ everything = false } = {}) {
  let cards = inDeck(prefs.deck);
  if (prefs.skip && !everything) cards = cards.filter((c) => !known.has(c.id));
  queue = prefs.shuffle ? shuffled(cards) : [...cards];
  past = [];
  showCard();
}

function showCard() {
  turned = false;
  const card = queue[0];
  $("#card").hidden = $("#actions").hidden = !card;
  $("#done").hidden = !!card;
  $("#back").disabled = past.length === 0;

  if (!card) {
    const total = inDeck(prefs.deck).length;
    const learnt = inDeck(prefs.deck).filter((c) => known.has(c.id)).length;
    const name = prefs.deck === "all" ? "the whole set" : DECKS.find((d) => d.id === prefs.deck).name;
    $("#done h2").textContent =
      learnt === total ? `You know all ${total} cards in ${name}` : `That’s every card in ${name}`;
    $("#left").textContent = "";
    return;
  }

  const el = $("#card");
  // Swap the text without animating, so the next answer never flashes past.
  el.classList.add("still");
  el.classList.remove("turned");
  document.documentElement.style.setProperty("--deck", card.deck.colour);
  el.querySelector(".deck-name").textContent = card.deck.name;
  el.querySelector(".question").textContent = card.question;
  el.querySelector(".asked").textContent = card.question;
  el.querySelectorAll(".number").forEach((n) => (n.textContent = card.number));
  el.querySelector(".answer").textContent = "";
  el.querySelector(".note").textContent = "";
  void el.offsetWidth;
  el.classList.remove("still");

  setSides();
  $("#left").textContent = queue.length === 1 ? "Last card" : `${queue.length} cards to go`;
}

function setSides() {
  $(".front").inert = turned;
  $(".back").inert = !turned;
  $("#show").hidden = turned;
  $("#learning").hidden = $("#know").hidden = !turned;
}

function turn() {
  const card = queue[0];
  if (!card) return;
  turned = !turned;
  if (turned) {
    $("#card .answer").textContent = card.answer;
    $("#card .note").textContent = card.note;
  }
  $("#card").classList.toggle("turned", turned);
  setSides();
  // Focus the card, not a button, so a second press of Space can't mark it by accident.
  $("#card").focus({ preventScroll: true });
}

function mark(knows) {
  const card = queue[0];
  if (!card || !turned) return;
  past.push({ queue: [...queue], id: card.id, wasKnown: known.has(card.id) });
  queue.shift();
  if (knows) {
    known.add(card.id);
  } else {
    known.delete(card.id);
    // Bring it back soon, but not straight away.
    queue.splice(Math.min(queue.length, 8), 0, card);
  }
  store.write("known", [...known]);
  drawDecks();
  showCard();
  if (queue.length) $("#card").focus({ preventScroll: true });
  else $("#again").focus();
}

function goBack() {
  const last = past.pop();
  if (!last) return;
  queue = last.queue;
  if (last.wasKnown) known.add(last.id);
  else known.delete(last.id);
  store.write("known", [...known]);
  drawDecks();
  showCard();
}

function drawDecks() {
  const rows = [{ id: "all", name: "All topics", colour: "var(--ink)" }, ...DECKS];
  if (!$("#decks").children.length) {
    for (const deck of rows) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "deck";
      b.dataset.id = deck.id;
      b.style.setProperty("--own", deck.colour);
      b.innerHTML = '<span class="chip"></span><span class="name"></span><span class="count"></span>';
      b.querySelector(".name").textContent = deck.name;
      b.addEventListener("click", () => {
        prefs.deck = deck.id;
        store.write("prefs", prefs);
        drawDecks();
        deal();
        // On a phone the topics sit below the card.
        if ($(".desk").getBoundingClientRect().top < 0) $(".desk").scrollIntoView();
      });
      $("#decks").append(b);
    }
  }
  for (const b of $("#decks").children) {
    const cards = inDeck(b.dataset.id);
    const learnt = cards.filter((c) => known.has(c.id)).length;
    b.setAttribute("aria-pressed", b.dataset.id === prefs.deck);
    b.querySelector(".count").textContent = learnt ? `${learnt} of ${cards.length} known` : `${cards.length} cards`;
  }
}

$("#card").addEventListener("click", () => {
  if (!String(getSelection())) turn();
});
$("#show").addEventListener("click", turn);
$("#learning").addEventListener("click", () => mark(false));
$("#know").addEventListener("click", () => mark(true));
$("#back").addEventListener("click", goBack);
$("#again").addEventListener("click", () => deal({ everything: true }));

for (const key of ["shuffle", "skip"]) {
  $("#" + key).checked = prefs[key];
  $("#" + key).addEventListener("change", (e) => {
    prefs[key] = e.target.checked;
    store.write("prefs", prefs);
    deal();
  });
}

$("#reset").addEventListener("click", () => {
  if (!known.size || !confirm(`Clear your progress on ${known.size} known cards?`)) return;
  known.clear();
  store.write("known", []);
  drawDecks();
  deal();
});

document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  if (e.target.closest("button, a, input")) {
    if (e.key === " " || e.key === "Enter") return;
  }
  if (e.key === " ") turn();
  else if (e.key === "ArrowLeft" && turned) mark(false);
  else if (e.key === "ArrowRight" && turned) mark(true);
  else return;
  e.preventDefault();
});

drawDecks();
deal();
