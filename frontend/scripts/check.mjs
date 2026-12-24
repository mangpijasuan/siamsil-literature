// Runs every frontend check and prints one line each; only a failing check shows its output (the last 40 lines).
//
//   npm run check          lint, types, unit tests and the production build, side by side
//   npm run check:all      the same, then every page in a browser (scripts/site-check.mjs)
import { spawn } from "node:child_process";

const run = (name, args) => new Promise((resolve) => {
  const started = Date.now();
  let output = "";
  const child = spawn("npm", ["run", "--silent", ...args], { env: { ...process.env, FORCE_COLOR: "0", SIAMSIL_SITE_URL: process.env.SIAMSIL_SITE_URL ?? "https://siamsil.org" } });
  child.stdout.on("data", (data) => { output += data; });
  child.stderr.on("data", (data) => { output += data; });
  child.on("close", (code) => {
    console.log(`${code === 0 ? "ok  " : "FAIL"} ${name} (${Math.round((Date.now() - started) / 1000)}s)`);
    if (code !== 0) console.log(output.trimEnd().split("\n").slice(-40).join("\n"));
    resolve(code === 0);
  });
});

let passed = (await Promise.all([run("lint", ["lint"]), run("types", ["typecheck"]), run("unit tests", ["test"]), run("build", ["build"])])).every(Boolean);
if (passed && process.argv.includes("--site")) passed = await run("pages in a browser", ["check:site"]);
process.exitCode = passed ? 0 : 1;
