CREATE TABLE profiles (
	login TEXT PRIMARY KEY,
	-- JSON of the Profile, or NULL when GitHub has no such user.
	data TEXT,
	-- Milliseconds. 0 until the first lookup finishes.
	fetched_at INTEGER NOT NULL DEFAULT 0,
	-- Only one request at a time refreshes a profile. It holds this until then.
	lease_until INTEGER NOT NULL DEFAULT 0
);

-- AI sentences are kept, so each piece of work is only paid for once.
CREATE TABLE sentences (
	key TEXT PRIMARY KEY,
	sentence TEXT NOT NULL
);

CREATE TABLE ai_usage (
	day TEXT PRIMARY KEY,
	calls INTEGER NOT NULL
);
