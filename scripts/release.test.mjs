import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/lib/release.ts", import.meta.url), "utf8");
const load = new Function("exports", "fetch", ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021 },
}).outputText);

async function check(tag, status = 200) {
  const api = {};
  load(api, async () => ({ ok: status === 200, json: async () => ({ tag_name: tag }) }));
  return api.checkRelease("0.2.9");
}

test("update checks compare numeric versions and link to the exact release", async () => {
  for (const tag of ["v0.2.10", "v0.3.0", "v1.0.0"]) {
    const note = await check(tag);
    assert.equal(note.url, "https://github.com/iamejaaz/alter/releases/tag/" + tag);
    assert.equal(note.ok, true);
  }
  for (const tag of ["v0.2.9", "v0.1.10"]) {
    const note = await check(tag);
    assert.equal(note.url, undefined);
    assert.equal(note.ok, true);
  }
});

test("failed checks only offer the official download page", async () => {
  for (const note of [await check("v0.2.10", 403), await check(null), await check("v0.2.10/../other")]) {
    assert.equal(note.ok, false);
    assert.equal(note.url, "https://github.com/iamejaaz/alter/releases/latest");
  }
});
