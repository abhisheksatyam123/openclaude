# OpenClaude — Codebase Intelligence Notes

## What This Repo Is

OpenClade  is a TypeScript/Bun application that runs in the terminal as an interactive AI coding assistant. It is NOT the same as the open-source `opencode` project.

---

## Memory Systems (3 separate, unrelated systems)

### 1. CLAUDE.md (static instruction files)

Loaded automatically at session start. Plain markdown, no intelligence.

```
~/.claude/CLAUDE.md               ← global, all projects
./CLAUDE.md                        ← project root (can be committed)
./.claude/CLAUDE.md                ← project-local variant
./.claude/rules/*.md               ← split rules files
./CLAUDE.local.md                  ← private, not committed
```

- Zero setup. Claude reads it like a README and follows it as instructions.
- No linking, no search, no staleness detection. Static text only.
- Code: `src/utils/claudemd.ts`

### 2. Auto Memory — MEMORY.md + topic files

Location: `~/.claude/projects/<hash>/memory/`

```
MEMORY.md                    ← index, always loaded (200 line cap / 25KB)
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

- Claude writes these files automatically during a session.
- `MEMORY.md` is always loaded. Topic files are only read on demand.
- Hard cap: 200 lines / 25KB in MEMORY.md. Older entries are truncated and lost — no archival.
- No linking between files, no deduplication enforcement, no graph structure.
- Code: `src/memdir/memdir.ts`, `src/memdir/memoryTypes.ts`, `src/memdir/memoryScan.ts`

#### Memory taxonomy (4 types only)
| Type | What it stores |
|---|---|
| `user` | Who the user is, their role, preferences |
| `feedback` | Corrections, style preferences, what to avoid |
| `project` | Context NOT derivable from code (deadlines, decisions, rationale) |
| `reference` | Pointers to external systems, dashboards, docs |

**Explicitly excluded:** code patterns, architecture, git history, file structure — these are "derivable" and should not be saved as memories.

### 3. Session Memory (background auto-extraction)

- Background forked subagent extracts facts from conversation into a per-session markdown file.
- Triggered by token count + tool-call count thresholds.
- Gated behind GrowthBook feature flag `tengu_session_memory` — **not available to external users**.
- Scoped to one session only. Flat file, no linking.
- Code: `src/services/SessionMemory/sessionMemory.ts`, `sessionMemoryUtils.ts`, `prompts.ts`

---

## Multi-Agent Architecture

### Coordinator Mode

Enabled via `CLAUDE_CODE_COORDINATOR_MODE=1` env var (also gated via `bun:bundle feature('COORDINATOR_MODE')`).

- Coordinator spawns async workers via `AgentTool`.
- Workers run in parallel, report back via `<task_notification>` XML blobs injected as user messages.
- Coordinator can continue a worker (`SendMessageTool`) or kill it mid-flight (`TaskStopTool`).
- Code: `src/coordinator/coordinatorMode.ts`, `src/tools/AgentTool/runAgent.ts`

### Agent Lifecycle

```
AgentTool call
  → initializeAgentMcpServers()   ← per-agent MCP servers from frontmatter
  → createSubagentContext()        ← isolated context, own AbortController
  → query() loop                   ← yields messages
  → cleanup (MCP, hooks, todos, perfetto, worktree)
```

- Workers are generic — they all run the same agent loop, scoped to a task.
- Agents can define their own MCP servers in YAML frontmatter (inline or by name reference).
- Code: `src/tools/AgentTool/runAgent.ts`

### Key Tools

| Tool | Purpose |
|---|---|
| `AgentTool` | Spawn async worker, returns task ID immediately |
| `SendMessageTool` | Queue a message for an in-flight worker |
| `TaskStopTool` | Kill a running worker mid-flight |
| `TaskCreateTool`, `TaskGetTool`, `TaskListTool` | Task tracking primitives |
| `SkillTool` | Load a skill (markdown prompt) by slash command |

---

## Compaction Strategies (multiple, layered)

| Strategy | Mechanism | Portable? |
|---|---|---|
| `microCompact` | Pre-flight: clears old tool-result content for compactable tools | Yes (~70%) |
| `timeBasedMC` | Triggers microcompact when time gap since last assistant message exceeds threshold | Yes (~75%) |
| `snipCompact` | Stub — not implemented in this source snapshot | No |
| `cachedMicrocompact` | Uses Anthropic-internal `cache_editing` API extension | No — internal only |
| `sessionMemoryCompact` | Integrates session memory into compact message | Depends on session memory |

Code: `src/services/compact/`

---

## Hook System (2 types)

### Settings-based hooks (user-configurable)
Events: `PreToolUse`, `PostToolUse`, `Notification`, `Stop`, `SubagentStop`
Defined in `settings.json`, executed as shell commands.
Code: `src/utils/hooks/sessionHooks.ts`, `src/utils/hooks/hooksSettings.ts`

### Post-sampling hooks (programmatic, internal)
- `registerPostSamplingHook(hook)` — pure TypeScript callbacks called after each LLM sampling round.
- Used by: session memory trigger, prompt suggestion, other internal services.
- Code: `src/utils/hooks/postSamplingHooks.ts`

---

## What Cannot Be Ported to OpenCode

| Feature | Reason |
|---|---|
| `cachedMicrocompact` | Uses Anthropic-internal `cache_editing` API — not in public SDK |
| `snipCompact` | Stub — not implemented |
| GrowthBook / Statsig feature flags | Anthropic-internal analytics infrastructure |
| `bun:bundle feature()` gates | Anthropic-internal build system |
| `CLAUDE_CODE_COORDINATOR_MODE` env var | Anthropic-internal deployment config |
| `perfettoTracing` | Anthropic-internal performance tracing |
| Team/swarm/mailbox/UDS socket infrastructure | Anthropic-internal multi-user feature |
| `tengu_*` GrowthBook flags | All replaced with `opencode.json` config flags when porting |
| Session Memory GrowthBook gate | Replace with `session_memory.enabled: true` in config |

---

## OpenClaude vs OpenCode Memory Comparison

| Dimension | OpenClaude | OpenCode notes system |
|---|---|---|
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

## Key Source Files Quick Reference

| Area | Files |
|---|---|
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
