import { FACETS, facetCounts, facetLabel } from "../shared/library-facets.js";
import { escape } from "../shared/story.js";
import { t } from "./preferences.js";
export function renderFacets(root, stories, selected, onChange) {
  const active = document.activeElement,
    focusKey = active?.dataset.facet,
    focusValue = active?.value;
  const open = new Set(
    [...root.querySelectorAll("details[open]")].map((e) => e.dataset.group),
  );
  root.innerHTML = Object.entries(FACETS)
    .map(([key, { label }]) => {
      const options = facetCounts(stories, selected, key);
      if (!options.length) return "";
      return `<details data-group="${key}" ${open.has(key) ? "open" : ""}><summary>${escape(t(label))} <span>${selected[key]?.length || ""}</span></summary><fieldset><legend class="sr-only">${escape(t(label))}</legend>${options.map(([value, count]) => `<label class="facet-choice"><input type="checkbox" data-facet="${key}" value="${escape(value)}" aria-label="${escape(t(facetLabel(value)))} (${count})" ${selected[key]?.includes(value) ? "checked" : ""} ${!count && !selected[key]?.includes(value) ? "disabled" : ""}><span>${escape(t(facetLabel(value)))}</span><small>${count}</small></label>`).join("")}</fieldset></details>`;
    })
    .join("");
  root.querySelectorAll("[data-facet]").forEach(
    (e) =>
      (e.onchange = () => {
        const set = new Set(selected[e.dataset.facet] || []);
        e.checked ? set.add(e.value) : set.delete(e.value);
        onChange({ ...selected, [e.dataset.facet]: [...set] });
      }),
  );
  if (focusKey) {
    const target = [...root.querySelectorAll("[data-facet]")].find(
      (e) => e.dataset.facet === focusKey && e.value === focusValue,
    );
    target?.focus({ preventScroll: true });
  }
}
export function renderFacetChips(root, selected, onChange) {
  root.innerHTML = Object.entries(FACETS)
    .flatMap(([key, { label }]) =>
      (selected[key] || []).map(
        (value) =>
          `<button type="button" class="facet-chip" data-chip="${key}" data-value="${escape(value)}" aria-label="${escape(t("Remove filter"))}: ${escape(t(label))}: ${escape(t(facetLabel(value)))}">${escape(t(facetLabel(value)))} <span aria-hidden="true">×</span></button>`,
      ),
    )
    .join("");
  root.querySelectorAll("[data-chip]").forEach(
    (e) =>
      (e.onclick = () =>
        onChange({
          ...selected,
          [e.dataset.chip]: selected[e.dataset.chip].filter(
            (v) => v !== e.dataset.value,
          ),
        })),
  );
}
