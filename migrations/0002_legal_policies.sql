-- v1.4.0 Legal Policies CMS (29 Dec 2026).
-- The Worker also creates these tables and seeds the published policies at
-- runtime (ensureSeed -> ensureLegalPolicies, INSERT OR IGNORE), so deploying
-- without running this migration still works and admin edits are never
-- overwritten. This migration exists for explicit, auditable schema changes.
CREATE TABLE IF NOT EXISTS legal_policies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  summary TEXT DEFAULT '',
  body TEXT DEFAULT '',
  effective_date TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  sort INTEGER DEFAULT 0,
  published_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS legal_policy_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  policy_id INTEGER NOT NULL REFERENCES legal_policies(id),
  version_no INTEGER NOT NULL,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT DEFAULT '',
  body TEXT DEFAULT '',
  effective_date TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',
  action TEXT DEFAULT '',
  actor TEXT DEFAULT '',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (policy_id, version_no)
);
CREATE INDEX IF NOT EXISTS idx_legal_policies_status_sort ON legal_policies (status, sort);
CREATE INDEX IF NOT EXISTS idx_legal_versions_policy ON legal_policy_versions (policy_id, version_no);
