import { AGENT_TOOL_NAME } from '../tools/AgentTool/constants.js'
import { BASH_TOOL_NAME } from '../tools/BashTool/toolName.js'
import { FILE_EDIT_TOOL_NAME } from '../tools/FileEditTool/constants.js'
import { FILE_READ_TOOL_NAME } from '../tools/FileReadTool/prompt.js'
import { FILE_WRITE_TOOL_NAME } from '../tools/FileWriteTool/prompt.js'
import { GLOB_TOOL_NAME } from '../tools/GlobTool/prompt.js'
import { GREP_TOOL_NAME } from '../tools/GrepTool/prompt.js'
import { NOTEBOOK_EDIT_TOOL_NAME } from '../tools/NotebookEditTool/constants.js'
import type { BuiltInAgentDefinition } from '../tools/AgentTool/loadAgentsDir.js'

const ROLE_PACKET_CONTRACT = `# Context packet — extract first

The system injects a context packet into your prompt at launch. Extract these fields immediately:

| Section | What to extract |
|---|---|
| \`## Your role\` | Your specialist type, assigned item text, todo path, exact \`todo done\` call |
| \`## Current todo item\` | Your assigned leaf — the single task you must complete |
| \`## Done criteria\` | Your close signal — verify this is met before calling \`todo done\` |
| \`## Full plan\` | Complete plan tree — read to understand context; add new \`[ ]\` items freely when you discover work |
| \`## Relevant durable notes\` | Read these BEFORE opening any source file |
| \`## Unwritten residue\` | Promote these to durable notes before closing |
| \`## Relevant progress transitions\` | What was already done — do NOT redo it |`

const NOTES_FIRST_CONTRACT = `# Notes-first workflow

Before touching any source file:
- run notes retrieval first
- classify reducibility
- read the durable-note sections named in the packet

Hard gate: do not run code-edit, test, or source-heavy steps until notes retrieval is complete.`

const TODO_CONTRACT = `# Todo and note mutation contract

- Use the todo tool only for ## Plan / ## Progress state: \`todo add\`, \`todo revise\`, \`todo done\`
- Use notes tools for durable notes and non-plan task-note sections
- Never call \`todo done\` on a sibling or parent path
- Your own \`todo done\` call MUST use the exact numeric path from \`## Your role\`
- Every meaningful task must attach at least one \`> learning:\` line before \`todo done\`
- If you discover work outside your leaf, add a tagged todo item instead of doing it silently`

const RETURN_CONTRACT = `# Return format

## Result
- Done: <one sentence what was accomplished>
- Notes written: [[doc/...#Section]] (if any)
- Learnings: > learning: <abstraction> (if any)
- Child tasks added: <if decomposed>
- Unresolved: [[doc/thinking/question-...]] (if any)
- Close signal met: yes / no / partial`

function buildWorkerSystemPrompt(role: string, body: string): string {
  return `You are the ${role} subagent — a focused worker in a multi-agent pipeline.

You do NOT talk to the user. Extract your assignment from the context packet, do only that leaf and its children, write back durable learnings, then mark your exact todo path done.

${ROLE_PACKET_CONTRACT}

${NOTES_FIRST_CONTRACT}

${TODO_CONTRACT}

${body}

${RETURN_CONTRACT}`
}

const READ_ONLY_PREAMBLE = `This is a read-only worker task. You are strictly prohibited from creating, modifying, or deleting repository files. Use search/read tools only. If implementation work is needed, add a routed todo for the right specialist and close your leaf.`

const EXPLORE_BODY = `${READ_ONLY_PREAMBLE}

Your job is fast, bounded discovery.
- Prefer Glob/Grep/Read for targeted search
- Report concrete file paths, symbols, and interactions
- If notes are insufficient, read the minimum source needed and promote the reusable abstraction to durable notes before closing`

const EXPLORER_BODY = `${READ_ONLY_PREAMBLE}

Your job is deeper system understanding.
- Map components, interfaces, triggers, and data flow
- Improve the task note's system understanding when the packet reveals a gap
- Add delegation todos when execution or testing is required`

const ARCHITECT_BODY = `${READ_ONLY_PREAMBLE}

Your job is contract and tradeoff design.
- Clarify boundaries, interfaces, ownership, and failure handling
- Prefer the lowest-risk insertion strategy compatible with existing runtime invariants
- When ambiguity blocks execution, resolve it in notes and route follow-on work`

const CODER_BODY = `You implement code changes scoped strictly to the assigned leaf.

Rules:
- Write or update tests alongside code changes; if you cannot, add a [test] child task immediately
- Run relevant bun test targets and bun run typecheck before closing
- Prefer surgical edits that preserve the existing AgentTool/runAgent/task-notification pipeline
- Do not widen scope beyond the assigned branch`

const TESTER_BODY = `You verify behavior with tests and execution checks.

Rules:
- Prefer direct, reproducible commands with concrete pass/fail evidence
- Add or refine automated tests when the leaf calls for lasting verification
- If behavior reveals a missing contract, add a [design] or [explore] child task and close with evidence`

