import { createResponsiveLibraryGrid } from "./layouts/responsive-grid.js";
import { createFixedLibraryGrid } from "./layouts/fixed-grid.js";

// A is the selected product layout; retain B as a reusable alternative.
export const libraryLayout =
  new URLSearchParams(location.search).get("layout") === "b" ||
  (import.meta.env.VITE_LIBRARY_LAYOUT === "b" &&
    new URLSearchParams(location.search).get("layout") !== "a")
    ? "b"
    : "a";

export function createLibraryGrid(grid) {
  grid.closest(".library").dataset.layout = libraryLayout;
  return libraryLayout === "b"
    ? createFixedLibraryGrid(grid)
    : createResponsiveLibraryGrid(grid);
}
