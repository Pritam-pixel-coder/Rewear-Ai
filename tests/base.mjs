import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
test("strict project with app router", () => {
  assert.match(fs.readFileSync("tsconfig.json", "utf8"), /"strict": true/);
  assert.ok(fs.existsSync("app/page.tsx"));
});
