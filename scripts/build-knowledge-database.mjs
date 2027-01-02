import { DatabaseSync } from "node:sqlite";
import { readFile, mkdir, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
const input = await readFile("research/knowledge/review-ledger.json", "utf8"),
  ledger = JSON.parse(input);
const target = "research/knowledge/compendium.sqlite3";
await mkdir("research/knowledge", { recursive: true });
await rm(target, { force: true });
const db = new DatabaseSync(target);
db.exec(`PRAGMA foreign_keys=ON;
CREATE TABLE metadata(key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE candidates(id TEXT PRIMARY KEY,title TEXT NOT NULL,domain TEXT NOT NULL,decision TEXT NOT NULL CHECK(decision IN ('approved','held')),reason TEXT NOT NULL,form TEXT NOT NULL,evidence TEXT NOT NULL,period TEXT NOT NULL,rights_basis TEXT NOT NULL,rights_scope TEXT NOT NULL,reviewed_at TEXT NOT NULL,record_json TEXT NOT NULL CHECK(json_valid(record_json)));
CREATE TABLE sources(url TEXT PRIMARY KEY,title TEXT NOT NULL);
CREATE TABLE candidate_sources(candidate_id TEXT NOT NULL REFERENCES candidates(id),source_url TEXT NOT NULL REFERENCES sources(url),verification TEXT NOT NULL,metadata_json TEXT NOT NULL,PRIMARY KEY(candidate_id,source_url));
CREATE TABLE slides(candidate_id TEXT NOT NULL REFERENCES candidates(id),position INTEGER NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,notes TEXT NOT NULL,PRIMARY KEY(candidate_id,position));
CREATE TABLE facets(candidate_id TEXT NOT NULL REFERENCES candidates(id),facet TEXT NOT NULL,value TEXT NOT NULL,PRIMARY KEY(candidate_id,facet,value));
CREATE VIRTUAL TABLE candidate_search USING fts5(id UNINDEXED,title,description,domain,tags,tokenize='unicode61 remove_diacritics 2');
CREATE VIEW approved_candidates AS SELECT * FROM candidates WHERE decision='approved';
CREATE VIEW held_candidates AS SELECT * FROM candidates WHERE decision='held';
CREATE INDEX candidates_decision_domain ON candidates(decision,domain);`);
const meta = db.prepare("INSERT INTO metadata VALUES(?,?)");
for (const [k, v] of Object.entries({
  edition: ledger.edition,
  reviewed: 139,
  approved: 114,
  held: 25,
  reviewedAt: ledger.reviewedAt,
  source_sha256: createHash("sha256").update(input).digest("hex"),
}))
  meta.run(k, String(v));
for (const r of ledger.items) {
  db.prepare("INSERT INTO candidates VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").run(
    r.id,
    r.title,
    r.domain,
    r.decision,
    r.reason,
    r.formFacet,
    r.evidenceFacet,
    r.periodFacet,
    r.rightsReview.basis,
    r.rightsReview.scope,
    r.reviewedAt,
    JSON.stringify(r),
  );
  for (const source of r.sources) {
    db.prepare("INSERT OR IGNORE INTO sources VALUES(?,?)").run(
      source.url,
      source.title,
    );
    db.prepare("INSERT OR REPLACE INTO candidate_sources VALUES(?,?,?,?)").run(
      r.id,
      source.url,
      source.verification,
      JSON.stringify(source),
    );
  }
  r.slides.forEach((s, i) =>
    db
      .prepare("INSERT INTO slides VALUES(?,?,?,?,?)")
      .run(r.id, i, s.title, s.body, s.notes || ""),
  );
  for (const [key, values] of Object.entries({
    theme: r.themes,
    thinker: r.thinkers,
    region: r.regionsFacet,
  }))
    for (const v of new Set(values || []))
      db.prepare("INSERT INTO facets VALUES(?,?,?)").run(r.id, key, v);
  db.prepare("INSERT INTO candidate_search VALUES(?,?,?,?,?)").run(
    r.id,
    r.title,
    r.description || "",
    r.domain,
    [...(r.themes || []), ...(r.thinkers || [])].join(" "),
  );
}
const result = {
  candidates: db.prepare("SELECT COUNT(*) AS n FROM candidates").get().n,
  approved: db
    .prepare("SELECT COUNT(*) AS n FROM candidates WHERE decision='approved'")
    .get().n,
  held: db
    .prepare("SELECT COUNT(*) AS n FROM candidates WHERE decision='held'")
    .get().n,
  sources: db.prepare("SELECT COUNT(*) AS n FROM sources").get().n,
  slides: db.prepare("SELECT COUNT(*) AS n FROM slides").get().n,
};
if (
  result.candidates !== 139 ||
  result.approved !== 114 ||
  result.held !== 25 ||
  result.slides !== 684
)
  throw Error("Research database count mismatch");
const check = db.prepare("PRAGMA integrity_check").get();
if (Object.values(check)[0] !== "ok")
  throw Error("SQLite integrity check failed");
db.close();
console.log(JSON.stringify({ database: target, ...result }));
