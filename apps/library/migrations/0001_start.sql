-- The public library's database (docs/hosted-library-requirements.md). Times are milliseconds since 1970.

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  -- github | google | local (this computer only)
  provider TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  seen_at INTEGER NOT NULL,
  blocked_at INTEGER,
  UNIQUE (provider, provider_id)
);

-- Only the sha256 of a session's token is kept, so this table alone opens nothing.
CREATE TABLE sessions (
  hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  -- when the owner last showed a passkey in this session; null for everyone else
  unlocked_at INTEGER
);
CREATE INDEX sessions_user ON sessions (user_id);

CREATE TABLE passkeys (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  public_key TEXT NOT NULL,
  counter INTEGER NOT NULL,
  transports TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL
);

-- One question to a passkey, for one action on one thing; used once.
CREATE TABLE challenges (
  challenge TEXT PRIMARY KEY,
  session TEXT NOT NULL REFERENCES sessions (hash) ON DELETE CASCADE,
  action TEXT NOT NULL,
  target TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE items (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  -- which design in the owner's PIVOT it is, as a hash that says nothing else
  source TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  type TEXT NOT NULL,
  colour TEXT NOT NULL,
  styles TEXT NOT NULL,
  -- the version people see and copy; null until the first Publish
  version_id TEXT,
  published_at INTEGER,
  updated_at INTEGER NOT NULL,
  withdrawn_at INTEGER
);

CREATE TABLE versions (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES items (id) ON DELETE CASCADE,
  -- given at Publish: 1, 2, 3…
  n INTEGER,
  -- draft | published
  status TEXT NOT NULL,
  -- the card as the owner's PIVOT sent it, or as corrected in the draft
  fields TEXT NOT NULL,
  prompt TEXT NOT NULL,
  report TEXT NOT NULL,
  manifest TEXT NOT NULL,
  -- opens a preview that isn't published; only the owner is told it
  preview_key TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  published_at INTEGER
);
CREATE INDEX versions_item ON versions (item_id, status);

-- One counted copy. Deleting an account leaves the row, without the person.
CREATE TABLE copies (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES items (id) ON DELETE CASCADE,
  version_id TEXT NOT NULL,
  user_id TEXT REFERENCES users (id) ON DELETE SET NULL,
  -- prompt | command | code | zip
  way TEXT NOT NULL,
  -- site | claude
  place TEXT NOT NULL,
  at INTEGER NOT NULL,
  -- when its files were first fetched through the link
  used_at INTEGER
);
CREATE INDEX copies_item ON copies (item_id, at);
CREATE INDEX copies_user ON copies (user_id, at);
CREATE INDEX copies_at ON copies (at);

-- A personal link to the files, for one hour.
CREATE TABLE links (
  hash TEXT PRIMARY KEY,
  copy_id TEXT NOT NULL REFERENCES copies (id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  version_id TEXT NOT NULL REFERENCES versions (id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

-- An app a person let copy in their name.
CREATE TABLE connections (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  client TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  used_at INTEGER
);
CREATE INDEX connections_user ON connections (user_id);

-- What the owner did. A person is named through their id, so a deleted account leaves no name here.
CREATE TABLE log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  -- draft | draft-deleted | published | withdrawn | restored | edited | blocked | unblocked
  what TEXT NOT NULL,
  item_id TEXT,
  version_id TEXT,
  name TEXT,
  user_id TEXT REFERENCES users (id) ON DELETE SET NULL,
  note TEXT
);
CREATE INDEX log_at ON log (at);
