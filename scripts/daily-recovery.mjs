// Copy to the protected recovery folder with schedule-recovery.ps1.
import { appendFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

const vault = fileURLToPath(new URL(".", import.meta.url));
const expected = JSON.parse(
  readFileSync(join(vault, "daily-manifest.json"), "utf8"),
);
function record(message) {
  appendFileSync(
    join(vault, "daily-recovery.log"),
    new Date().toISOString() + " " + message + "\n",
  );
}
for (const file of [
  "scripts/recovery-assets.mjs",
  "scripts/recovery-key.mjs",
  "lib/supabase/database.types.ts",
  "package-lock.json",
]) {
  if (
    createHash("sha256").update(readFileSync(file)).digest("hex") !==
    expected[file]
  ) {
    record("Review changed backup sources before rescheduling");
    process.exit(2);
  }
}
const env = { ...process.env, ABE_RECOVERY_DIR: vault };
for (const key of [
  "ABE_GPG",
  "SUPABASE_SECRET_KEY",
  "NODE_OPTIONS",
  "NODE_PATH",
])
  delete env[key];
const job = spawnSync(process.execPath, ["scripts/recovery-assets.mjs"], {
  env,
  encoding: "utf8",
  windowsHide: true,
  timeout: 1800000,
});
if (job.status !== 0) {
  record("Backup failed. Run manually to diagnose.");
  process.exit(1);
}
const { sha256, objects, tables, rows, out } = JSON.parse(job.stdout);
record(JSON.stringify({ file: basename(out), sha256, objects, tables, rows }));
