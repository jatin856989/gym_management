// Runs Vitest from the folder's true path. On Windows, starting it from "e:\" instead of
// "E:\" makes Node load Vitest twice, and then no test runs.
import { spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const real = realpathSync.native(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."));
const root = real.replace(/^[a-z]:/, (d) => d.toUpperCase());
// Each run gets its own cache, so runs side by side don't delete each other's files.
const cache = mkdtempSync(path.join(tmpdir(), "gym-vitest-"));
const r = spawnSync(process.execPath, [path.join(root, "node_modules/vitest/vitest.mjs"), "run", ...process.argv.slice(2)], { cwd: root, stdio: "inherit", env: { ...process.env, VITEST_CACHE_DIR: cache } });
rmSync(cache, { recursive: true, force: true });
process.exit(r.status ?? 1);
