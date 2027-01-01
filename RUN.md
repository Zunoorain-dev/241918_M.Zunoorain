# Postmark: run in VS Code (Terminal > New Terminal, Node 22.12+ or 24)
    npm ci
    npm run check
    npm run build
    npm test
    npm start          # http://127.0.0.1:3000  (clerk-local, inspector-local, judge-local)
Second terminal:
    npm run smoke
    node scripts/ruling.cjs data/quay.json plan
    node scripts/field.cjs data/morning.json harbour
    node scripts/replay.cjs exports/harbour.json
Independent checker (write claim.json first, for example
{"type":"support","register":["BELL"],"letter":"BELL","steps":["R1"]}):
    node scripts/check.cjs YOUR_CHARTER.json claim.json
Mirror charter (PowerShell), after stopping the server:
    $env:CHARTER_FILE="data/mirror.json"; $env:DB_FILE="mirror.sqlite"; npm start
Second terminal:
    $env:CHARTER_FILE="data/mirror.json"; node scripts/field.cjs data/evening.json dusk
Docker:
    node scripts/setup.cjs
    docker build -t postmark:local .
    docker compose up --no-build -d --wait

# What was changed
- src/logic.ts: strict parser with column diagnostics, grounding with negative tests settled first,
  minimum support, cycle detection, ranks and witnesses, permit search over all starts and losses.
- scripts/check.cjs: independent checker. tests/law.test.cjs: new tests.

# Results
- quay: Unique grounded (2 fixed, 1 grounded); operational review fails without permits;
  best permits A, D (cost 5, longest run 10).
- mirror: No fixed register; No guarantee.
- check, build, 14 tests and smoke passed (default SQL.js profile). Docker was not run.

# Not completed or not verified
Browser editor/import, Part B additions, Part C additions (locking, jobs, tracing, load report),
Part D, the 36-test target and the written exhibits. Starter features there are unchanged and unaudited.
