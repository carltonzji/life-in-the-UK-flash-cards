const owned = STAMPS.filter((s) => progress.stamps[s.id]).length;
document.querySelector("#count").textContent = owned
  ? `You have ${owned} of ${STAMPS.length} stamps.`
  : `There are ${STAMPS.length} stamps to earn. The first in each topic takes five cards.`;

function page(title, detail, stamps, className) {
  const section = document.createElement("section");
  section.className = className;
  const h2 = document.createElement("h2");
  h2.textContent = title;
  const p = document.createElement("p");
  p.textContent = detail;
  const row = document.createElement("div");
  row.className = "row";
  for (const stamp of stamps) {
    const day = progress.stamps[stamp.id];
    const figure = document.createElement("figure");
    const caption = document.createElement("figcaption");
    caption.textContent = day ? shortDate(day) : stamp.deck ? `${stamp.need - knownIn(stamp.deck.id)} to go` : "Not yet";
    const node = stampNode(stamp, !!day);
    node.setAttribute("role", "img");
    node.setAttribute("aria-label", stampName(stamp));
    figure.append(node, caption);
    row.append(figure);
  }
  section.append(h2, p, row);
  return section;
}

document.querySelector("#pages").append(
  ...DECKS.map((deck) =>
    page(deck.name, `${knownIn(deck.id)} of ${deck.cards.length} cards known`, STAMPS.filter((s) => s.deck === deck), "page")
  ),
  page("Special stamps", "For streaks, quick answers and practice tests", STAMPS.filter((s) => !s.deck), "page specials")
);
