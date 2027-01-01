CREATE TABLE story_live_sessions (
  id TEXT PRIMARY KEY,
  story_id TEXT NOT NULL REFERENCES story_drafts(id) ON DELETE CASCADE,
  state TEXT NOT NULL DEFAULT '{"indexh":0,"indexv":0,"indexf":-1}',
  expires INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
