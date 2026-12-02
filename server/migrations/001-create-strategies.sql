CREATE TABLE strategies (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  map_id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision BETWEEN 1 AND 9007199254740991),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  graph TEXT NOT NULL CHECK (json_valid(graph))
) STRICT;

CREATE INDEX strategies_by_updated_at ON strategies (updated_at DESC, id);
