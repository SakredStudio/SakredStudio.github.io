// The path from a push to the live site (review of 2026-12-18, finding B4): `npm test` must really run the
// tests on the Node version the deploy uses, and the deploy must run them before it builds and publishes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

test("npm test names test files, not folders (Node 22 refuses folders), and misses no test file", () => {
  const script: string = JSON.parse(read("package.json")).scripts.test;
  const args = script.replace(/^node --test\s+/, "").split(/\s+/);
  assert.ok(script.startsWith("node --test "), script);
  for (const a of args) assert.match(a, /\*\.(ts|mjs)$/, `"${a}" must be a file pattern`);
  // every test file in the repo is matched by one of the patterns
  const folders: Record<string, string> = { "tests": ".ts", "worker/go/tests": ".mjs", "worker/fandrop-ai/tests": ".mjs" };
  for (const [dir, ext] of Object.entries(folders)) {
    let names: string[] = [];
    try { names = readdirSync(join(root, dir)); } catch { continue; }
    const files = names.filter((n) => /\.test\.(ts|mjs)$/.test(n));
    if (!files.length) continue;
    assert.ok(files.every((n) => n.endsWith(ext)), `${dir} holds only ${ext} tests`);
    assert.ok(args.includes(`${dir}/*${ext}`), `npm test runs ${dir}/*${ext}`);
  }
});

test("the deploy uses Node 22 and runs the tests and the drops check before the build", () => {
  const yml = read(".github/workflows/deploy.yml");
  assert.match(yml, /node-version:\s*22\b/);
  const steps = [...yml.matchAll(/^\s*- run:\s*(.+?)\s*$/gm)].map((m) => m[1]);
  const at = (cmd: string) => steps.indexOf(cmd);
  assert.ok(at("npm ci") >= 0 && at("npm test") > at("npm ci"), steps.join(" | "));
  assert.ok(at("npm run check:drops") > at("npm ci"), steps.join(" | "));
  assert.ok(at("npm run build") > at("npm test") && at("npm run build") > at("npm run check:drops"), "nothing is built or published before the tests pass");
});

test("C2: nothing invites anyone to put the Anthropic key in a VITE_ variable (Vite publishes those to every visitor)", () => {
  const walk = (dir: string): string[] => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? (["node_modules", "dist", ".git"].includes(d.name) ? [] : walk(join(dir, d.name))) : [join(dir, d.name)]);
  const files = [...walk("src"), ".env.example", "vite.config.ts", "index.html"];
  const hits = files.filter((f) => { try { return /VITE_[A-Z_]*(ANTHROPIC|API_KEY|SECRET)/.test(read(f)); } catch { return false; } });
  assert.deepEqual(hits, []);
  assert.match(read(".env.example"), /Worker/, "the sample file says where the key lives instead");
});
