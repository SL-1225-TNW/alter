import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/lib/store.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021 },
});
const load = new Function("exports", "require", "window", "localStorage", outputText);

for (const [baseUrl, apiKey, provider] of [
  ["codex://local", "", "Codex"],
  ["claude-code://local", "", "Claude Code"],
  ["claude-code://local", "fixture", "Claude Code (API)"],
]) {
  test(`${provider} preserves a local connection name after restarting`, () => {
    const store = {};
    const saved = new Map();
    load(store, () => ({}), { addEventListener() {} }, {
      getItem: key => saved.get(key),
      setItem: (key, value) => saved.set(key, value),
    });
    const name = "Personal account";
    const connection = { id: "test", name, baseUrl, apiKey, model: "selected-model" };
    store.storage.saveSettings({ connections: [connection], activeConnectionId: connection.id });
    const [after] = store.storage.loadSettings().connections;
    assert.deepEqual(after, connection);
    assert.equal(store.connectionLabel(after), name + " · " + provider);
    assert.equal(store.connectionLabel({ ...after, name: provider }), provider);
  });
}
