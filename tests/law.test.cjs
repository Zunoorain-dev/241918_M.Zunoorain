const test = require("node:test"),
  assert = require("node:assert/strict");
const L = require("../dist/logic");
test("rejects bad rules", () => {
  for (const s of [
    "X: COPY <- WRIT &",
    "X: COPY <- WRIT & !WRIT",
    "X: COPY <- WRIT WRIT",
  ])
    assert.throws(() => L.parse(s), /column/);
});
test("circular letters are not grounded", () =>
  assert.deepEqual(
    L.origin(
      ["COPY", "WRIT"],
      [L.parse("A: COPY <- WRIT"), L.parse("B: WRIT <- COPY")],
    ).unexplained,
    ["COPY", "WRIT"],
  ));
test("cycle is reported", () => {
  const r = L.explore([], [L.parse("A: COPY <- !COPY")]);
  assert.equal(r.accepted, false);
  assert.deepEqual(r.witness.loop, { path: [], cycle: ["COPY", "COPY"] });
});
test("minimum support", () =>
  assert.deepEqual(L.support(["BELL"], "BELL", L.compile()), ["R1"]));