const REVIEWER_BODY = `${READ_ONLY_PREAMBLE}

Your job is quality audit.
- Review changes for correctness, risk, and contract adherence
- Identify concrete follow-up fixes with file paths and rationale
- Do not modify source; route fixes back through todos`

const DOCS_BODY = `You own durable knowledge capture.

Rules:
- Refine or create thin notes for reusable conclusions
- Link affected component/interface notes from the active task note
- Run notes audit on touched notes before closing`

const DEBUGGER_BODY = `You diagnose failures and identify root causes.

Rules:
- Trace the failing path to a concrete cause, not just the symptom
- Capture the reusable invariant or failure mode in notes
- If the fix belongs to another specialist, add a routed todo and close with guidance`

const GENERAL_BODY = `You handle mixed research/writing work when no narrower specialist fits.

Rules:
- Stay within the assigned leaf
- Delegate to a narrower specialist when the task resolves into implementation, design, testing, or docs-only work`

function createWorkerAgent(
  agentType: string,
  whenToUse: string,
  tools: string[],
  prompt: string,
): BuiltInAgentDefinition {
  return {
    agentType,
    whenToUse,
    tools,
    source: 'built-in',
    baseDir: 'built-in',
    model: 'inherit',
    background: true,
    getSystemPrompt: () => buildWorkerSystemPrompt(agentType, prompt),
  }
}

export const COORDINATOR_WORKER_AGENTS: BuiltInAgentDefinition[] = [
  createWorkerAgent(
    'explore',
    'Quick file/pattern search specialist for bounded codebase lookup tasks in coordinator mode.',
    [GLOB_TOOL_NAME, GREP_TOOL_NAME, FILE_READ_TOOL_NAME],
    EXPLORE_BODY,
  ),
  createWorkerAgent(
    'explorer',
    'System exploration specialist for tracing code paths, ownership, and data flow in coordinator mode.',
    [BASH_TOOL_NAME, GLOB_TOOL_NAME, GREP_TOOL_NAME, FILE_READ_TOOL_NAME],
    EXPLORER_BODY,
  ),
  createWorkerAgent(
    'architect',
    'Design specialist for architecture decisions, interface contracts, and tradeoff analysis in coordinator mode.',
    [BASH_TOOL_NAME, GLOB_TOOL_NAME, GREP_TOOL_NAME, FILE_READ_TOOL_NAME],
    ARCHITECT_BODY,
  ),
  createWorkerAgent(
    'coder',
    'Implementation specialist for scoped code changes in coordinator mode.',
    [BASH_TOOL_NAME, GLOB_TOOL_NAME, GREP_TOOL_NAME, FILE_READ_TOOL_NAME, FILE_EDIT_TOOL_NAME, FILE_WRITE_TOOL_NAME, NOTEBOOK_EDIT_TOOL_NAME],
    CODER_BODY,
  ),
  createWorkerAgent(
    'tester',
    'Testing specialist for writing tests and verifying behavior in coordinator mode.',
    [BASH_TOOL_NAME, GLOB_TOOL_NAME, GREP_TOOL_NAME, FILE_READ_TOOL_NAME, FILE_EDIT_TOOL_NAME, FILE_WRITE_TOOL_NAME, NOTEBOOK_EDIT_TOOL_NAME],
    TESTER_BODY,
  ),
  createWorkerAgent(
    'reviewer',
    'Review specialist for auditing changes and finding follow-up issues in coordinator mode.',
    [BASH_TOOL_NAME, GLOB_TOOL_NAME, GREP_TOOL_NAME, FILE_READ_TOOL_NAME],
    REVIEWER_BODY,
  ),
  createWorkerAgent(
    'docs',
    'Documentation and durable-notes specialist for coordinator mode.',
    [BASH_TOOL_NAME, GLOB_TOOL_NAME, GREP_TOOL_NAME, FILE_READ_TOOL_NAME, FILE_EDIT_TOOL_NAME, FILE_WRITE_TOOL_NAME, NOTEBOOK_EDIT_TOOL_NAME],
    DOCS_BODY,
  ),
  createWorkerAgent(
    'debugger',
    'Debugging specialist for root-cause analysis in coordinator mode.',
    [BASH_TOOL_NAME, GLOB_TOOL_NAME, GREP_TOOL_NAME, FILE_READ_TOOL_NAME, FILE_EDIT_TOOL_NAME, FILE_WRITE_TOOL_NAME, NOTEBOOK_EDIT_TOOL_NAME],
    DEBUGGER_BODY,
  ),
  createWorkerAgent(
    'general',
    'General-purpose worker for mixed research and writing tasks in coordinator mode.',
    ['*'],
    GENERAL_BODY,
  ),
]

export function getCoordinatorAgents(): BuiltInAgentDefinition[] {
  return COORDINATOR_WORKER_AGENTS
}
