import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import stamp from "../stamp.js";
test("the page points at the current files (if this fails, run: npm run stamp)", () => {
  const html = fs.readFileSync(stamp.page, "utf8");
  assert.equal(html, stamp.stamped());
  for (const f of ["app.css", "app.mjs", "setup.mjs", "account.mjs", "merge.mjs", "schedule.mjs", "progress.mjs", "quran.mjs"]) assert.match(html, new RegExp(`${f}\\?v=\\w{10}`));
});
