# AGENTS.md

Rules for coding agents in this repo. Read [`context.md`](context.md) first: it holds the map, commands,
release steps, banned approaches and known limits. Do not copy those here; update them there.

## How to work

- SCMC: Simple, Clear, Modular, Consistent. Make the smallest complete change; reuse existing code; keep each
  rule in one place; no speculative abstraction.
- Look at the current code and find the root cause before editing. Leave unrelated files and other people's
  uncommitted work alone; stage files by name.
- Keep existing behaviour, stored data and privacy intact. Photos and face data never leave the browser.
- Decide routine, reversible things yourself. Ask only when intent, a needed fact or permission is missing.

## Done means verified

- Run `npm run lint && npm run test:all`, then open the changed page in a real browser.
- For UI, look at the screenshots yourself at 390, 768 and 1440 px.
- After changing a vision rule or threshold, re-run every earlier test image, not only the one that failed.
- Never report a check that did not run as passed. Say what was tested on synthetic images or a fake camera
  only, and check a sub-agent's results yourself or label them as unchecked.

## Release

- A push to `main` publishes the site. Commit and push only when the owner asks; passing tests is not permission.
- After a push, wait for CI and the Pages deploy, then test the live page.

## Communication

- Code, comments, file contents and commit messages in English. Replies to the owner in simple Mandarin.
- Do not ask the owner to run commands: run them, and give a link or a result.
- Report what changed, what it means for the owner, progress towards the goal, and what is still unverified.
- End every final reply with four next-step options A, B, C, D: concrete, recommended one first. Offering an
  option is not authorization.
