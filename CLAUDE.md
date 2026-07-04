# OpenClaude — Project Instructions & Codebase Intelligence

> **Main system prompt for Claude Code in this repository.**
> This file is loaded automatically at session start and governs all Claude behaviour for this project.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Development Workflow](#2-development-workflow)
3. [Code Style & Conventions](#3-code-style--conventions)
4. [Commands Reference](#4-commands-reference)
5. [Working with Plan Mode](#5-working-with-plan-mode)
6. [Parallel Work & Subagents](#6-parallel-work--subagents)
7. [Automation](#7-automation)
8. [Session Management](#8-session-management)
9. [Multi-Repo Work](#9-multi-repo-work)
10. [Self-Improvement Rules](#10-self-improvement-rules)
11. [Things Claude Must NOT Do](#11-things-claude-must-not-do)
12. [Codebase Intelligence](#12-codebase-intelligence)

---

## 1. Project Overview

**OpenClaude** is a TypeScript/Bun application that runs in the terminal as an interactive AI coding assistant.
It is **not** the same as the open-source `opencode` project.

---

## 2. Development Workflow

Always run the full verification loop — this gives 2–3× quality improvement:

| Step | Command | Purpose |
|------|---------|---------|
| 1 | `npm run typecheck` | Catch type errors before running |
| 2 | `npm run test` | Verify logic is correct |
| 3 | `npm run lint` | Enforce code style |
| 4 | `npm run format` | Auto-format before commit |
| 5 (PR only) | All of the above | Full suite before opening a PR |

---

## 3. Code Style & Conventions

- Prefer `type` over `interface` — never use `interface` unless absolutely required
- Never use `enum` — use string literal unions instead (e.g., `type Status = 'active' | 'idle'`)
- Never use `any` without explicit written approval
- Use descriptive, self-documenting variable names
- Keep functions small and single-purpose
- Write tests for every new piece of functionality
- Handle all errors explicitly — never swallow them silently

---

## 4. Commands Reference

```bash
# ── Type checking ──────────────────────────────
npm run typecheck        # Compile & type-check (no emit)

# ── Testing ────────────────────────────────────
npm run test             # Run full test suite

# ── Linting & formatting ───────────────────────
npm run lint             # Lint all source files
npm run format           # Auto-format with Prettier / Biome

# ── Git workflow ───────────────────────────────
git status               # Inspect working tree before acting
git diff                 # Review every change before committing
```

---

## 5. Working with Plan Mode

- **Start every complex task in plan mode** — press `Shift+Tab` to cycle into it
- Invest time in the plan so the implementation can be completed in one pass
- If execution goes sideways, **stop and re-plan** — don't keep pushing forward blindly
- Use plan mode for verification steps too, not just the initial build

---

## 6. Parallel Work & Subagents

- For compute-heavy tasks, offload to subagents to keep the main context clean
- **Only one agent may edit a given file at a time** — coordinate before writing
- For fully independent workstreams, use git worktrees:

```bash
git worktree add .claude/worktrees/<name> origin/main
```

---

## 7. Automation

| Command | What it does |
|---------|-------------|
| `/loop 5m /babysit` | Run a skill on a recurring interval |
| `/schedule` | Schedule Claude on a cron-based schedule (up to 1 week) |

Turn repetitive workflows into skills, then loop them for hands-free automation.

---

## 8. Session Management

| Command / Flag | Purpose |
|----------------|---------|
| `/branch` | Fork the current session |
| `claude --resume <id> --fork-session` | Resume and fork from CLI |
| `/btw` | Ask a side question without interrupting the main task |
| `/teleport` | Continue a cloud session on your local machine |
| `/remote-control` | Control a local session from phone or browser |
| `/voice` | Voice input (CLI or Desktop voice button) |

---

## 9. Multi-Repo Work

- Use `--add-dir` (or `/add-dir`) to give Claude read/write access to additional repos
- Add `"additionalDirectories"` in `settings.json` to auto-load extra folders on every startup

---

## 10. Self-Improvement Rules

After **every** correction or mistake:

1. Identify the root cause
2. Add a rule to this file under the relevant section
3. End the response with: _"Now update CLAUDE.md so you don't make that mistake again."_

Keep iterating until the mistake rate measurably drops.

---

## 11. Things Claude Must NOT Do

| Rule | Detail |
|------|--------|
| No `any` types | Never use TypeScript `any` without explicit written approval |
| No skipped error handling | Every error path must be explicitly handled |
| No untested commits | Always run `npm run test` before committing |
| No breaking API changes | Discuss with the team before changing any public API |
| No `enum` | Use string literal unions instead |
| No `interface` over `type` | Always prefer `type` unless there is a structural reason |

---

## 12. Codebase Intelligence

### What This Repo Is

OpenClaude is a TypeScript/Bun terminal AI coding assistant.
**Not** the same as the open-source `opencode` project.

---

### Memory Systems (3 separate, unrelated systems)

#### 1. CLAUDE.md — Static Instruction Files

Loaded automatically at session start. Plain markdown, no intelligence.

```
~/.claude/CLAUDE.md               ← global, applies to all projects
./CLAUDE.md                        ← project root (committed)
./.claude/CLAUDE.md                ← project-local variant
./.claude/rules/*.md               ← split rules files
./CLAUDE.local.md                  ← private, not committed
```

- Zero setup — Claude reads it like a README and follows it as instructions
- No linking, no search, no staleness detection — static text only
- Code: `src/utils/claudemd.ts`

---

#### 2. Auto Memory — MEMORY.md + Topic Files

Location: `~/.claude/projects/<hash>/memory/`

```
MEMORY.md                    ← index, always loaded (200-line cap / 25 KB)
user_role.md                 ← individual topic files with YAML frontmatter
feedback_testing.md
project_context.md
```

Each topic file uses YAML frontmatter:

```yaml
---
name: User prefers bun over npm
description: User always uses bun instead of npm for package management
type: feedback     # one of: user | feedback | project | reference
---
```

- Claude writes these files automatically during a session
- `MEMORY.md` is always loaded; topic files are read on demand only
- Hard cap: 200 lines / 25 KB — older entries are truncated and lost (no archival)
- No linking between files, no deduplication enforcement, no graph structure
- Code: `src/memdir/memdir.ts`, `src/memdir/memoryTypes.ts`, `src/memdir/memoryScan.ts`

**Memory taxonomy (4 types only):**

| Type | What it stores |
|------|---------------|
| `user` | Who the user is, their role, preferences |
| `feedback` | Corrections, style preferences, what to avoid |
| `project` | Context NOT derivable from code (deadlines, decisions, rationale) |
| `reference` | Pointers to external systems, dashboards, docs |

> **Explicitly excluded:** code patterns, architecture, git history, file structure — these are derivable and must not be saved as memories.

---

#### 3. Session Memory — Background Auto-Extraction

- A background forked subagent extracts facts from the conversation into a per-session markdown file
- Triggered by token count + tool-call count thresholds
- Gated behind GrowthBook feature flag `tengu_session_memory` — **not available to external users**
- Scoped to one session only; flat file, no linking
- Code: `src/services/SessionMemory/sessionMemory.ts`, `sessionMemoryUtils.ts`, `prompts.ts`

---

### Multi-Agent Architecture

#### Coordinator Mode

Enabled via `CLAUDE_CODE_COORDINATOR_MODE=1` env var (also gated via `bun:bundle feature('COORDINATOR_MODE')`).

- Coordinator spawns async workers via `AgentTool`
- Workers run in parallel and report back via `<task_notification>` XML blobs injected as user messages
- Coordinator can continue a worker (`SendMessageTool`) or kill it mid-flight (`TaskStopTool`)
- Code: `src/coordinator/coordinatorMode.ts`, `src/tools/AgentTool/runAgent.ts`

#### Agent Lifecycle

```
AgentTool call
  → initializeAgentMcpServers()   ← per-agent MCP servers from frontmatter
  → createSubagentContext()        ← isolated context, own AbortController
  → query() loop                   ← yields messages
  → cleanup (MCP, hooks, todos, perfetto, worktree)
```

- Workers are generic — they all run the same agent loop, scoped to a task
- Agents can define their own MCP servers in YAML frontmatter (inline or by name reference)
- Code: `src/tools/AgentTool/runAgent.ts`

#### Key Tools

| Tool | Purpose |
|------|---------|
| `AgentTool` | Spawn async worker, returns task ID immediately |
| `SendMessageTool` | Queue a message for an in-flight worker |
| `TaskStopTool` | Kill a running worker mid-flight |
| `TaskCreateTool`, `TaskGetTool`, `TaskListTool` | Task tracking primitives |
| `SkillTool` | Load a skill (markdown prompt) by slash command |

---

### Compaction Strategies

| Strategy | Mechanism | Portable? |
|----------|-----------|-----------|
| `microCompact` | Pre-flight: clears old tool-result content for compactable tools | Yes (~70%) |
| `timeBasedMC` | Triggers microcompact when time gap since last assistant message exceeds threshold | Yes (~75%) |
| `snipCompact` | Stub — not implemented in this source snapshot | No |
| `cachedMicrocompact` | Uses Anthropic-internal `cache_editing` API extension | No — internal only |
| `sessionMemoryCompact` | Integrates session memory into compact message | Depends on session memory |

Code: `src/services/compact/`

---

### Hook System

#### Settings-based hooks (user-configurable)

- Events: `PreToolUse`, `PostToolUse`, `Notification`, `Stop`, `SubagentStop`
- Defined in `settings.json`, executed as shell commands
- Code: `src/utils/hooks/sessionHooks.ts`, `src/utils/hooks/hooksSettings.ts`

#### Post-sampling hooks (programmatic, internal)

- `registerPostSamplingHook(hook)` — pure TypeScript callbacks called after each LLM sampling round
- Used by: session memory trigger, prompt suggestion, other internal services
- Code: `src/utils/hooks/postSamplingHooks.ts`

---

### What Cannot Be Ported to OpenCode

| Feature | Reason |
|---------|--------|
| `cachedMicrocompact` | Uses Anthropic-internal `cache_editing` API — not in public SDK |
| `snipCompact` | Stub — not implemented |
| GrowthBook / Statsig feature flags | Anthropic-internal analytics infrastructure |
| `bun:bundle feature()` gates | Anthropic-internal build system |
| `CLAUDE_CODE_COORDINATOR_MODE` env var | Anthropic-internal deployment config |
| `perfettoTracing` | Anthropic-internal performance tracing |
| Team/swarm/mailbox/UDS socket infrastructure | Anthropic-internal multi-user feature |
| `tengu_*` GrowthBook flags | Replace with `opencode.json` config flags when porting |
| Session Memory GrowthBook gate | Replace with `session_memory.enabled: true` in config |

---

### OpenClaude vs OpenCode Memory Comparison

| Dimension | OpenClaude | OpenCode notes system |
|-----------|------------|-----------------------|
| Setup effort | Zero — CLAUDE.md just works | Low — `noteswrite bootstrap` seeds vault |
| Structure | Flat files + flat index | 5-folder typed graph with wiki-links |
| Persistence | Per-project, session-scoped extraction | Permanent, multi-session, never expires |
| Cross-concept linking | None — files are silos | Obsidian wiki-links, block refs, atomic sources |
| Staleness detection | None | `#status/wip` tag, audit tool, entropy score |
| Deduplication | Prompt instruction only | `atomic de-dup rule` + `notesread search` before create |
| Compaction survival | Session memory re-injected (gated) | `notesread`/`noteswrite` protected from pruning |
| Task coordination | None | Context packet ties memory to current todo |
| Overflow | Hard 200-line cap, truncates | No cap — vault grows indefinitely |
| Intelligence edge | Zero-friction start, auto-extraction | Typed structure, permanent links, entropy tracking |

**OpenClaude's one real advantage:** zero friction to start — memory works immediately with no setup.
**OpenCode's advantage:** everything else once running — structured, permanent, linked, task-aware.

---

### Key Source Files Quick Reference

| Area | Files |
|------|-------|
| Memory system | `src/memdir/memdir.ts`, `src/memdir/memoryTypes.ts`, `src/memdir/memoryScan.ts`, `src/memdir/findRelevantMemories.ts` |
| CLAUDE.md loading | `src/utils/claudemd.ts` |
| Session memory | `src/services/SessionMemory/sessionMemory.ts`, `sessionMemoryUtils.ts`, `prompts.ts` |
| Coordinator mode | `src/coordinator/coordinatorMode.ts` |
| Agent runner | `src/tools/AgentTool/runAgent.ts` |
| Compaction | `src/services/compact/` (7+ strategies) |
| Post-sampling hooks | `src/utils/hooks/postSamplingHooks.ts` |
| Settings hooks | `src/utils/hooks/sessionHooks.ts` |
| Bootstrap state | `src/bootstrap/state.ts` |
| Session history API | `src/assistant/sessionHistory.ts` |
