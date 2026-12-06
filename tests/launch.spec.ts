import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

// Run before going live: `npm run test:launch`. Fails while any placeholder is left in the site.
test.skip(!process.env.LAUNCH_CHECK, "launch check only runs with LAUNCH_CHECK=1");

function htmlFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name === "node_modules" || e.name.startsWith(".") || e.name === "tests") return [];
    const p = path.join(dir, e.name);
    return e.isDirectory() ? htmlFiles(p) : p.endsWith(".html") ? [p] : [];
  });
}

test("no placeholders are left in the site", () => {
  const left = htmlFiles(".").filter((f) => /_TODO|TODO-|REPLACE/.test(fs.readFileSync(f, "utf8")));
  expect(left).toEqual([]);
});
