# wardex

Real-time behavioral surface monitor for AI-assisted development.

Detects breaking changes introduced by AI coding tools (Cursor, Copilot, Claude Code) at the moment they happen — not at commit time.

## Install

```bash
npm install -g wardex
```

## Quick start

```bash
wardex init       # set up in your project
wardex watch      # start monitoring (run in a separate terminal)
```

From that point, every file save is analyzed. Breaking changes appear instantly in the terminal.

## Commands

### Setup
```bash
wardex init                          # initialize wardex in the project
wardex doctor                        # validate setup
wardex config                        # view config
wardex config --set risk.threshold=40
wardex ignore src/core/auth.ts       # add file to .aiignore
```

### Watching
```bash
wardex watch                         # start real-time monitoring
wardex watch --json                  # machine-readable output
wardex status                        # check if wardex is set up
```

### Snapshots & diff
```bash
wardex snapshot                      # snapshot current surface
wardex snapshot --name before-refactor
wardex diff                          # diff last two snapshots
wardex diff --from before-refactor --to snap-1234567890
wardex history src/services/payment.ts
```

### Recovery
```bash
wardex rollback src/services/payment.ts        # restore last stable checkpoint
wardex rollback src/services/payment.ts --list # list available checkpoints
wardex rollback --session                       # restore all session files
wardex clean                                    # clear all wardex data
```

### Reporting
```bash
wardex report
wardex report --today
wardex report --week
wardex report --file src/payment.ts
wardex score                         # trust score per file
wardex blame src/payment.ts          # which saves introduced breaks
```

### Team
```bash
wardex sync                          # export stats to .wardex/sync-export.json
wardex pr-summary                    # generate PR report
wardex pr-summary --post             # post to GitHub PR (requires gh CLI)
```

### Meta
```bash
wardex upgrade                       # check for updates
```

## Configuration

Config is stored in `.wardex/config.json`. Edit directly or use `wardex config --set`:

```json
{
  "risk": {
    "threshold": 40
  },
  "watch": {
    "ignore": ["node_modules", ".git"]
  },
  "sync": {
    "endpoint": "https://your-dashboard/api/wardex"
  }
}
```

## .aiignore

Mark files AI should not modify. wardex fires a warning if these are changed:

```
# .aiignore
src/core/auth.ts
src/config/env.ts
src/services/payment.ts
```

## Risk levels

| Level | Condition |
|---|---|
| 🔴 High | >40% of file rewritten, or 10+ functions changed |
| 🟡 Medium | >20% rewritten, or 5+ functions changed |
| 🟢 Low | Routine edit |

## License

MIT
