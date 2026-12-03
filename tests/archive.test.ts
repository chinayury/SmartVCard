import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../scripts/make-archive.mjs", import.meta.url));
const delivery = ["LICENSE", "NOTICE", ".dockerignore", "Dockerfile", "docker-compose.yml", "deploy/nginx.conf"];

test("delivery ZIP keeps the root template and skips nested local files and linked directories", (t) => {
 const root = mkdtempSync(join(tmpdir(), "smart-vcard-archive-"));
 t.after(() => rmSync(root, { recursive: true, force: true }));
 const keep = [...delivery, ".env.example", "docs/说明.md", "src/config.ts", "public/environment.svg"];
 const omit = [
  "docs/.env", "docs/sub/.ENV.local", "src/.env.example", "public/config.json",
  "tests/SmartVCard-secrets/notes.txt", "scripts/sample.PEM", "docs/sample.key",
  "src/sample.p12", "public/sample.pfx", "docs/build.log", "docs/.git/config",
  "docs/node_modules/sample/index.js", "outside/linked.txt", "deploy/local.conf",
 ];
 for (const name of [...keep, ...omit]) {
  const path = join(root, name);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, "fixture");
 }
 symlinkSync(join(root, "outside"), join(root, "docs", "link"), process.platform === "win32" ? "junction" : "dir");
 execFileSync(process.execPath, [script], { cwd: root });
 const archives = readdirSync(root).filter((name) => name.endsWith(".zip"));
 assert.equal(archives.length, 1);
 const zip = readFileSync(join(root, archives[0]));
 // ZIP stores entry names verbatim in UTF-8 even when file contents are compressed.
 for (const name of keep) assert.ok(zip.includes(name), `missing ${name}`);
 for (const name of [...omit, "docs/link/linked.txt"]) assert.ok(!zip.includes(name), `unexpected ${name}`);
});

test("delivery ZIP refuses missing notices and a linked deployment directory", (t) => {
 const root = mkdtempSync(join(tmpdir(), "smart-vcard-incomplete-"));
 t.after(() => rmSync(root, { recursive: true, force: true }));
 const run = () => execFileSync(process.execPath, [script], { cwd: root, stdio: "pipe" });
 for (const name of delivery.filter((name) => name !== "NOTICE")) {
  mkdirSync(dirname(join(root, name)), { recursive: true });
  writeFileSync(join(root, name), "fixture");
 }
 assert.throws(run, /Missing or linked delivery file: NOTICE/);
 writeFileSync(join(root, "NOTICE"), "fixture");
 renameSync(join(root, "deploy"), join(root, "outside"));
 symlinkSync(join(root, "outside"), join(root, "deploy"), process.platform === "win32" ? "junction" : "dir");
 assert.throws(run, /Missing or linked delivery file: deploy\/nginx\.conf/);
 assert.equal(readdirSync(root).some((name) => name.endsWith(".zip")), false);
});
