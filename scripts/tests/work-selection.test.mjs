// node --test scripts/tests/work-selection.test.mjs  (Node ≥ 22.18 runs the TypeScript modules directly)
import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SELECTION_COUNT, selectWork } from "../../src/lib/work-selection.ts";
import { categoryFilters, withAllCategories } from "../../src/lib/work-filters.ts";

const published = Array.from({ length: 9 }, (_, i) => ({ id: `p${i + 1}`, number: String(i + 1).padStart(2, "0"), name: `P${i + 1}`, category: i < 2 ? "brand" : i < 5 ? "camp" : "cont" }));
const ids = (list) => list.map((p) => p.id);

test("not chosen yet (missing or null): the first six published projects", () => {
  assert.equal(DEFAULT_SELECTION_COUNT, 6);
  assert.deepEqual(ids(selectWork(published, undefined)), ["p1", "p2", "p3", "p4", "p5", "p6"]);
  assert.deepEqual(ids(selectWork(published, null)), ["p1", "p2", "p3", "p4", "p5", "p6"]);
  assert.deepEqual(ids(selectWork(published.slice(0, 3), null)), ["p1", "p2", "p3"]);
});

test("an explicitly empty selection stays empty", () => {
  assert.deepEqual(selectWork(published, []), []);
});

test("chosen ids keep their order; deleted or unpublished ids and repeats are skipped", () => {
  assert.deepEqual(ids(selectWork(published, ["p7", "p2", "gone", "p2", "p9"])), ["p7", "p2", "p9"]);
  assert.deepEqual(selectWork(published, ["gone"]), []);
});

test("the selection is numbered in its own order", () => {
  assert.deepEqual(selectWork(published, ["p9", "p3"]).map((p) => p.number), ["01", "02"]);
});

test("filters: All first, then only the categories that have projects, with the dashboard labels and counts", () => {
  const labels = [{ id: "all", label: "All" }, { id: "brand", label: "Branding & Identity" }, { id: "camp", label: "Campaigns" }, { id: "dig", label: "Digital" }, { id: "cont", label: "Content & Production" }];
  assert.deepEqual(categoryFilters(published, labels), [
    { id: "all", label: "All", count: 9 },
    { id: "brand", label: "Branding & Identity", count: 2 },
    { id: "camp", label: "Campaigns", count: 3 },
    { id: "cont", label: "Content & Production", count: 4 },
  ]);
  assert.deepEqual(categoryFilters([], labels), [{ id: "all", label: "All", count: 0 }]);
  // a category missing from the saved labels still gets a filter, with its default label
  assert.deepEqual(categoryFilters([{ category: "dig" }], [{ id: "all", label: "Everything" }]), [{ id: "all", label: "Everything", count: 1 }, { id: "dig", label: "Digital", count: 1 }]);
});

test("filters: Photography, added after the filters were first saved, sits just before the production category with its default label", () => {
  const saved = [{ id: "all", label: "All" }, { id: "brand", label: "Branding & Identity" }, { id: "camp", label: "Campaigns" }, { id: "dig", label: "Digital" }, { id: "cont", label: "Content & Production" }];
  assert.deepEqual(withAllCategories(saved).map((c) => c.id), ["all", "brand", "camp", "dig", "photo", "cont"]);
  assert.equal(withAllCategories(saved).find((c) => c.id === "photo").label, "Photography");
  // saved labels and their order are kept; nothing is added twice
  const renamed = [{ id: "all", label: "All" }, { id: "cont", label: "Production" }, { id: "photo", label: "Photoshoots" }, { id: "brand", label: "Identity" }, { id: "camp", label: "Campaigns" }, { id: "dig", label: "Digital" }];
  assert.deepEqual(withAllCategories(renamed), renamed);
  // nothing changes on the page until a project is moved to the new category
  const projects = [{ category: "brand" }, { category: "cont" }, { category: "cont" }];
  assert.deepEqual(categoryFilters(projects, saved).map((c) => c.id), ["all", "brand", "cont"]);
  assert.deepEqual(categoryFilters([...projects, { category: "photo" }], saved).slice(-2), [{ id: "photo", label: "Photography", count: 1 }, { id: "cont", label: "Content & Production", count: 2 }]);
});
