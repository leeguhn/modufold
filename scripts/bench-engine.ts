/** Times the browser engine on every recorded reference scene (median of 5 runs). */
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { runKirigamiEngine } from "../src/engine/index.ts";
import { loadReferenceScenes } from "../tests/engine/reference-scenes.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const RUNS = 5;
let slowest = { name: "", ms: 0 };
for (const scene of await loadReferenceScenes(repoRoot)) {
  const { request } = JSON.parse(await readFile(`${repoRoot}tests/fixtures/engine/${scene.name}.json`, "utf8"));
  const times: number[] = [];
  let ok = false;
  for (let run = 0; run < RUNS; run += 1) {
    const started = performance.now();
    ok = runKirigamiEngine(request).ok;
    times.push(performance.now() - started);
  }
  const median = times.sort((a, b) => a - b)[Math.floor(RUNS / 2)]!;
  if (median > slowest.ms) slowest = { name: scene.name, ms: median };
  console.log(`${scene.name.padEnd(36)} ${median.toFixed(2).padStart(8)} ms ${ok ? "" : "(engine failure)"}`);
}
console.log(`slowest: ${slowest.name} ${slowest.ms.toFixed(2)} ms`);
