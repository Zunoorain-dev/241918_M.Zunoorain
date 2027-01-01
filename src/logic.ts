import { readFileSync } from "node:fs";
import { BadRequestException } from "@nestjs/common";
export type Permit = { id: string; cost: number; cut?: string; add?: string };
export type Charter = {
  title: string;
  letters: string[];
  rules: string[];
  starts: string[][];
  required: string[];
  forbidden: string[];
  alarm: string[];
  permits: Permit[];
};
export const charter: Charter = JSON.parse(
  readFileSync(process.env.CHARTER_FILE || "data/quay.json", "utf8"),
);
export type Rule = { id: string; head: string; yes: string[]; no: string[] };
export function parse(line: string, index = 0): Rule {
  let at = 0;
  const fail = (why: string): never => {
    throw new BadRequestException(
      `Rule ${index + 1}, column ${at + 1}: ${why}`,
    );
  };
  const take = (re: RegExp, what: string) => {
    at += /^[ \t]*/.exec(line.slice(at))![0].length;
    const m = re.exec(line.slice(at)) ?? fail("expected " + what);
    at += m[0].length;
    return m[0];
  };
  const letter = (t: string) =>
    t !== "TRUE" && charter.letters.includes(t)
      ? t
      : fail("unknown letter " + t);
  const id = take(/^[A-Z][A-Z0-9]{0,11}/, "identifier");
  take(/^:/, ":");
  const head = letter(take(/^[A-Z]+/, "head"));
  take(/^<-/, "<-");
  const yes: string[] = [],
    no: string[] = [];
  if (!/^[ \t]*TRUE[ \t]*$/.test(line.slice(at))) {
    for (;;) {
      const t = take(/^!?[A-Z]+/, "literal");
      const name = letter(t.replace("!", ""));
      if (yes.includes(name) || no.includes(name))
        fail("repeated or opposing literal " + name);
      (t[0] === "!" ? no : yes).push(name);
      if (yes.length + no.length > 4) fail("more than four literals");
      if (/^[ \t]*$/.test(line.slice(at))) break;
      take(/^&/, "&");
    }
  }
  return { id, head, yes, no };
}
export function compile(ids: string[] = []) {
  const ps = ids.map((id) => charter.permits.find((p) => p.id === id));
  if (ps.some((p) => !p)) throw new BadRequestException("Unknown permit");
  const rules = charter.rules
    .map(parse)
    .filter((r) => !ps.some((p) => p?.cut === r.id));
  for (const p of ps)
    if (p?.add) rules.push({ id: "+" + p.id, head: p.add, yes: [], no: [] });
  return rules;
}
export const key = (a: string[]) =>
  charter.letters.map((l) => (a.includes(l) ? "1" : "0")).join("");
export const decode = (s: string) =>
  charter.letters.filter((l, i) => s[i] === "1");
