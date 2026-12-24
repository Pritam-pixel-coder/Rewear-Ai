import test from "node:test";
import assert from "node:assert/strict";
import { evaluate, suggest } from "../lib/outfits.ts";
import { samples } from "../lib/catalog.ts";
test("scoring weights, duplicates and outfit constraints", () => {
  const candidate = {
    id: "new",
    name: "Knit",
    color: "Black",
    category: "Tops",
    season: "All year",
  };
  const review = evaluate(candidate, samples);
  assert.deepEqual(
    review.parts.map((x) => x.max),
    [40, 30, 15, 15],
  );
  assert.ok(review.similar.length > 0);
  assert.ok(review.score <= 100 && review.score >= 0);
  assert.equal(evaluate(candidate, []).score, 30);
  for (const set of review.combos)
    assert.equal(new Set(set.map((p) => p.category)).size, 3);
  assert.equal(
    evaluate({ ...candidate, category: "Accessories" }, samples).score,
    95,
  );
  assert.equal(
    evaluate({ ...candidate, category: "Accessories" }, [
      ...samples,
      { ...samples[1], id: "extra" },
    ]).score,
    100,
  );
});
test("stylist respects anchors, weather and inventory", () => {
  const result = suggest(samples, "cold office", samples[1]);
  assert.equal(result.ids[0], "61");
  assert.ok(result.ids.includes("56"));
  assert.ok(result.ids.every((id) => samples.some((p) => p.id === id)));
  assert.deepEqual(suggest([], "").ids, []);
});
import { dominant } from "../lib/color.ts";
test("local color estimate ignores transparency", () => {
  assert.equal(
    dominant(new Uint8ClampedArray([0, 0, 0, 0, 34, 43, 73, 255])),
    "Navy",
  );
  assert.equal(dominant(new Uint8ClampedArray()), "");
});
