-- v1.5.0: Lenco mobile-money collections. provider_id is Lenco's collection
-- id; operator is mtn|airtel|zamtel. The Worker also adds these at runtime
-- (ensureDonationColumns) so a deploy without this migration still works.
ALTER TABLE donations ADD COLUMN provider_id TEXT DEFAULT '';
ALTER TABLE donations ADD COLUMN operator TEXT DEFAULT '';
