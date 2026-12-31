import { test } from "node:test";
import assert from "node:assert/strict";
import { demo, model, sample, repoFrom } from "../src/model.js";

test("accepts clone URLs or names only", () => {
  assert.equal(
    repoFrom("https://github.com/karthikbingi9/GitVerse.git"),
    "karthikbingi9/GitVerse",
  );
  assert.equal(repoFrom("a/b/"), "a/b");
  for (const bad of [
    "http://other.invalid/a/b",
    "a/b/tree/main",
    "../foo",
    "a/..",
    "a/b?q=x",
    "a//b",
  ])
    assert.throws(() => repoFrom(bad));
});
test("each sample snapshot is internally consistent and deterministic", () => {
  let count = 0;
  for (const i of demo.frames.keys()) {
    const data = sample(i);
    const snapshot = model(data);
    assert.ok(snapshot.files.length >= count);
    count = snapshot.files.length;
    const paths = new Set(snapshot.files.map((f) => f.path));
    assert.equal(paths.size, count);
    assert.deepEqual(snapshot, model(sample(i)));
    for (const f of snapshot.files) {
      assert.ok(f.deps.every((p) => paths.has(p) && p !== f.path));
      assert.ok([f.x, f.z, f.h].every(Number.isFinite));
    }
  }
});
test("color modes preserve geometry, counts and line totals", () => {
  const data = sample(13);
  const geometry = (city) => city.files.map(({ x, z, h }) => [x, z, h]);
  const base = model(data);
  for (const mode of ["Complexity", "Contributor", "Language", "Activity"]) {
    const city = model(data, mode);
    assert.deepEqual(geometry(base), geometry(city));
    assert.equal(
      city.legend.reduce((n, k) => n + k.count, 0),
      city.files.length,
    );
    assert.equal(
      city.lines,
      data.files.reduce((n, f) => n + f.lines, 0),
    );
  }
});
test("shared roots and overflow districts do not lose files", () => {
  const files = Array.from({ length: 12 }, (_, i) => ({
    path: "src/group" + i + "/main.py",
    lines: 0,
    deps: [],
  }));
  const city = model({ files });
  assert.equal(city.districts.length, 8);
  assert.equal(city.districts.flatMap((d) => d.list).length, 12);
  assert.ok(city.files.every((f) => f.h > 0));
  assert.equal(model({ files: files.slice(0, 1) }).files[0].district, "Root");
});

test("all districts share the same line scale, regardless of folder order", () => {
  const city = model({
    files: [
      ["a/small.js", 50],
      ["a/medium.js", 75],
      ["b/tiny.js", 1],
      ["b/largest.js", 300],
    ].map(([path, lines]) => ({ path, lines, deps: [] })),
  });
  const [small, medium, tiny, largest] = city.files;
  assert.ok(tiny.h < small.h && small.h < medium.h && medium.h < largest.h);
});
