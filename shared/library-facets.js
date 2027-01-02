export const FACETS = {
  domain: { label: "Subject", field: "domain" },
  form: { label: "Knowledge form", field: "knowledgeForm" },
  evidence: { label: "Perspective & evidence", field: "evidenceStatus" },
  thinker: { label: "Thinker", field: "thinkers" },
  region: { label: "Region", field: "regions" },
  period: { label: "Period", field: "period" },
  theme: { label: "Theme", field: "themes" },
};
export const normaliseSearch = (value) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[’']/g, "")
    .replace(/[-‐‑–—]/g, " ")
    .replace(/\s+/g, " ")
    .toLowerCase();
export function facetValues(story, key) {
  let value =
    key === "theme"
      ? story.themes
      : key === "region"
        ? story.knowledge?.regions || story.geography
        : story.knowledge?.[FACETS[key]?.field];
  if (key === "form" && !value) value = story.form;
  if (key === "evidence" && !value && story.id?.startsWith("world-"))
    value = "traditional-narrative";
  return [
    ...new Set(
      (Array.isArray(value) ? value : [value]).filter(
        (v) => typeof v === "string" && v.trim(),
      ),
    ),
  ];
}
export function matchesFacets(story, selections = {}, omit) {
  return Object.keys(FACETS).every(
    (key) =>
      key === omit ||
      !selections[key]?.length ||
      selections[key].some((value) => facetValues(story, key).includes(value)),
  );
}
export function matchesCollection(story, value) {
  return (
    !value ||
    (value === "knowledge" && story.sampleKind === "knowledge-story") ||
    (value === "world" &&
      ["world-story", "presentation-example"].includes(story.sampleKind)) ||
    (value === "showcase" && story.sampleKind === "presentation-example") ||
    (value === "studio" && !story.sampleKind)
  );
}
export function searchText(story) {
  return normaliseSearch(
    [
      story.title,
      story.description,
      story.type,
      story.category,
      story.geography,
      story.tradition,
      ...(story.themes || []),
      ...(story.characters || []),
      ...(story.aliases || []),
      ...Object.keys(FACETS).flatMap((k) => facetValues(story, k)),
    ].join(" "),
  );
}
export function facetCounts(stories, selections, key) {
  const counts = new Map();
  for (const story of stories)
    if (matchesFacets(story, selections, key))
      for (const value of facetValues(story, key))
        counts.set(value, (counts.get(value) || 0) + 1);
  for (const selected of selections[key] || [])
    if (!counts.has(selected)) counts.set(selected, 0);
  return [...counts].sort((a, b) => a[0].localeCompare(b[0]));
}
export function readFacets(params) {
  return Object.fromEntries(
    Object.keys(FACETS).map((key) => [
      key,
      [...new Set((params.get(key) || "").split("|").filter(Boolean))].slice(
        0,
        30,
      ),
    ]),
  );
}
export function writeFacets(params, selections) {
  for (const key of Object.keys(FACETS))
    if (selections[key]?.length) params.set(key, selections[key].join("|"));
  return params;
}
export const hasFacets = (selections) =>
  Object.keys(FACETS).some((key) => selections?.[key]?.length);
export function facetLabel(value) {
  return String(value)
    .replace(/[_-]/g, " ")
    .replace(/^./, (c) => c.toUpperCase());
}
