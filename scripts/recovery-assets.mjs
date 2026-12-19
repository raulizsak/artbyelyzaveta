import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { root, encrypt, decrypt } from "./recovery-key.mjs";

const id = "fhxgcvdwvagqnxgydyca";
const url = "https://" + id + ".supabase.co";
const access = join(root, "storage-access.pgp");
const env =
  process.env.SUPABASE_SECRET_KEY || !existsSync(access)
    ? process.env
    : JSON.parse(decrypt(access));
assert.equal(env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, ""), url);
const db = createClient(url, env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const read = async (promise) => {
  const result = await promise;
  if (result.error) throw Error("Backup read failed " + result.error.code);
  return result.data;
};
const sha = (data) => createHash("sha256").update(data).digest("hex");
const buckets = await read(db.storage.listBuckets());
const backup = {
  id,
  createdAt: new Date().toISOString(),
  buckets,
  files: [],
  tables: {},
};
const tasks = buckets.map((b) => [b.id, ""]);
const parallel = async (items, fn) => {
  let i = 0;
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (i < items.length) await fn(items[i++]);
    }),
  );
};
const tables = [
  ...readFileSync("lib/supabase/database.types.ts", "utf8")
    .split("Views:")[0]
    .matchAll(/^      ([a-z_]+): \{/gm),
].map((m) => m[1]);
assert(
  tables.includes("orders") &&
    tables.includes("profiles") &&
    tables.includes("paintings"),
);
await parallel(tables, async (table) => {
  const rows = [];
  let count;
  do {
    const query = db.from(table).select("*", { count: "exact" });
    if (table === "discount_products")
      query.order("discount_id").order("painting_id");
    else query.order(table === "stripe_events" ? "stripe_event_id" : "id");
    const result = await query.range(rows.length, rows.length + 499);
    if (result.error) throw Error(table + " " + result.error.code);
    if (count !== undefined) assert.equal(result.count, count);
    count = result.count;
    rows.push(...result.data);
    if (!result.data.length) break;
  } while (rows.length < count);
  assert.equal(rows.length, count);
  assert.equal(
    new Set(
      rows.map(
        (r) => r.id ?? r.stripe_event_id ?? r.discount_id + "/" + r.painting_id,
      ),
    ).size,
    count,
  );
  backup.tables[table] = rows;
});
const list = [];
await parallel([0, 1, 2, 3], async () => {
  while (tasks.length) {
    const [bucket, dir] = tasks.shift();
    for (let n = 0; ; n += 500) {
      const batch = await read(
        db.storage.from(bucket).list(dir, { limit: 500, offset: n }),
      );
      for (const object of batch) {
        const name = dir ? dir + "/" + object.name : object.name;
        if (object.id) list.push({ bucket, name, object });
        else tasks.push([bucket, name]);
      }
      if (batch.length < 500) break;
    }
  }
});
await parallel(list, async ({ bucket, name, object }) => {
  const file = await read(db.storage.from(bucket).download(name));
  const contents = Buffer.from(await file.arrayBuffer());
  assert.equal(contents.length, object.metadata.size);
  const digest = object.metadata.eTag?.replaceAll('"', "");
  if (/^[a-f0-9]{32}$/.test(digest))
    assert.equal(createHash("md5").update(contents).digest("hex"), digest);
  backup.files.push({
    bucket,
    name,
    object,
    sha256: sha(contents),
    contents: contents.toString("base64"),
  });
});
for (const media of backup.tables.painting_media)
  if (!media.storage_path.startsWith("/"))
    assert(backup.files.some((f) => f.name === media.storage_path));
const out = join(
  root,
  "assets-" + backup.createdAt.replace(/[:.]/g, "-") + ".pgp",
);
const raw = Buffer.from(JSON.stringify(backup));
writeFileSync(out, encrypt(raw), { flag: "wx", mode: 0o600 });
const verified = decrypt(out);
assert(sha(verified) === sha(raw));
for (const f of JSON.parse(verified).files)
  assert.equal(sha(Buffer.from(f.contents, "base64")), f.sha256);
console.log(
  JSON.stringify({
    out,
    sha256: sha(readFileSync(out)),
    buckets: buckets.map((b) => [
      b.name,
      b.public,
      list.filter((f) => f.bucket === b.name).length,
    ]),
    objects: list.length,
    tables: tables.length,
    rows: Object.values(backup.tables).reduce((s, t) => s + t.length, 0),
  }),
);
