// v1.5.0: apply the conditional Demo/Live legal wording from the seed
// (worker/legal-policies.js) to live D1 rows for terms, privacy and
// donations-policy. Snapshots each current row into legal_policy_versions
// first (action 'lenco-wording-v1.5.0'), so the change is reversible from
// Admin -> Legal Policies version history. Board-approval caveat in the
// seed text is preserved verbatim.
//
// Usage:
//   node scripts/update-legal-lenco.mjs > /tmp/legal-lenco.sql
//   wrangler d1 execute kindline-preview --config wrangler.preview.toml --remote --file /tmp/legal-lenco.sql
//   wrangler d1 execute kindline-prod    --config wrangler.production.toml --remote --file /tmp/legal-lenco.sql
import { SEED_LEGAL_POLICIES } from '../worker/legal-policies.js';

const SLUGS = ['terms', 'privacy', 'donations-policy'];
const q = s => "'" + String(s).replace(/'/g, "''") + "'";
const out = [];
for (const slug of SLUGS) {
  const pol = SEED_LEGAL_POLICIES.find(p => p.slug === slug);
  if (!pol) throw new Error('seed policy missing: ' + slug);
  out.push(
    `INSERT INTO legal_policy_versions(policy_id,version_no,slug,title,summary,body,effective_date,status,action,actor)
     SELECT id,(SELECT COALESCE(MAX(version_no),0)+1 FROM legal_policy_versions WHERE policy_id=legal_policies.id),
     slug,title,summary,body,effective_date,status,'pre-lenco-wording-v1.5.0','system'
     FROM legal_policies WHERE slug=${q(slug)};`,
    `UPDATE legal_policies SET summary=${q(pol.summary)}, body=${q(pol.body)}, updated_at=CURRENT_TIMESTAMP WHERE slug=${q(slug)};`,
    `INSERT INTO legal_policy_versions(policy_id,version_no,slug,title,summary,body,effective_date,status,action,actor)
     SELECT id,(SELECT COALESCE(MAX(version_no),0)+1 FROM legal_policy_versions WHERE policy_id=legal_policies.id),
     slug,title,summary,body,effective_date,status,'lenco-wording-v1.5.0','system'
     FROM legal_policies WHERE slug=${q(slug)};`,
    `INSERT INTO audit(actor,action,detail) VALUES('system','legal.lenco_wording',${q(slug + ' conditional Demo/Live wording v1.5.0')});`,
  );
}
console.log(out.join('\n'));