export function fires(r: Rule, a: string[]) {
  return r.yes.every((x) => a.includes(x)) && r.no.every((x) => !a.includes(x));
}
export function enabled(a: string[], rules: Rule[]) {
  const heads = new Set(rules.filter((r) => fires(r, a)).map((r) => r.head));
  return charter.letters.filter((l) => heads.has(l) !== a.includes(l));
}
export function flip(a: string[], l: string) {
  return charter.letters.filter((x) => a.includes(x) !== (x === l));
}
// Grounding: negative tests are settled against the proposed register a.
export function origin(a: string[], rules: Rule[]) {
  const live = rules.filter((r) => !r.no.some((x) => a.includes(x)));
  const layers: string[][] = [];
  const seen: string[] = [];
  for (;;) {
    const next = a.filter(
      (x) =>
        !seen.includes(x) &&
        live.some((r) => r.head === x && r.yes.every((y) => seen.includes(y))),
    );
    if (!next.length) break;
    layers.push(next);
    seen.push(...next);
  }
  return { layers, unexplained: a.filter((x) => !seen.includes(x)) };
}
// Smallest rule set deriving the letter; ties by sorted identifiers.
export function support(a: string[], target: string, rules: Rule[]) {
  const live = rules
    .filter((r) => !r.no.some((x) => a.includes(x)))
    .sort((x, y) => (x.id < y.id ? -1 : 1));
  const search = (
    from: number,
    left: number,
    picked: Rule[],
  ): string[] | null => {
    if (!left) {
      const got = new Set<string>();
      for (let n = -1; n !== got.size;) {
        n = got.size;
        for (const r of picked)
          if (r.yes.every((y) => got.has(y))) got.add(r.head);
      }
      return got.has(target) ? picked.map((r) => r.id) : null;
    }
    for (let i = from; i < live.length; i++) {
      const found = search(i + 1, left - 1, [...picked, live[i]]);
      if (found) return found;
    }
    return null;
  };
  // A minimal derivation uses at most one rule per letter.
  for (let k = 1; k <= Math.min(live.length, charter.letters.length); k++) {
    const found = search(0, k, []);
    if (found) return found;
  }
  return null;
}
export function report(a: string[], rules: Rule[]) {
  const changes = enabled(a, rules),
    proof = origin(a, rules);
  return {
    bits: key(a),
    enabled: changes,
    proof,
    terminal: changes.length === 0,
    alarm: charter.alarm.every((x) => a.includes(x)),
    goal:
      charter.required.every((x) => a.includes(x)) &&
      !charter.forbidden.some((x) => a.includes(x)),
  };
}
export function catalogue(rules: Rule[]) {
  const fixed = [];
  for (let i = 0; i < 2 ** charter.letters.length; i++) {
    const a = decode(i.toString(2).padStart(charter.letters.length, "0"));
    if (!enabled(a, rules).length) fixed.push(report(a, rules));
  }
  return fixed;
}
export function explore(start: string[], rules: Rule[]) {
  const root = key(start);
  const edges: { from: string; to: string; letter: string }[] = [];
  const next = (s: string) =>
    enabled(decode(s), rules)
      .sort()
      .map((letter) => ({ from: s, to: key(flip(decode(s), letter)), letter }));
  const path = new Map([[root, ""]]);
  const route = new Map<string, string[]>([[root, []]]);
  const states = [root];
  for (const from of states)
    for (const e of next(from)) {
      edges.push(e);
      if (route.has(e.to)) continue;
      route.set(e.to, [...route.get(from)!, e.letter]);
      path.set(e.to, e.letter);
      states.push(e.to);
    }
  const terminal = states.filter((s) => !next(s).length);
  const alarms = states.filter((s) => report(decode(s), rules).alarm);
  const bad = terminal.filter((s) => {
    const r = report(decode(s), rules);
    return !r.goal || r.proof.unexplained.length > 0;
  });
  // Shortest path plus shortest cycle; ties by letter order, then earliest entry.
  let loop: { path: string[]; cycle: string[] } | null = null;
  for (const v of states) {
    const back: [string, string[]][] = [[v, []]];
    const seen = new Set<string>();
    search: for (const [s, word] of back)
      for (const e of next(s)) {
        if (e.to === v) {
          const c = { path: route.get(v)!, cycle: [...word, e.letter] };
          const size = (x: typeof c) => x.path.length + x.cycle.length;
          const text = (x: typeof c) => [...x.path, ...x.cycle].join(" ");
          if (
            !loop ||
            size(c) < size(loop) ||
            (size(c) === size(loop) && text(c) < text(loop))
          )
            loop = c;
          break search;
        }
        if (!seen.has(e.to)) {
          seen.add(e.to);
          back.push([e.to, [...word, e.letter]]);
        }
      }
  }
  const cycle = loop !== null;
  const rank: Record<string, number> = {};
  const height = (s: string): number =>
    (rank[s] ??= next(s).reduce((m, e) => Math.max(m, 1 + height(e.to)), 0));
  const depth = cycle ? null : height(root);
  const longest: string[] = [];
  if (!cycle)
    for (let s = root; rank[s] > 0;) {
      const e = next(s).find((x) => rank[x.to] === rank[s] - 1)!;
      longest.push(e.letter);
      s = e.to;
    }
  return {
    start: root,
    states,
    edges,
    terminal,
    alarms,
    cycle,
    depth,
    longest,
    rank: cycle ? null : rank,
    witness: {
      breach: alarms.length ? route.get(alarms[0])! : null,
      badTerminal: bad.length ? route.get(bad[0])! : null,
      loop,
    },
    accepted: !cycle && !alarms.length && !bad.length,
  };
}
export function analyse(ids: string[] = []) {
  const rules = compile(ids),
    fixed = catalogue(rules),
    runs = charter.starts.map((a) => explore(a, rules));
  const grounded = fixed.filter((f) => !f.proof.unexplained.length).length;
  const category = !fixed.length
    ? "No fixed register"
    : !grounded
      ? "Fixed but ungrounded"
      : grounded === 1
        ? "Unique grounded"
        : "Multiple grounded";
  return {
    category,
    counts: { fixed: fixed.length, grounded },
    fixed,
    runs,
    accepted: runs.every((r) => r.accepted),
  };
}
export function plan() {
  const cache = new Map<string, { ok: boolean; depth: number }>();
  const trial = (ids: string[]) => {
    const rules = compile(ids);
    const k = JSON.stringify(rules);
    if (!cache.has(k)) {
      const runs = charter.starts.map((a) => explore(a, rules));
      cache.set(k, {
        ok: runs.every((r) => r.accepted),
        depth: Math.max(...runs.map((r) => r.depth ?? 0)),
      });
    }
    return cache.get(k)!;
  };
  const answers: { ids: string[]; cost: number; depth: number }[] = [];
  for (let mask = 0; mask < 2 ** charter.permits.length; mask++) {
    const chosen = charter.permits.filter((_, i) => mask & (1 << i));
    const ids = chosen.map((p) => p.id).sort(),
      cost = chosen.reduce((n, p) => n + p.cost, 0);
    const results = [ids, ...ids.map((x) => ids.filter((y) => y !== x))].map(
      trial,
    );
    if (results.every((r) => r.ok))
      answers.push({
        ids,
        cost,
        depth: Math.max(...results.map((r) => r.depth)),
      });
  }
  return answers
    .sort(
      (a, b) =>
        a.cost - b.cost ||
        a.depth - b.depth ||
        a.ids.length - b.ids.length ||
        (a.ids.join(",") < b.ids.join(",") ? -1 : 1),
    )
    .slice(0, 8);
}
