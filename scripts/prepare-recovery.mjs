// Produces read-only SQL. The asymmetric PUBLIC encryption key is safe to paste.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { root } from "./recovery-key.mjs";

const key = readFileSync(join(root, "keys", "backup-public.pgp")).toString(
  "base64",
);
const sql = (name) =>
  readFileSync(new URL(name, import.meta.url), "utf8")
    .replace(/^--.*$/gm, "")
    .replace("set timezone = 'UTC';", "")
    .trim()
    .replace(/;$/, "");
const text = `set timezone='UTC';
with snapshot as materialized (
  select jsonb_build_object('db',d.recovery_snapshot,'security',s.security_snapshot)::text as payload
  from (${sql("readiness-snapshot.sql")}) d cross join (${sql("readiness-security-snapshot.sql")}) s
), encrypted as materialized (
  select encode(extensions.pgp_pub_encrypt(payload,decode('${key}','base64'),'cipher-algo=aes256,compress-algo=2,compress-level=6'),'hex') as ciphertext,
  encode(extensions.digest(payload,'sha256'),'hex') as proof
  from snapshot
)
select n as part, length(ciphertext) as total, proof, substr(ciphertext,n,24000) as packet
from encrypted cross join lateral generate_series(1,length(ciphertext),24000) n order by n;`;
writeFileSync(join(root, "export.sql"), text);
console.log("Prepared encrypted recovery export query", text.length);
