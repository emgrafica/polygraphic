CREATE TABLE story_drafts (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES story_workspaces(id),
  content TEXT NOT NULL,
  published INTEGER NOT NULL DEFAULT 0,
  revision INTEGER NOT NULL DEFAULT 1,
  updated INTEGER NOT NULL
);
