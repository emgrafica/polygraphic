# Library layout options

A is the selected POLYGRAPHIC product layout. The product owner preferred its responsive squares, scaling sub-elements and wrapping text, with animated changes as the viewport narrows. B is retained for future use; it uses fixed 300px tiles with the Anti-pattern.ai packing behaviour.

| Option                     | URL                                     | Implementation                   |
| -------------------------- | --------------------------------------- | -------------------------------- |
| A — responsive (default)   | https://polygraphic.app/ or `?layout=a` | `src/layouts/responsive-grid.js` |
| B — fixed tile alternative | https://polygraphic.app/?layout=b       | `src/layouts/fixed-grid.js`      |

Both options share the same content, accounts, editor and reveal.js presentation player. Layout styling is scoped to the library’s `data-layout` attribute. There is no customer-facing layout picker. To choose a different default for a future build, set `VITE_LIBRARY_LAYOUT=b`; an explicit `?layout=a` overrides it.

## Expansion graphic correction

A previously animated a card's actual width and height while its flex/grid contents also recomputed their positions every frame. The illustration could change position as text wrapped during expansion. A now measures the destination layout once, keeps the content surface at those dimensions and animates the rounded shell. The illustration separately interpolates its relative position and size from its visible previous rectangle to the destination rectangle using the same timing. The outer shell clips the whole card; the inner surface allows the illustration to remain visible during contraction. Text wraps to the responsive destination width without repeatedly disturbing the illustration during the transition. Interrupted transitions start from the currently visible rectangles.

The responsive CSS still controls the three/four/two/one-column layouts, typography, square sizes and expanded panel sizes. Resize changes use the existing 150ms pause and 1100ms easing. Reduced motion skips the transition.

## Preserved comparison baselines

- Original A before the graphic correction: commit `463df4c`.
- Original B: commit `361e54e`.

These commits remain in Git history. The current source contains both reusable layout controllers, so switching options does not require restoring an old version of the account or presentation features.
