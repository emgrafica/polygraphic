import Muuri from "muuri";

// Match the reference archive's Muuri 0.9.5 motion and synchronous gap filling.
const motion = { layout: 1100, show: 500, hide: 400, resize: 150 };
const easing = "cubic-bezier(0.45,0,0.2,1)";

export function createFixedLibraryGrid(grid) {
  const cards = new Map();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const packer = new Muuri.Packer(0, { fillGaps: true, rounding: false });
  let expanded = null,
    view = "grid",
    timer,
    lastWidth = 0;
  const engine = new Muuri(grid, {
    items: ".library-item",
    dragEnabled: false,
    layout: packer.createLayout.bind(packer),
    layoutDuration: reduced.matches ? 0 : motion.layout,
    layoutEasing: easing,
    showDuration: reduced.matches ? 0 : motion.show,
    hideDuration: reduced.matches ? 0 : motion.hide,
    showEasing: "ease-in-out",
    hideEasing: "ease-in-out",
    visibleStyles: { opacity: "1", transform: "scale(1)" },
    hiddenStyles: { opacity: "0", transform: "scale(1)" },
    layoutOnResize: false,
    layoutOnInit: false,
  });
  grid.dataset.gridEngine = "muuri";
  grid.dataset.muuriVersion = "0.9.5";
  engine.on("layoutStart", () => {
    grid.dataset.layoutState = "moving";
  });
  engine.on("layoutEnd", () => {
    grid.dataset.layoutState = "settled";
  });

  function fit() {
    const available = grid.parentElement.clientWidth;
    const gap = 16,
      tile = Math.min(300, available);
    const columns =
      view === "list"
        ? 1
        : Math.max(1, Math.floor((available + gap) / (tile + gap)));
    const step = tile + gap;
    grid.style.width = `${view === "list" ? available + gap : columns * step}px`;
    grid.dataset.columns = String(columns);
    grid.dataset.detailColumns = String(
      view === "list" ? 1 : Math.min(columns, 3),
    );
    for (const [id, card] of cards) {
      const open = id === expanded;
      const width =
        view === "list"
          ? available
          : open
            ? Math.min(columns, 3) * step - gap
            : tile;
      card.style.width = `${width}px`;
      card.style.margin = `0 ${gap}px ${gap}px 0`;
      const surface = card.firstElementChild;
      surface.style.height = open || view === "list" ? "auto" : `${tile}px`;
      surface.style.minHeight = open && view !== "list" ? `${width}px` : "0px";
      // Hidden cards must also be sized before a later filter reveals them.
      const display = card.style.display;
      card.style.display = "block";
      card.style.height = `${surface.offsetHeight}px`;
      card.style.display = display;
    }
  }
  function layout() {
    fit();
    // Pinned to the same Muuri release as the reference: keep open controls
    // stationary while surrounding tiles move to their new packed positions.
    if (expanded)
      engine.getItem(cards.get(expanded))._layout._skipNextAnimation = true;
    engine.refreshItems().layout();
  }
  const observer = new ResizeObserver(([entry]) => {
    if (Math.abs(entry.contentRect.width - lastWidth) < 1) return;
    lastWidth = entry.contentRect.width;
    clearTimeout(timer);
    timer = setTimeout(layout, motion.resize);
  });
  observer.observe(grid.parentElement);
  const motionChange = () => {
    engine._settings.layoutDuration = reduced.matches ? 0 : motion.layout;
    engine._settings.showDuration = reduced.matches ? 0 : motion.show;
    engine._settings.hideDuration = reduced.matches ? 0 : motion.hide;
    fit();
    engine.refreshItems().layout(true);
  };
  reduced.addEventListener("change", motionChange);

  return {
    update(stories, filtered, options, render) {
      clearTimeout(timer);
      expanded = options.expanded;
      view = options.view;
      const visible = new Set(filtered.map((story) => story.id));
      const additions = [];
      for (const story of stories) {
        let card = cards.get(story.id);
        if (!card) {
          card = document.createElement("article");
          card.className = "library-item";
          card.dataset.libraryId = story.id;
          card.innerHTML = '<div class="library-surface"></div>';
          grid.append(card);
          cards.set(story.id, card);
          additions.push(card);
        }
        const open = story.id === expanded;
        if (card.dataset.expanded !== String(open)) {
          card.firstElementChild.innerHTML = render(story, open);
          card.dataset.expanded = String(open);
        }
        card.inert = !visible.has(story.id);
        card.setAttribute("aria-hidden", String(card.inert));
      }
      if (additions.length) engine.add(additions, { layout: false });
      const order = [
        ...filtered,
        ...stories.filter((story) => !visible.has(story.id)),
      ];
      engine.sort(
        order.map((story) => engine.getItem(cards.get(story.id))),
        { layout: false },
      );
      engine.synchronize();
      engine.filter((item) => !item.getElement().inert, { layout: false });
      layout();
    },
    destroy() {
      clearTimeout(timer);
      observer.disconnect();
      reduced.removeEventListener("change", motionChange);
      engine.destroy();
      packer.destroy();
    },
  };
}
