// The private key is passphrase protected. Windows DPAPI seals the random
// passphrase for the current Windows account. Only the public key goes to SQL.
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

export const root = resolve(
  process.env.ABE_RECOVERY_DIR ||
    join(homedir(), "Documents", "ArtbyElyzaveta", "PrivateRecovery"),
);
assert(
  !root.toLowerCase().startsWith(process.cwd().toLowerCase() + sep) &&
    root !== process.cwd(),
);
const home = join(root, "keys");
const sealed = join(home, "unlock.dpapi");
const pub = join(home, "backup-public.pgp");
const exe = process.env.ABE_GPG || "C:/Program Files/Git/usr/bin/gpg.exe";
function protect(bytes, op) {
  const r = spawnSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      "Add-Type -AssemblyName System.Security; $b=[Convert]::FromBase64String([Console]::ReadLine()); [Console]::Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::" +
        op +
        "($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)))",
    ],
    { input: bytes.toString("base64") + "\n", windowsHide: true },
  );
  if (r.status !== 0 || !r.stdout.length)
    throw Error("Windows user key protection failed");
  return Buffer.from(r.stdout.toString(), "base64");
}
let pass;
const gpgPath = (file) =>
  resolve(file)
    .replaceAll("\\", "/")
    .replace(/^([A-Za-z]):\//, (_, letter) => "/" + letter.toLowerCase() + "/");
function gpg(args, input, unlock = false) {
  const cmd = [
    "--homedir",
    gpgPath(home),
    "--batch",
    "--no-tty",
    "--pinentry-mode",
    "loopback",
  ];
  if (unlock) {
    pass ??= protect(readFileSync(sealed), "Unprotect");
    input = Buffer.concat([pass, Buffer.from("\n")]);
    cmd.push("--passphrase-fd", "0");
  }
  const r = spawnSync(exe, [...cmd, ...args], {
    input,
    windowsHide: true,
    maxBuffer: 512 * 1024 * 1024,
  });
  if (r.status !== 0)
    throw Error("GnuPG failed: " + r.stderr?.toString().slice(-245));
  return r.stdout;
}
const name = "Art by Elyzaveta Recovery";
export function encrypt(bytes) {
  assert(existsSync(pub));
  return gpg(
    [
      "--trust-model",
      "always",
      "--compress-algo",
      "zlib",
      "--cipher-algo",
      "AES256",
      "-r",
      name,
      "--encrypt",
    ],
    bytes,
  );
}
export function decrypt(file) {
  return gpg(["--decrypt", gpgPath(file)], null, true);
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  mkdirSync(home, { recursive: true, mode: 0o700 });
  if (!existsSync(sealed)) {
    writeFileSync(
      sealed,
      protect(Buffer.from(randomBytes(36).toString("base64")), "Protect"),
      { flag: "wx", mode: 0o600 },
    );
  }
  if (!existsSync(pub)) {
    const list = () => gpg(["--with-colons", "--list-secret-keys"]).toString();
    if (!list().includes("sec:"))
      gpg(["--quick-gen-key", name, "rsa3072", "cert", "0"], null, true);
    const fpr = list()
      .split("\n")
      .find((l) => l.startsWith("fpr:"))
      .split(":")[9];
    if (!list().includes("ssb:"))
      gpg(["--quick-add-key", fpr, "rsa3072", "encr", "0"], null, true);
    writeFileSync(pub, gpg(["--export", fpr]), { flag: "wx" });
  }
  const plain = randomBytes(64),
    test = join(home, "roundtrip.pgp");
  writeFileSync(test, encrypt(plain));
  assert(decrypt(test).equals(plain));
  console.log(
    "Recovery key available, DPAPI and encryption round-trip passed",
    root,
  );
}
