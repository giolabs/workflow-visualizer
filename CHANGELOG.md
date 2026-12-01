# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow semver.
Pre-releases (`-beta.N`, `-rc.N`) are for trying a version before it is declared stable.

## [Unreleased]

### Added
- The isometric flow: `/flow` on the live rack server draws the session as a 3D diagram
  (`web/flow.html`, Isoflow from esm.sh): one band per architecture layer (UI, API, services,
  domain, data, infra, tests, docs, config, other), decided per file by its folders and suffix
  (`hooks/flow.ts`, `layerOf`), the files each agent read or edited as cubes, and every agent as a
  cube on the layer it touched last, wired to that file (solid while it runs, dotted once done) and
  to the orchestrator. Pushed with the rack state every second, so it redraws live; a legend lists
  files, agents and cost per band; past 10 files per layer or 12 agents per band a `+N` cube stands
  for the rest. The rack page links to it. Isoflow's own `window.alert` on an invalid model is
  turned into a note on the page so a bad push never blocks the browser.

### Security
- Both live pages are served under a Content-Security-Policy. The flow page runs third-party code
  (Isoflow, React) in the origin that reads the state, so its policy lets scripts load only from
  the server and esm.sh, connect only to the server, and paint images only from the server or
  `data:`/`blob:` URLs: a compromised CDN could not send the agents' tasks anywhere. Its script
  moved to `web/flow.js` and its import map carries a per-request nonce; the rack page keeps its
  own inline code and nothing from outside.

## [0.4.0-beta.12] - 2026-11-16

### Security
- The live rack server (`web/server.mjs`) refuses requests whose `Host` (or `Origin`) is not its own
  address, and serves the state (`/state`, `/events`) only with the per-run token, which the browser
  receives once in the URL the plugin opens and keeps as an `HttpOnly SameSite=Strict` cookie: a
  web page could otherwise have read the agents' tasks through DNS rebinding.

## [0.4.0-beta.11] - 2026-11-16

### Added
- The live rack in the browser, for clients that attach no drawing surface (a chat client such as
  Orca in chat mode): `/wv web` starts a local server (`web/server.mjs`, `127.0.0.1`, a free port,
  needs `node`) and opens `web/index.html`, the same rack as the pane (orchestrator, tiles, detail
  on click, sparklines, both languages) redrawn as the plugin pushes the state every second over
  SSE. In `auto` mode it starts by itself when agents start in such a session and the launch note
  carries the URL; `/wv web stop` closes it; it dies with the session. Setting `web`
  (`auto` | `manual` | `off`).

## [0.4.0-beta.10] - 2026-11-16

### Added
- The rack as text, for clients that attach no drawing surface (a chat client such as Orca in chat
  mode, where `$.session.surfaces()` is empty and a pane has nowhere to seat): `/wv rack` prints the
  orchestrator and every agent in box-drawing inside a code block, `/wv` answers with it where no
  surface draws, and a `rack` tool lets the model paste it when a workflow or its agents finish
  (the system prompt asks for that only in such sessions).

### Changed
- The pane's "widen the terminal" note is replaced, where no surface draws, by one that says the
  client draws no panes and points to `/wv rack`.

## [0.4.0-beta.9] - 2026-11-16

### Fixed
- Chat sessions without a terminal stopped with "the plugin is waiting for input in a terminal
  pane": the rack opened its pane by itself at every spawn, focused from `/wv`, and drew a terminal
  `Client` that listens to the keyboard. The rack now draws on every surface: as the interactive
  Client on the terminal, and as the same tree drawn still (no keys, no animation) on the desktop
  app, VS Code, the phone and chat sessions. An unasked open never takes the keyboard and is tried
  once until a surface that places panes attaches; `/wv` opens it anywhere.

### Added
- Setting `pane` (`auto` | `manual`): `manual` opens the rack only with `/wv`.

## [0.4.0-beta.8] - 2026-11-14

