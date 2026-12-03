# Cart Town Auto-Farm

Headless auto-farm bot for [Car Town](https://cartown.fbgamesweb.com/) (the fan-made revival of the classic Facebook game), driven by a local AI agent over the **Chrome DevTools Protocol** — no pixel guessing, no vision heuristics. Every click targets a real node in the Flash scene graph (Ruffle), so it is deterministic and survives camera moves.

**This is an educational/hobby project.** It is not affiliated with, endorsed by, or connected to the Car Town revival team or any game publisher. Use on your own account, on private fan-made servers, and at your own risk — automation may violate the game's terms of service.

![Car Town service menu with the auto-farm running](assets/demo.png)

## How it works

1. A dedicated Chrome instance runs the game with `--remote-debugging-port=9222` (Chrome blocks remote debugging on your default profile since v136+).
2. The bot attaches to the page over CDP and walks the **live Flash scene graph** exposed by Ruffle (`window.flashPlayer.stage.root`).
3. Work bays are identified by class (`WorkBayFloorObj`) and state (`_stateType`), not by screen coordinates.
4. Actions are dispatched as real **AS3 `MouseEvent`s** onto scene-graph nodes — DOM synthetic events don't reach Flash display objects.
5. Each cycle: collect finished jobs (click bay, auto-collect), start Fuzzy Dice on empty bays, close unrelated popups.

```
node scripts/ct_multi.js [cycles]   # 0 = infinite
```

## Install as an agent skill

This repo is a valid **Agent Skills** bundle: a folder with `SKILL.md` (YAML frontmatter + instructions), plus optional `scripts/` and `references/`. Any agent that implements the [Agent Skills spec](https://agentskills.io) can load it. Tested on the ones below.

### Hermes Agent

```bash
git clone https://github.com/tevepees/cartown-autofarm.git \
  ~/.hermes/skills/devops/cartown-autofarm
```

Then in a session: `skill_view(name='cartown-autofarm')`. Verify the loader sees it with `hermes skills list`.

### Claude Code / Claude.ai / Claude API

Claude Code reads personal skills from `~/.claude/skills/`:

```bash
git clone https://github.com/tevepees/cartown-autofarm.git \
  ~/.claude/skills/cartown-autofarm
```

Or as a plugin marketplace entry: `/plugin marketplace add tevepees/cartown-autofarm` (needs a `.claude-plugin/marketplace.json` — see *Known gaps*).
For Claude.ai uploads (Settings → Capabilities → Skills) and the Skills API, zip the folder root so `SKILL.md` sits at the archive top level.

### Codex and other CLI agents

Codex has no native skills directory — it reads `AGENTS.md`. Clone anywhere and point it there:

```bash
git clone https://github.com/tevepees/cartown-autofarm.git ~/tools/cartown-autofarm
echo '@~/tools/cartown-autofarm/SKILL.md' >> AGENTS.md   # or paste the body inline
```

Agents with a skills loader (Cursor, Gemini CLI, OpenCode, Kimi, and others in the `obra/superpowers` family) use the same `skills/<name>/SKILL.md` layout — drop the folder into their skills path unchanged.

### Which agent is this written for?

The skill body is **agent-agnostic**: plain Markdown instructions plus Node scripts. No tool-specific syntax. The only assumption is that the agent can run shell commands and read files — so Hermes, Claude Code, Codex, Cursor, Gemini CLI, and similar all work. The commands in `SKILL.md` reference Hermes tool names (`terminal`, `skill_view`) for convenience; substitute your agent's equivalent.

### Manual use (no agent at all)

The scripts are standalone Node:

```bash
node scripts/ct_multi.js 5     # 5 cycles
node scripts/cdp_eval.js "1+1" # poke the game runtime
```

## Results

Sustained run on a 3-bay garage at level 20:

- **~1.5k coins/hour** and **~150 XP/hour** (Fuzzy Dice: 50 coins + 5 XP per 2-minute job)
- Zero manual input; the agent stops and asks a human when it hits anything unexpected (captcha, unknown popup, restoration challenge)

## Job economics (from in-game catalog)

| Job | Duration | Coins | XP | Coins/h | XP/h |
|---|---|---|---|---|---|
| Fuzzy Dice | 2 min | 50 | 5 | **1500** | **150** |
| Car Wash | 5 min | 90 | 10 | 1080 | 120 |
| Wiper Fluid (lvl 33) | 5 min | 25 | 10 | 300 | 120 |
| Oil Change | 30 min | 250 | 20 | 500 | 40 |
| New Tires | 2 h | 335 | 38 | 167 | 19 |
| New Wheels | 4 h | 500 | 63 | 125 | 16 |
| Paint Job | 12 h | 1175 | 120 | 98 | 10 |
| Window Tint | 24 h | 2000 | 160 | 83 | 7 |
| Engine Tune | 48 h | 2675 | 250 | 56 | 5 |
| Transmission Flush (lvl 66) | 30 min | 3075 | ? | 6150 | ? |

## Setup

Requirements: macOS (tested on Intel MBP), Node 22+, Google Chrome, a personal Car Town account on the fan-made server.

```bash
# 1. Launch the bot Chrome instance (separate profile is mandatory —
#    Chrome blocks remote debugging on your default profile)
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  --user-data-dir=~/.chrome-cartown \
  --remote-debugging-port=9222 \
  --no-first-run --no-default-browser-check \
  https://cartown.fbgamesweb.com/

# 2. Log in manually in that window (never share credentials with any bot).

# 3. Run the farm loop (0 = infinite)
node scripts/ct_multi.js 0
```

## Documentation

- [`SKILL.md`](SKILL.md) — the full agent skill: architecture, scene-graph notes, pitfalls, control commands
- [`references/scene-graph.md`](references/scene-graph.md) — Flash classes, bay states, coordinate math (CSS ↔ stage)
- [`references/job-catalog.md`](references/job-catalog.md) — full job table and economics

## License

MIT — see [LICENSE](LICENSE).

## Known gaps

- No GitHub Actions CI. The bot needs a live Chrome session with a logged-in game account, which can't run headless in CI without credentials — out of scope by design.
- No `.claude-plugin/marketplace.json` yet, so `/plugin marketplace add` won't work; clone the folder instead.
- Job numbers are a snapshot. The revival server changes rates; re-verify in-game before planning long runs.
