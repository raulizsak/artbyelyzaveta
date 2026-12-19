import assert from "node:assert/strict";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { root, decrypt } from "./recovery-key.mjs";
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const [head, ...packets] = readFileSync(process.argv[2], "utf8")
  .trim()
  .replaceAll('"', "")
  .split(/\r?\n/);
assert.equal(head, "part,total,proof,packet");
let cipher = "",
  proof = "",
  total;
for (const line of packets) {
  const [index, size, hash, data] = line.split(",");
  assert.equal(Number(index), cipher.length + 1);
  assert(/^[0-9a-f]+$/.test(data) && !(data.length % 2));
  proof ||= hash;
  total ||= Number(size);
  assert.equal(hash, proof);
  assert.equal(total, Number(size));
  cipher += data;
}
assert.equal(cipher.length, total);
const bytes = Buffer.from(cipher, "hex");
const file = join(root, "database-" + sha(bytes).slice(0, 16) + ".pgp");
if (!existsSync(file)) writeFileSync(file, bytes, { flag: "wx", mode: 0o600 });
assert.equal(sha(readFileSync(file)), sha(bytes));
const payload = decrypt(file);
assert.equal(sha(payload), proof);
const { db, security } = JSON.parse(payload);
assert.equal(db.project_ref, "fhxgcvdwvagqnxgydyca");
assert(
  security.table_grants.length > 0 &&
    db.tables.some((t) => t.schema === "auth" && t.name === "users"),
);
console.log({
  file,
  captured: db.captured_at,
  digest: sha(bytes),
  tables: db.tables.length,
  policies: db.policies.length,
  packets: packets.length,
});
