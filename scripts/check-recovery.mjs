// Starts a disposable local PostgREST instance, serving only the isolated clone.
// Requires a local production build with no provider secrets. Never deploy this script.
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { localSupabaseConfig } from "./local-supabase.cjs";
import { root, decrypt } from "./recovery-key.mjs";
const [stamp, assets] = process.argv.slice(2);
assert(/^[0-9a-f]{16}$/.test(stamp) && /^assets-[\dTZ.-]+\.pgp$/.test(assets));
const local = localSupabaseConfig();
const database = "prelaunch_restore_" + stamp;
const container = "supabase_db_art-by-elyzaveta";
const proof = JSON.parse(
  readFileSync(join(root, stamp, "restore-proof.json"), "utf8"),
);
assert(
  proof.container === container &&
    proof.database === database &&
    proof.productionWrites === false &&
    proof.tables.length > 0 &&
    proof.tables.every((row) => row.checksumMatches),
);
const archive = join(root, "database-" + stamp + ".pgp");
assert.equal(
  createHash("sha256").update(readFileSync(archive)).digest("hex").slice(0, 16),
  stamp,
);
assert.equal(
  createHash("sha256").update(decrypt(archive)).digest("hex"),
  proof.snapshotSha256,
);
const name = "abe-rehearse-" + randomUUID().slice(0, 8);
const sql = (s) =>
  execFileSync(
    "docker",
    [
      "exec",
      "-i",
      container,
      "psql",
      "-X",
      "-U",
      "postgres",
      "-d",
      database,
      "-Atq",
      "-v",
      "ON_ERROR_STOP=1",
    ],
    { input: s, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] },
  ).trim();
assert.equal(sql("select current_database()"), database);
const url = new URL(local.DB_URL);
assert.equal(url.hostname, "127.0.0.1");
url.username = "authenticator";
url.hostname = container;
url.port = "5432";
url.pathname = "/" + database;
const origin = "http://127.0.0.1:3178";
const storage = JSON.parse(decrypt(join(root, assets)));
assert.equal(storage.id, "fhxgcvdwvagqnxgydyca");
const restored = new Map();
for (const f of storage.files) {
  const contents = Buffer.from(f.contents, "base64");
  assert.equal(createHash("sha256").update(contents).digest("hex"), f.sha256);
  restored.set(f.bucket + "/" + f.name, contents);
}
const objects = JSON.parse(
  sql("select json_agg(bucket_id||'/'||name) from storage.objects"),
);
assert(
  objects.every((key) => restored.has(key)) && objects.length === restored.size,
);
const gateway = createServer(async (req, res) => {
  try {
    const path = req.url;
    if (path.startsWith("/storage/v1/object/public/artwork-public/")) {
      const data = restored.get(
        decodeURIComponent(path.slice("/storage/v1/object/public/".length)),
      );
      if (data)
        return res.writeHead(200, { "content-type": "image/webp" }).end(data);
    }
    if (path.startsWith("/rest/v1/")) {
      const headers = { ...req.headers };
      delete headers.host;
      delete headers.connection;
      delete headers["content-length"];
      delete headers["accept-encoding"];
      const body = [];
      for await (const part of req) body.push(part);
      const reply = await fetch("http://127.0.0.1:3179" + path.slice(8), {
        headers,
        method: req.method,
        body: body.length ? Buffer.concat(body) : undefined,
        redirect: "error",
      });
      res
        .writeHead(reply.status, {
          "Content-Type":
            reply.headers.get("content-type") || "application/json",
          "content-range": reply.headers.get("content-range") || "*/*",
        })
        .end(Buffer.from(await reply.arrayBuffer()));
      return;
    }
    res.writeHead(404).end();
  } catch {
    res.writeHead(503).end();
  }
});
const read = async (path, options = {}) =>
  fetch(origin + path, {
    ...options,
    redirect: "manual",
    signal: AbortSignal.timeout(10000),
  });
const boundary = sql("select now()");
assert(/^[\d+: .-]+$/.test(boundary));
let server,
  started = false;
