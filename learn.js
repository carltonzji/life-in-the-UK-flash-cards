const $ = (selector) => document.querySelector(selector);

const prefs = { deck: "all", shuffle: true, skip: true, ...store.read("prefs", {}) };
if (prefs.deck !== "all" && !DECKS.some((d) => d.id === prefs.deck)) prefs.deck = "all";

let queue = [];    // cards still to see; queue[0] is on screen
let past = [];  // earlier states, for "Previous card"
let turned = false;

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
  const day = dayKey();
  past.push({ queue: [...queue], id: card.id, wasKnown: known.has(card.id), day });
  queue.shift();
  if (knows) {
    known.add(card.id);
  } else {
    known.delete(card.id);
    // Bring it back soon, but not straight away.
    queue.splice(Math.min(queue.length, 8), 0, card);
  }
  recordFlashcard();
  toast(claimStamps());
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
  // Take it off today's count, unless midnight has passed since.
  recordFlashcard(last.day === dayKey() ? -1 : 0);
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
        store.write("prefs", { ...store.read("prefs", {}), ...prefs });
        drawDecks();
        deal();
        if ($("#topics").hidePopover && $("#topics").matches(":popover-open")) $("#topics").hidePopover();
      });
      $("#decks").append(b);
    }
  }
  $("#chosen").textContent = rows.find((r) => r.id === prefs.deck).name;
  for (const b of $("#decks").children) {
    const cards = inDeck(b.dataset.id);
    const learnt = cards.filter((c) => known.has(c.id)).length;
    b.setAttribute("aria-pressed", b.dataset.id === prefs.deck);
    b.querySelector(".count").textContent = learnt ? `${learnt} of ${cards.length} known` : `${cards.length} cards`;
  }
}

let toastTimer;
function toast(stamps) {
  if (!stamps.length) return;
  const words = document.createElement("a");
  words.href = "album.html";
  words.textContent = `You earned a stamp: ${stampName(stamps[0])}`;
  $("#toast").replaceChildren(stampNode(stamps[0]), words);
  $("#toast").classList.add("up");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("#toast").classList.remove("up"), 5000);
}

// Once a card is turned it can be swiped: right to know it, left to keep learning it.
let drag = null;
let swiped = false;
const SWIPE = 80;
$("#card").addEventListener("pointerdown", (e) => {
  swiped = false;
  if (turned && e.pointerType !== "mouse" && e.isPrimary) drag = { x: e.clientX, dx: 0 };
});
$("#card").addEventListener("pointermove", (e) => {
  if (!drag) return;
  drag.dx = e.clientX - drag.x;
  if (!swiped && Math.abs(drag.dx) < 10) return;
  swiped = true;
  $("#card").style.transform = `translateX(${drag.dx}px) rotate(${drag.dx / 30}deg)`;
  $("#know").classList.toggle("hot", drag.dx > SWIPE);
  $("#learning").classList.toggle("hot", drag.dx < -SWIPE);
});
function drop(e) {
  if (!drag) return;
  const { dx } = drag;
  drag = null;
  $("#know").classList.remove("hot");
  $("#learning").classList.remove("hot");
  const el = $("#card");
  const from = { transform: el.style.transform || "none" };
  el.style.transform = "";
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (e.type !== "pointerup" || Math.abs(dx) <= SWIPE) {
    if (dx && !calm) el.animate([from, { transform: "none" }], { duration: 180, easing: "ease-out" });
    return;
  }
  const card = queue[0];
  const away = { transform: `translateX(${dx > 0 ? 120 : -120}%) rotate(${dx > 0 ? 14 : -14}deg)`, opacity: 0 };
  const flight = el.animate([from, away], { duration: 170, easing: "ease-in", fill: "forwards" });
  setTimeout(() => {
    flight.cancel();
    if (queue[0] === card) mark(dx > 0);
  }, calm ? 0 : 170);
}
$("#card").addEventListener("pointerup", drop);
$("#card").addEventListener("pointercancel", drop);

$("#card").addEventListener("click", () => {
  if (!swiped && !String(getSelection())) turn();
  swiped = false;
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
    store.write("prefs", { ...store.read("prefs", {}), ...prefs });
    deal();
  });
}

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
