CREATE TABLE folders (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  parent_id TEXT REFERENCES folders(id)
) STRICT;

CREATE UNIQUE INDEX folders_by_parent_and_name ON folders (COALESCE(parent_id, ''), name COLLATE NOCASE);

ALTER TABLE strategies ADD COLUMN folder_id TEXT REFERENCES folders(id);
CREATE INDEX strategies_by_folder ON strategies (folder_id);