### Fixed
- A rack that went blank stayed blank: the engine unmounts a `Client` whose render outruns its
  one-second budget (`rack-client.tsx: ran longer than its 1000ms budget`, seen under load) and,
  for a fault after it had drawn, keeps the slot empty while the pane asks for the same key. The
  plugin now hears `ui.fault` and mounts a fresh instance under a new key; after five faults in a
  minute it falls back to plain rows and says why.
- After a long loop the rack stopped drawing: each agent's props carried its whole task, answer,
  log and touched files, so a dozen agents serialised past the engine's 100k-character bound on a
  `Client`'s props. The Client now gets only what a tile or the detail panel can show, and when
  agents still pile up past the bound the oldest finished ones leave the rack and count as
  powered off.

## [0.4.0-beta.7] - 2026-11-13

### Added
- The orchestrator's own reasoning (`hooks/brain.ts`), first two decisions:
  - **Model per task.** When a subagent is spawned without a model (no `model` on the Agent call
    or Workflow script), the plugin picks the tier the task deserves from its description and
    prompt, in English or Spanish: read-only research → haiku; implementation and tests → sonnet;
    review, architecture/ADR, UI and synthesis → opus (agent types `Explore` → haiku, `Plan` → opus;
    no signal → sonnet). Forks, teammates, resumed runs and plugin agent types are never touched.
    The tile logs the choice and its reason; `modelPolicy: off` in the plugin settings disables it.
  - **Power-off.** A finished agent stays a minute on the rack with its report and cost, then
    powers off; the header counts the powered-off agents and `/wv report` keeps every one.

## [0.4.0-beta.6] - 2026-11-13

### Fixed
- Agents whose spawn the plugin did not see (a skill running in a subagent such as `/code-review`,
  an agent started before the plugin loaded) now get a tile at their first turn, named from the
  engine's agent list, so every agent running in the session shows in the rack.

## [0.4.0-beta.5] - 2026-11-13

### Fixed
- The prompt that starts the turn for `/wv loop …` and `/wv <request>` is one line; the instructions
  and the `wv-ask` script go in as hidden user rows (`$.session.append`) the model reads and the
  transcript does not show.
- When the rack pane cannot be drawn yet, the command says so with the engine's reason instead of
  staying silent.
- The rack pane came up blank in repositories with a large artifact catalog: the Client props
  carried every objective and serialised past the engine's 100k-character bound, so the render
  was skipped. Only the objectives and tickets some agent names reach the Client now.

## [0.4.0-beta.4] - 2026-11-13

### Fixed
- `/wv loop …` and `/wv <request>` start the orchestrator's turn themselves: a command's hidden
  context is recorded but starts no turn, so beta.3 showed the notice and nothing ran. The prompt is
  submitted (`$.prompt.submit`) from a timer right after the command answers, since the engine refuses
  a submit from inside `command.run` (that hook holds the turn); a refused submission shows a toast.
  The `wv-ask` script travels verbatim in that prompt, never as a file under the repository.
- `/wv loop …` and `/wv <request>` open the rack pane with focus at once, instead of waiting for the
  Workflow call to open it unfocused (which, outside fullscreen or under 110 columns, left it unseated).

## [0.4.0-beta.3] - 2026-11-13

### Added
- `/wv <request in plain words>` launches the plugin's own `wv-ask` Workflow: three research
  agents in parallel (repository artifacts, Jira through the Atlassian MCP, git history) and a
  synthesizer that answers in the configured language. The command hands the orchestrator the exact
  Workflow call (script verbatim, the request only in `args`); the run shows in the rack and the
  orchestrator relays the synthesis.
- `/wv help` shows the plugin version (`hooks/version.ts`, bumped by `scripts/release.sh`).

### Fixed
- Restored the `/wv` dispatcher fix that beta.2 missed: `loop` and plain-word requests reach the
  model as hidden context instead of being printed; typos are corrected; `config` points to `/config`.

### Changed
- Releases are prepared as a pull request (`scripts/release.sh` bumps the version and stamps the
  CHANGELOG section on a `release/v<version>` branch) and tagged after the merge with
  `scripts/tag-release.sh`; a ruleset on `main` requires pull requests and blocks force pushes.

