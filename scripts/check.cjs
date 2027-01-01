// Independent checker: imports nothing from the interpreter.
// node scripts/check.cjs charter.json claim.json
const fs = require("node:fs");
const [c, q] = process.argv
  .slice(2)
  .map((f) => JSON.parse(fs.readFileSync(f, "utf8")));
const S = new Set(q.register);
const rules = c.rules.map((line) => {
  const [id, rest] = line.split(":");
  const [head, body] = rest.split("<-").map((x) => x.trim());
  const t = body === "TRUE" ? [] : body.split("&").map((x) => x.trim());
  return {
    id: id.trim(),
    head,
    yes: t.filter((x) => x[0] !== "!"),
    no: t.filter((x) => x[0] === "!").map((x) => x.slice(1)),
  };
});
const out = (ok, at) => {
  console.log(JSON.stringify({ ok, at }));
  process.exit(ok ? 0 : 1);
};
const open = (r) => r.no.every((x) => !S.has(x));
for (const l of c.letters)
  if (
    rules.some(
      (r) => r.head === l && open(r) && r.yes.every((x) => S.has(x)),
    ) !== S.has(l)
  )
    out(false, "register");
if (q.type === "support") {
  const got = new Set();
  q.steps.forEach((id, i) => {
    const r = rules.find((x) => x.id === id);
    if (!r || !open(r) || !r.yes.every((x) => got.has(x)))
      out(false, `steps[${i}]`);
    got.add(r.head);
  });
  out(got.has(q.letter), "letter");
}
if (q.type === "circular") {
  const U = new Set(q.set);
  if (!U.size || q.set.some((x) => !S.has(x))) out(false, "set");
  for (const r of rules)
    if (
      U.has(r.head) &&
      open(r) &&
      r.yes.every((x) => S.has(x)) &&
      !r.yes.some((x) => U.has(x))
    )
      out(false, "set: " + r.id);
  out(true, null);
}
out(false, "type");
