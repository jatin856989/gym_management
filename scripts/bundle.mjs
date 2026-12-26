// Bundles the worker and migration runner for the server image. argon2 is native, so it stays a normal package.
import { build } from "esbuild";
await build({ entryPoints: { worker: "scripts/worker.ts", migrate: "scripts/migrate-prod.ts" }, outdir: "dist", outExtension: { ".js": ".mjs" }, bundle: true, platform: "node", target: "node22", format: "esm", external: ["argon2", "pg-native"], banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" }, logLevel: "warning" });