try {
  execFileSync(
    "docker",
    [
      "run",
      "--rm",
      "-d",
      "--name",
      name,
      "--network",
      "supabase_network_art-by-elyzaveta",
      "-p",
      "127.0.0.1:3179:3000",
      "-e",
      "PGRST_DB_URI",
      "-e",
      "PGRST_JWT_SECRET",
      "-e",
      "PGRST_DB_ANON_ROLE=anon",
      "-e",
      "PGRST_DB_SCHEMAS=public",
      "public.ecr.aws/supabase/postgrest:v16.1",
    ],
    {
      env: {
        ...process.env,
        PGRST_DB_URI: url.href,
        PGRST_JWT_SECRET: local.JWT_SECRET,
      },
      stdio: "pipe",
    },
  );
  started = true;
  await new Promise((resolve, reject) =>
    gateway.once("error", reject).listen(3177, "127.0.0.1", resolve),
  );
  const env = {
    ...process.env,
    NODE_ENV: "production",
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:3177",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: local.ANON_KEY,
    SUPABASE_SECRET_KEY: local.SERVICE_ROLE_KEY,
    NEXT_PUBLIC_SITE_URL: origin,
    SITE_URL: origin,
    STOREFRONT_MODE: "public",
    PREVIEW_GATE_ENABLED: "false",
    PAYMENT_MODE: "live",
    ENABLE_LIVE_CHECKOUT: "true",
    ENABLE_TEST_CHECKOUT: "false",
    ENABLE_DEMO_CHECKOUT: "false",
    ENABLE_SEARCH_INDEXING: "true",
    EMAIL_DELIVERY_MODE: "live",
  };
  for (const k of Object.keys(env))
    if (/STRIPE|SMTP|TRACK17|OUTBOX_TRIGGER|ADMIN_EMAIL/.test(k)) env[k] = "";
  // Invalid placeholders exercise the public checkout branch. Never pass provider credentials.
  env.STRIPE_LIVE_SECRET_KEY = "sk_" + "live_invalid_local_only";
  env.NEXT_PUBLIC_STRIPE_LIVE_PUBLISHABLE_KEY =
    "pk_" + "live_invalid_local_only";
  server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "3178",
    ],
    { env, windowsHide: true, stdio: "ignore" },
  );
  let ok = false;
  for (let i = 0; i < 25; i++) {
    await delay(650);
    if (
      await read("/api/health")
        .then((r) => r.ok)
        .catch(() => false)
    ) {
      ok = true;
      break;
    }
  }
  assert(ok, "Local PostgREST health failed");
  const held = JSON.parse(
    sql(
      "select coalesce(json_agg(json_build_object('id',id,'slug',slug)), '[]') from public.paintings where marketplace_hold and status='available'",
    ),
  );
  const home = await (await read("/")).text();
  assert(
    home.includes("Original oil paintings") &&
      !home.includes("Coming soon") &&
      !home.includes("private-review-"),
  );
  const redirect = await read("/home");
  assert(
    [307, 308].includes(redirect.status) &&
      new URL(redirect.headers.get("location"), origin).pathname === "/",
  );
  const robots = await (await read("/robots.txt")).text();
  assert(robots.includes("Allow: /") && robots.includes("Disallow: /admin"));
  const sitemap = await (await read("/sitemap.xml")).text();
  assert(
    !/private-review-|\/home</.test(sitemap) &&
      sitemap.includes("/shop<") &&
      held.every((row) => !sitemap.includes("/shop/" + row.slug + "<")),
  );
  const api = async (id) =>
    read("/api/checkout/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        paintingIds: [id],
        discountCodes: [],
        email: "local@example.test",
        delivery: "shipping",
      }),
    });
  const checkHold = async (id) => {
    assert.equal((await api(id)).status, 409);
    const response = await read("/api/checkout/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        paintingIds: [id],
        firstName: "Local",
        lastName: "Example",
        email: "local@example.test",
        phone: "0000000000",
        delivery: "collection",
        address: "",
        suburb: "",
        state: "",
        postcode: "",
        country: "",
        notes: "",
      }),
    });
    assert.equal(response.status, 409);
    assert.equal(
      (await response.json()).error,
      "This artwork is not available for purchase.",
    );
  };
  for (const item of held) assert.equal((await api(item.id)).status, 409);
  if (held.length) await checkHold(held[0].id);
  const checkout = await (await read("/checkout")).text();
  assert(
    checkout.includes(env.NEXT_PUBLIC_STRIPE_LIVE_PUBLISHABLE_KEY) &&
      !checkout.includes("sk_" + "live_"),
  );
  const demo = await read("/api/checkout/demo", { method: "POST" });
  assert(!demo.ok);
  const id = randomUUID(),
    slug = "local-rehearsal-" + id;
  try {
    sql(
      "begin;insert into public.paintings(id,slug,title,width_cm,height_cm,status,currency,price_cents,published_at) values ('" +
        id +
        "','" +
        slug +
        "','Isolated original',40,60,'available','AUD',31000,now()); insert into public.painting_media(painting_id,kind,storage_path,variant,width,height,position,alt_text,bytes,mime_type) values ('" +
        id +
        "','artwork','/" +
        slug +
        ".webp','main',40,60,0,'Local check',1000,'image/webp');commit;",
    );
    const quote = await api(id);
    assert.equal(quote.status, 200);
    const amount = await quote.json();
    assert.equal(amount.totalCents, 33000);
    const product = await (await read("/shop/" + slug)).text();
    assert(
      product.includes("application/ld+json") &&
        product.includes('"price":"310.00"'),
    );
    assert((await (await read("/sitemap.xml")).text()).includes(slug));
    sql(
      "update public.paintings set marketplace_hold=true where id='" +
        id +
        "';",
    );
    await checkHold(id);
    assert(!(await (await read("/sitemap.xml")).text()).includes(slug));
  } finally {
    sql(
      "delete from public.paintings where id='" +
        id +
        "' and slug='" +
        slug +
        "';",
    );
  }
  const image = storage.files.find((f) => f.bucket === "artwork-public");
  const served = await fetch(
    "http://127.0.0.1:3177/storage/v1/object/public/artwork-public/" +
      image.name,
  );
  assert.equal(
    createHash("sha256")
      .update(Buffer.from(await served.arrayBuffer()))
      .digest("hex"),
    image.sha256,
  );
  console.log({
    database,
    storageObjects: restored.size,
    homepage: true,
    redirect: redirect.status,
    robots: true,
    sitemap: true,
    quote: true,
    product: true,
    marketplaceBlock: 409,
    heldOriginals: held.length,
    checkoutGate: true,
    demoDisabled: demo.status,
    liveCredentials: false,
  });
} finally {
  server?.kill();
  gateway.close();
  if (started)
    execFileSync("docker", ["stop", "-t", "2", name], { stdio: "ignore" });
  sql(
    "delete from public.rate_limit_events where scope in ('checkout-quote','checkout') and created_at >= '" +
      boundary +
      "';",
  );
}
