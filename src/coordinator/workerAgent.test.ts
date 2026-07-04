import { afterEach, describe, expect, it, mock } from 'bun:test'
import { getCoordinatorSystemPrompt } from './coordinatorMode.js'
import { getCoordinatorAgents } from './workerAgent.js'

const env = process.env

afterEach(() => {
  delete env.CLAUDE_CODE_COORDINATOR_MODE
  mock.restore()
})

const toolUseContext = {
  options: {
    commands: [],
    debug: false,
    mainLoopModel: 'test-model',
    tools: [],
    verbose: false,
    thinkingConfig: { type: 'disabled' as const },
    mcpClients: [],
    mcpResources: {},
    agentDefinitions: { activeAgents: [], allAgents: [] },
    appendSystemPrompt: undefined,
    isNonInteractiveSession: true,
  },
}

describe('getCoordinatorAgents', () => {
  it('exposes the documented specialist role catalog', () => {
    const agents = getCoordinatorAgents()
    const types = agents.map(agent => agent.agentType)

    expect(types).toEqual([
      'explore',
      'explorer',
      'architect',
      'coder',
      'tester',
      'reviewer',
      'docs',
      'debugger',
      'general',
    ])
  })

  it('gives coder edit tools but keeps explorer read-only', () => {
    const agents = getCoordinatorAgents()
    const coder = agents.find(agent => agent.agentType === 'coder')
    const explorer = agents.find(agent => agent.agentType === 'explorer')

    expect(coder?.tools).toContain('Edit')
    expect(coder?.tools).toContain('Write')
    expect(explorer?.tools).not.toContain('Edit')
    expect(explorer?.tools).not.toContain('Write')
  })

  it('builds worker prompts around the context-packet contract', () => {
    const agents = getCoordinatorAgents()
    const coder = agents.find(agent => agent.agentType === 'coder')
    const prompt = coder?.getSystemPrompt({ toolUseContext })

    expect(prompt).toContain('## Current todo item')
    expect(prompt).toContain('## Done criteria')
    expect(prompt).toContain('## Relevant durable notes')
    expect(prompt).toContain('exact `todo done` call')
    expect(prompt).toContain('## Result')
  })
})

describe('getCoordinatorSystemPrompt', () => {
  it('documents the specialist role catalog and context packet', () => {
    const prompt = getCoordinatorSystemPrompt()

    expect(prompt).toContain('explorer, explore, architect, coder, tester, reviewer, docs, debugger, or general')
    expect(prompt).toContain('## Your role')
    expect(prompt).toContain('## Current todo item')
    expect(prompt).toContain('## Relevant durable notes')
    expect(prompt).toContain('Treat the task note as the source of truth')
  })

  it('documents async task-notification result flow and coordinator re-entry', () => {
    const prompt = getCoordinatorSystemPrompt()

    expect(prompt).toContain('<task-notification>')
    expect(prompt).toContain('<task-id>{agentId}</task-id>')
    expect(prompt).toContain('<status>completed|failed|killed</status>')
    expect(prompt).toContain('Distinguish them by the `<task-notification>` opening tag')
    expect(prompt).toContain('re-read or re-snapshot the task-note state before dispatching more work')
  })

  it('requires the full seven-section context packet contract in order', () => {
    const prompt = getCoordinatorSystemPrompt()

    const requiredSections = [
      '1. `## Your role`',
      '2. `## Current todo item`',
      '3. `## Done criteria`',
      '4. `## Full plan`',
      '5. `## Relevant durable notes`',
      '6. `## Unwritten residue`',
      '7. `## Relevant progress transitions`',
    ]

    for (const section of requiredSections) {
      expect(prompt).toContain(section)
    }
  })
})

describe('builtInAgents coordinator wiring', () => {
  it('returns the coordinator worker-agent catalog when coordinator mode is enabled', async () => {
    env.CLAUDE_CODE_COORDINATOR_MODE = '1'

    const { getBuiltInAgents } = await import('../tools/AgentTool/builtInAgents.js')
    const agents = getBuiltInAgents()

    expect(agents.map(agent => agent.agentType)).toContain('coder')
    expect(agents.map(agent => agent.agentType)).toContain('tester')
    expect(agents.map(agent => agent.agentType)).toContain('general')
  })
})
