import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const engineDir = path.resolve(import.meta.dirname, "../../src/engine");

test("the engine imports no DOM, Three.js or editor code", async () => {
  const files = await readdir(engineDir);
  assert.ok(files.length > 0);
  for (const file of files) {
    const text = await readFile(path.join(engineDir, file), "utf8");
    assert.doesNotMatch(text, /from "three"|document\.|window\./, file);
    for (const match of text.matchAll(/from "\.\.\/editor\/([^"]+)"/g)) assert.equal(match[1], "protocol.ts", file);
  }
});
