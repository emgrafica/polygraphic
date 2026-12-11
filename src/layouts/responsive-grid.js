const timing = { duration: 1100, easing: "cubic-bezier(0.45,0,0.2,1)" };
const rect = (element) => element.getBoundingClientRect();

export function createResponsiveLibraryGrid(grid) {
  const cards = new Map();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let timer,
    motion = 0,
    animations = [],
    lastWidth = grid.parentElement.clientWidth;
  grid.dataset.gridEngine = "responsive";

  function snapshot() {
    return new Map(
      [...cards]
        .filter(([, card]) => !card.hidden)
        .map(([id, card]) => {
          const motif = card.querySelector(".motif, .card-art");
          return [id, { card: rect(card), motif: motif && rect(motif) }];
        }),
    );
  }
  function cancel() {
    animations.forEach((animation) => animation.cancel());
    animations = [];
  }
  function size() {
    // Let CSS resolve the responsive grid once, then hold those tracks while a
    // window is dragged. A new measured layout is applied after the resize pause.
    const properties = ["grid-template-columns", "grid-auto-rows", "gap"];
    properties.forEach((property) => grid.style.removeProperty(property));
    for (const card of cards.values()) {
      card.style.removeProperty("grid-column");
      card.style.removeProperty("grid-row");
      card.firstElementChild.style.removeProperty("width");
      card.firstElementChild.style.removeProperty("height");
    }
    const computed = getComputedStyle(grid);
    const values = properties.map((property) =>
      computed.getPropertyValue(property),
    );
    properties.forEach((property, index) =>
      grid.style.setProperty(property, values[index]),
    );
    const frames = [...cards]
      .filter(([, card]) => !card.hidden)
      .map(([id, card]) => {
        const bounds = rect(card),
          surface = card.firstElementChild;
        const motif = card.querySelector(".motif, .card-art");
        const style = getComputedStyle(card);
        return {
          id,
          card,
          surface,
          bounds,
          column: style.gridColumn,
          row: style.gridRow,
          motif,
          graphic: motif && rect(motif),
          transform: motif && getComputedStyle(motif).transform,
        };
      });
    for (const frame of frames) {
      frame.card.style.gridColumn = frame.column;
      frame.card.style.gridRow = frame.row;
      // The shell grows/shrinks; its content uses the final measured dimensions.
      // This prevents flex/grid reflow from repeatedly moving the illustration.
      frame.surface.style.width = `${frame.bounds.width}px`;
      frame.surface.style.height = `${frame.bounds.height}px`;
    }
    return frames;
  }
  function layout(previous) {
    cancel();
    const frames = size(),
      current = ++motion;
    grid.dataset.layoutState = "moving";
    if (!reduced.matches)
      for (const frame of frames) {
        const before = previous.get(frame.id);
        if (!before) {
          animations.push(
            frame.card.animate(
              [
                { opacity: 0, transform: "translateY(16px)" },
                { opacity: 1, transform: "none" },
              ],
              { duration: 500, easing: "ease-in-out" },
            ),
          );
          continue;
        }
        const dx = before.card.left - frame.bounds.left,
          dy = before.card.top - frame.bounds.top;
        if (
          Math.abs(dx) +
            Math.abs(dy) +
            Math.abs(before.card.width - frame.bounds.width) +
            Math.abs(before.card.height - frame.bounds.height) <
          0.5
        )
          continue;
        animations.push(
          frame.card.animate(
            [
              {
                transform: `translate(${dx}px,${dy}px)`,
                width: `${before.card.width}px`,
                height: `${before.card.height}px`,
              },
              {
                transform: "translate(0,0)",
                width: `${frame.bounds.width}px`,
                height: `${frame.bounds.height}px`,
              },
            ],
            timing,
          ),
        );
        if (before.motif?.width && frame.graphic?.width) {
          const x =
            before.motif.left -
            before.card.left -
            (frame.graphic.left - frame.bounds.left);
          const y =
            before.motif.top -
            before.card.top -
            (frame.graphic.top - frame.bounds.top);
          const scaleX = before.motif.width / frame.graphic.width,
            scaleY = before.motif.height / frame.graphic.height;
          const base = frame.transform === "none" ? "" : frame.transform;
          animations.push(
            frame.motif.animate(
              [
                {
                  transform: `translate(${x}px,${y}px) scale(${scaleX},${scaleY}) ${base}`,
                },
                { transform: base || "none" },
              ],
              timing,
            ),
          );
        }
      }
    Promise.allSettled(animations.map((animation) => animation.finished)).then(
      () => {
        if (current === motion) grid.dataset.layoutState = "settled";
      },
    );
  }
  const observer = new ResizeObserver(([entry]) => {
    if (Math.abs(entry.contentRect.width - lastWidth) < 1) return;
    lastWidth = entry.contentRect.width;
    clearTimeout(timer);
    timer = setTimeout(() => layout(snapshot()), 150);
  });
  observer.observe(grid.parentElement);
  const motionChange = () => layout(snapshot());
  reduced.addEventListener("change", motionChange);
  return {
    update(stories, filtered, options, render) {
      clearTimeout(timer);
      const previous = snapshot();
      cancel();
      const visible = new Set(filtered.map((story) => story.id));
      for (const story of stories) {
        let card = cards.get(story.id);
        if (!card) {
          card = document.createElement("article");
          card.className = "library-item";
          card.dataset.libraryId = story.id;
          card.innerHTML = '<div class="library-surface"></div>';
          cards.set(story.id, card);
        }
        const open = story.id === options.expanded;
        if (card.dataset.expanded !== String(open)) {
          card.firstElementChild.innerHTML = render(story, open);
          card.dataset.expanded = String(open);
          const content = card.firstElementChild.firstElementChild;
          for (const property of ["--card", "--ink"])
            card.style.setProperty(
              property,
              content.style.getPropertyValue(property),
            );
        }
        card.hidden = !visible.has(story.id);
        card.inert = card.hidden;
        card.setAttribute("aria-hidden", String(card.hidden));
      }
      for (const story of [
        ...filtered,
        ...stories.filter((story) => !visible.has(story.id)),
      ])
        grid.append(cards.get(story.id));
      layout(previous);
    },
    destroy() {
      ++motion;
      clearTimeout(timer);
      cancel();
      observer.disconnect();
      reduced.removeEventListener("change", motionChange);
    },
  };
}
