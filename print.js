const $ = (selector) => document.querySelector(selector);

const PER_SHEET = 10; // two columns of five
const FOLD_PER_SHEET = 5;

const setup = { layout: "duplex", ...store.read("print", {}) };

const ADVICE = {
  duplex: "In the print window choose A4, 100% scale and two-sided printing, flipped on the long edge. Print one sheet first to check that the answers line up.",
  fold: "In the print window choose A4 and 100% scale.",
  list: "In the print window choose A4.",
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function side(card, kind) {
  const node = el("div", "side " + kind);
  if (!card) return node;
  node.style.setProperty("--deck", card.deck.colour);
  const head = el("p", "head");
  head.append(el("span", "", card.deck.name), el("span", "", String(card.number)));
  node.append(head);
  const body = el("div", "body");
  body.append(el("p", "text", kind === "q" ? card.question : card.answer));
  if (kind === "a" && card.note) body.append(el("p", "extra", card.note));
  node.append(body);
  return node;
}

function sheet(sides, className) {
  const node = el("div", "sheet " + className);
  const grid = el("div", "grid");
  grid.append(...sides);
  node.append(grid);
  return node;
}

function chunks(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

const LAYOUTS = {
  duplex(cards) {
    return chunks(cards, PER_SHEET).flatMap((group) => {
      const slots = Array.from({ length: PER_SHEET }, (_, i) => group[i]);
      // Swap left and right on the back, so each answer lands behind its question.
      const backs = slots.map((_, i) => slots[i % 2 ? i - 1 : i + 1]);
      return [
        sheet(slots.map((c) => side(c, "q")), "fronts"),
        sheet(backs.map((c) => side(c, "a")), "backs"),
      ];
    });
  },
  fold(cards) {
    return chunks(cards, FOLD_PER_SHEET).map((group) =>
      sheet(group.flatMap((c) => [side(c, "q"), side(c, "a")]), "folds")
    );
  },
  list(cards) {
    const page = el("div", "list");
    for (const deck of DECKS) {
      const own = cards.filter((c) => c.deck === deck);
      if (!own.length) continue;
      const section = el("section");
      section.style.setProperty("--deck", deck.colour);
      section.append(el("h2", "", deck.name));
      const columns = el("div", "columns");
      for (const c of own) {
        const item = el("div", "item");
        item.append(el("p", "q", `${c.number}. ${c.question}`), el("p", "a", c.answer));
        if (c.note) item.append(el("p", "extra", c.note));
        columns.append(item);
      }
      section.append(columns);
      page.append(section);
    }
    return [page];
  },
};

const topicBoxes = () => [...document.querySelectorAll("#topics input")];

function chosenCards() {
  const on = new Set(topicBoxes().filter((b) => b.checked).map((b) => b.value));
  const onlyUnknown = $("#unknown").checked;
  return CARDS.filter((c) => on.has(c.deck.id) && !(onlyUnknown && known.has(c.id)));
}

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function render() {
  const cards = chosenCards();
  const { layout } = setup;
  $("#page-rule").textContent = `@page { size: A4 portrait; margin: ${layout === "list" ? "12mm" : "0"}; }`;
  $("#preview").replaceChildren(...(cards.length ? LAYOUTS[layout](cards) : []));
  fit();

  let paper = "";
  if (layout === "duplex") paper = `${plural(Math.ceil(cards.length / PER_SHEET), "sheet")} of A4, printed on both sides`;
  if (layout === "fold") paper = `${plural(Math.ceil(cards.length / FOLD_PER_SHEET), "sheet")} of A4`;
  if (layout === "list" && cards.length) {
    const mm = $(".list").offsetWidth / 210;
    paper = `about ${plural(Math.ceil($(".list").offsetHeight / mm / 273), "page")} of A4`;
  }
  $("#total").textContent = cards.length ? `${plural(cards.length, "card")} on ${paper}` : "Choose at least one topic to print.";
  $("#advice").textContent = cards.length ? ADVICE[layout] : "";
  $("#print").disabled = !cards.length;
  $("#toggle-all").textContent = topicBoxes().every((b) => b.checked) ? "Untick all topics" : "Tick all topics";
}

// Shrink the A4 preview to the width of the screen. Printing ignores this.
function fit() {
  const a4 = (210 / 25.4) * 96;
  $("#preview").style.setProperty("--zoom", Math.min(1, $("#preview").clientWidth / a4));
}

for (const deck of DECKS) {
  const label = el("label", "check");
  const box = el("input");
  box.type = "checkbox";
  box.value = deck.id;
  box.checked = true;
  label.append(box, el("span", "", `${deck.name} (${deck.cards.length})`));
  $("#topics").append(label);
}

const learnt = CARDS.filter((c) => known.has(c.id)).length;
$("#unknown-row").hidden = !learnt;
$("#unknown-row span").textContent = `Leave out the ${plural(learnt, "card")} I know`;

const radio = document.querySelector(`[name=layout][value="${setup.layout}"]`) || $("[name=layout]");
radio.checked = true;
setup.layout = radio.value;

$("#setup").addEventListener("change", (e) => {
  if (e.target.name === "layout") {
    setup.layout = e.target.value;
    store.write("print", setup);
  }
  render();
});
$("#toggle-all").addEventListener("click", () => {
  const on = !topicBoxes().every((b) => b.checked);
  topicBoxes().forEach((b) => (b.checked = on));
  render();
});
$("#setup").addEventListener("submit", (e) => {
  e.preventDefault();
  print();
});
addEventListener("resize", fit);

render();
document.fonts?.ready.then(render);
