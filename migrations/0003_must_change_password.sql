-- v1.4.2: temporary-password admins must set their own password on first
-- sign-in. Existing admins default to 0 (no forced change).
ALTER TABLE admins ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0;
