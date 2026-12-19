import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const secret = process.env.EMAIL_OUTBOX_TRIGGER_SECRET;
assert.ok(
  secret?.length >= 24 && /^[\w.+=\/-]+$/.test(secret),
  "Set a valid EMAIL_OUTBOX_TRIGGER_SECRET first.",
);
const quoted = "'" + secret.replaceAll("'", "''") + "'";
const sql =
  "begin;\ndo $$ begin if not exists(select 1 from vault.secrets where name='art_by_elyzaveta_email_worker') then perform vault.create_secret(" +
  quoted +
  ",'art_by_elyzaveta_email_worker','Existing Render notification endpoint credential'); end if; end; $$;\nselect cron.schedule('art-by-elyzaveta-notifications','* * * * *','select private.dispatch_email_worker();');\ncommit;";
await mkdir("test-results/private-readiness", { recursive: true });
await writeFile(
  "test-results/private-readiness/activate-notification-worker.sql",
  sql,
  { mode: 0o600, flag: "wx" },
);
console.log("Prepared private Vault/scheduler activation; secret not printed.");