## [0.4.0-beta.2] - 2026-11-13

Second public beta: the security-audit fixes and a usable `/wv` dispatcher.

### Fixed
- `/wv loop <tickets>` and plain-word requests after `/wv` are delivered to the orchestrator as
  hidden context instead of being printed as the command's output; typos in subcommands are
  corrected by edit distance (`objetives` → `objectives`), `/wv config` points to `/config`, and a
  lone unknown word is reported with a pointer to `/wv help`.

### Security
- `statusOf` parses the status from one bounded line with bounded whitespace classes: a crafted
  ADR/spec with `**Status**` followed by a long whitespace run no longer backtracks cubically and
  stalls the scan (security audit run-1, confirmed low).
- Repo scan skips symlinked entries and names with separators or control characters, and caps the
  catalog at 500 artifacts; rescans triggered by Write/Edit coalesce into one in-flight scan.
- Text from agents, tools, Jira and repo headings is stripped of control, bidi-override and
  zero-width characters before it reaches the pane, toasts or reports; markdown table cells escape
  `|` and line breaks.
- `jiraProject` must match a project key and is quoted in the JQL; cached Jira records are
  shape-checked; a missing issue no longer stops the enrichment of the other keys.
- `/wv report` re-validates ticket keys read from the store before any MCP call; `/wv jira` probes
  connectivity with the resources tool instead of a fake issue lookup.
- `turn.start`/`turn.complete` fail open like the other hooks; a failing `/wv` subcommand
  returns a message instead of failing the command.
- loop-mode workflow: `repoPath`/`worktreeRoot` must be absolute paths without shell
  metacharacters; `tickets[].scope`, `designRef.value` and `fileOwnership` go through
  `untrusted()` like AC/DoD; a setup agent reporting a different worktree path blocks the ticket
  instead of redirecting later git lines; `maxFilesPerPhase` must be a positive integer.
- loop-mode skill: PR-comment-driven changes require an AskUserQuestion in both decision modes and
  comment bodies are wrapped as untrusted data; the run never merges in any mode.
- Release workflow split into a read-only `verify` job (no persisted credentials, tag must be
  reachable from `main`, pinned actions and CLI) and a `publish` job that runs no repository code;
  an existing release is never overwritten.

## [0.4.0-beta.1] - 2026-11-13

First public beta. Try it, open issues; the API, state shape and report layout may still move
before 0.4.0.

### Added
- Rack pane: the orchestrator and every agent as server tiles with status LED, plain-language
  current action, steps, tool calls, token sparkline, tokens and estimated USD; detail panel with
  task, latest actions, related tickets and objectives, and final report.
- Keyboard and pointer navigation in the pane; English and Spanish UI chosen once at install.
- `/wv`, `/wv help`, `/wv loop <tickets>`, `/wv report [window] [save]`, `/wv objectives [rescan]`, `/wv jira`.
- Persistence of every session's agents and runs in the plugin store; productivity report by model,
  workflow, ticket, repo objective and day, with the most expensive agents.
- Repo objectives: ADRs, specs, OpenSpec changes and capabilities, GSD phases, Conclave stories,
  bugs and epics, and local board tickets, matched to agents by id, slug, touched files and branch.
- Optional Jira integration through the Atlassian MCP: ticket enrichment and open-sprint objectives.
- Bundled `loop-mode` skill driven by the plugin's language and decision mode (`hitl` / `autonomous`).
- Cost estimates at list price per model, cache write at the 1-hour TTL.
- 28 kit tests (hooks, UI, parsers, golden reports, edge cases) and a headless E2E script.
- Tag-driven releases: `scripts/release.sh` and the `release` GitHub workflow.

### Security
- The bundled `loop-mode` workflow validates ticket keys, slugs and branch names before any git
  command, writes commit messages through a file instead of a shell line, and hands Jira text to
  agents as JSON-encoded untrusted data; autonomous runs show the ticket text to the user first.
