import { afterEach, describe, expect, test } from 'bun:test'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import {
  codexStreamToAnthropic,
  convertAnthropicMessagesToResponsesInput,
  convertCodexResponseToAnthropicMessage,
  convertToolsToResponsesTools,
} from './codexShim.js'
import {
  resolveCodexApiCredentials,
  resolveProviderRequest,
} from './providerConfig.js'
import { getOpenCodeProviderSelection } from '../../utils/opencodeConfig.js'

const tempDirs: string[] = []

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) rmSync(dir, { recursive: true, force: true })
  }
})

function createTempAuthJson(payload: Record<string, unknown>): string {
  const dir = mkdtempSync(join(tmpdir(), 'openclaude-codex-'))
  tempDirs.push(dir)
  const authPath = join(dir, 'auth.json')
  writeFileSync(authPath, JSON.stringify(payload), 'utf8')
  return authPath
}

function createTempOpenCodeConfig(payload: Record<string, unknown>): string {
  const dir = mkdtempSync(join(tmpdir(), 'openclaude-opencode-'))
  tempDirs.push(dir)
  const configPath = join(dir, 'config.json')
  writeFileSync(configPath, JSON.stringify(payload), 'utf8')
  return configPath
}

async function collectStreamEventTypes(responseText: string): Promise<string[]> {
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(responseText))
      controller.close()
    },
  })

  const events: string[] = []
  for await (const event of codexStreamToAnthropic(new Response(stream), 'gpt-5.4')) {
    events.push(event.type)
  }
  return events
}

describe('Codex provider config', () => {
  test('resolves codexplan alias to Codex transport with reasoning', () => {
    const resolved = resolveProviderRequest({ model: 'codexplan' })
    expect(resolved.transport).toBe('codex_responses')
    expect(resolved.resolvedModel).toBe('gpt-5.4')
    expect(resolved.reasoning).toEqual({ effort: 'high' })
  })

  test('loads Codex credentials from auth.json fallback', () => {
    const authPath = createTempAuthJson({
      tokens: {
        access_token: 'header.payload.signature',
        account_id: 'acct_test',
      },
    })

    const credentials = resolveCodexApiCredentials({
      CODEX_AUTH_JSON_PATH: authPath,
    } as NodeJS.ProcessEnv)

    expect(credentials.apiKey).toBe('header.payload.signature')
    expect(credentials.accountId).toBe('acct_test')
    expect(credentials.source).toBe('auth.json')
  })

  test('resolves provider-prefixed models from OpenCode config', () => {
    const configPath = createTempOpenCodeConfig({
      model: 'qpilot/anthropic::claude-4-6-sonnet',
      provider: {
        qpilot: {
          api: 'https://qpilot-api.qualcomm.com/v1',
          env: ['QPILOT_API_KEY'],
          models: {
            'anthropic::claude-4-6-sonnet': {
              name: 'Claude 4.6 Sonnet (via QPilot)',
            },
          },
        },
      },
    })

    const prevConfigPath = process.env.OPENCODE_CONFIG_PATH
    const prevQpilotKey = process.env.QPILOT_API_KEY
    process.env.OPENCODE_CONFIG_PATH = configPath
    process.env.QPILOT_API_KEY = 'qpilot-key'
    try {
      const request = resolveProviderRequest({
        model: 'qpilot/anthropic::claude-4-6-sonnet',
      })
      expect(request.baseUrl).toBe('https://qpilot-api.qualcomm.com/v1')
      expect(request.resolvedModel).toBe('anthropic::claude-4-6-sonnet')
      expect(request.apiKey).toBe('qpilot-key')
    } finally {
      if (prevConfigPath === undefined) {
        delete process.env.OPENCODE_CONFIG_PATH
      } else {
        process.env.OPENCODE_CONFIG_PATH = prevConfigPath
      }
      if (prevQpilotKey === undefined) {
        delete process.env.QPILOT_API_KEY
      } else {
        process.env.QPILOT_API_KEY = prevQpilotKey
      }
    }
  })

  test('uses OpenCode default model when OPENAI_MODEL is unset', () => {
    const configPath = createTempOpenCodeConfig({
      model: 'qgenie/QGenie-Coder',
      provider: {
        qgenie: {
          api: 'https://qgenie-api.qualcomm.com/v1',
          models: {
            'QGenie-Coder': {
              name: 'QGenie Coder',
            },
          },
        },
      },
    })

    const previousModel = process.env.OPENAI_MODEL
    const previousConfigPath = process.env.OPENCODE_CONFIG_PATH
    process.env.OPENCODE_CONFIG_PATH = configPath
    delete process.env.OPENAI_MODEL
    try {
      const request = resolveProviderRequest()
      expect(request.requestedModel).toBe('qgenie/QGenie-Coder')
      expect(request.resolvedModel).toBe('QGenie-Coder')
      expect(request.baseUrl).toBe('https://qgenie-api.qualcomm.com/v1')
    } finally {
      if (previousConfigPath === undefined) {
        delete process.env.OPENCODE_CONFIG_PATH
      } else {
        process.env.OPENCODE_CONFIG_PATH = previousConfigPath
      }
      if (previousModel === undefined) {
        delete process.env.OPENAI_MODEL
      } else {
        process.env.OPENAI_MODEL = previousModel
      }
    }
  })

  test('routes qgenie codex models to responses transport', () => {
    const configPath = createTempOpenCodeConfig({
      provider: {
        qgenie: {
          api: 'https://qgenie-api.qualcomm.com/v1',
          env: ['QPILOT_API_KEY'],
          models: {
            'azure::gpt-5.3-codex': {
              name: 'azure::gpt-5.3-codex',
            },
          },
        },
      },
    })

    const prevConfigPath = process.env.OPENCODE_CONFIG_PATH
    process.env.OPENCODE_CONFIG_PATH = configPath
    try {
      const request = resolveProviderRequest({
        model: 'qgenie/azure::gpt-5.3-codex',
      })
      expect(request.transport).toBe('codex_responses')
      expect(request.baseUrl).toBe('https://qgenie-api.qualcomm.com/v1')
      expect(request.providerKey).toBe('qgenie')
    } finally {
      if (prevConfigPath === undefined) {
        delete process.env.OPENCODE_CONFIG_PATH
      } else {
        process.env.OPENCODE_CONFIG_PATH = prevConfigPath
      }
    }
  })

  test('propagates provider headers from OpenCode options', () => {
    const configPath = createTempOpenCodeConfig({
      provider: {
        qpilot: {
          api: 'https://qpilot-api.qualcomm.com/v1',
          options: {
            headers: {
              'x-test-header': 'value1',
            },
          },
          models: {
            'anthropic::claude-4-6-sonnet': {
              name: 'Claude 4.6 Sonnet (via QPilot)',
            },
          },
        },
      },
    })

    const prevConfigPath = process.env.OPENCODE_CONFIG_PATH
    process.env.OPENCODE_CONFIG_PATH = configPath
    try {
      const request = resolveProviderRequest({
        model: 'qpilot/anthropic::claude-4-6-sonnet',
      })
      expect(request.extraHeaders).toEqual({ 'x-test-header': 'value1' })
    } finally {
      if (prevConfigPath === undefined) {
        delete process.env.OPENCODE_CONFIG_PATH
      } else {
        process.env.OPENCODE_CONFIG_PATH = prevConfigPath
      }
    }
  })

  test('reads CA cert path from OpenCode provider options', () => {
    const configPath = createTempOpenCodeConfig({
      model: 'qpilot/anthropic::claude-4-6-sonnet',
      provider: {
        qpilot: {
          api: 'https://qpilot-api.qualcomm.com/v1',
          options: {
            caCertPath: '/etc/ssl/certs/ca-certificates.crt',
          },
          models: {
            'anthropic::claude-4-6-sonnet': {
              name: 'Claude 4.6 Sonnet (via QPilot)',
            },
          },
        },
      },
    })

    const prevConfigPath = process.env.OPENCODE_CONFIG_PATH
    process.env.OPENCODE_CONFIG_PATH = configPath
    try {
      const request = resolveProviderRequest({
        model: 'qpilot/anthropic::claude-4-6-sonnet',
      })
      const selection = getOpenCodeProviderSelection({
        model: 'qpilot/anthropic::claude-4-6-sonnet',
      })
      expect(request.baseUrl).toBe('https://qpilot-api.qualcomm.com/v1')
      expect(request.resolvedModel).toBe('anthropic::claude-4-6-sonnet')
      expect(selection?.caCertPath).toBe('/etc/ssl/certs/ca-certificates.crt')
    } finally {
      if (prevConfigPath === undefined) {
        delete process.env.OPENCODE_CONFIG_PATH
      } else {
        process.env.OPENCODE_CONFIG_PATH = prevConfigPath
      }
    }
  })
})

describe('Codex request translation', () => {
  test('disables strict mode for tools with optional parameters', () => {
    const tools = convertToolsToResponsesTools([
      {
        name: 'Agent',
        description: 'Spawn a sub-agent',
        input_schema: {
          type: 'object',
          properties: {
            description: { type: 'string' },
            prompt: { type: 'string' },
            subagent_type: { type: 'string' },
          },
          required: ['description', 'prompt'],
          additionalProperties: false,
        },
      },
    ])

    expect(tools).toEqual([
      {
        type: 'function',
        name: 'Agent',
        description: 'Spawn a sub-agent',
        parameters: {
          type: 'object',
          properties: {
            description: { type: 'string' },
            prompt: { type: 'string' },
            subagent_type: { type: 'string' },
          },
          required: ['description', 'prompt'],
          additionalProperties: false,
        },
      },
    ])
  })

  test('keeps strict mode for tools whose schema already matches Responses requirements', () => {
    const tools = convertToolsToResponsesTools([
      {
        name: 'Ping',
        description: 'Ping tool',
        input_schema: {
          type: 'object',
          properties: {
            value: { type: 'string' },
          },
          required: ['value'],
          additionalProperties: false,
        },
      },
    ])

    expect(tools).toEqual([
      {
        type: 'function',
        name: 'Ping',
        description: 'Ping tool',
        parameters: {
          type: 'object',
          properties: {
            value: { type: 'string' },
          },
          required: ['value'],
          additionalProperties: false,
        },
        strict: true,
      },
    ])
  })

  test('converts assistant tool use and user tool result into Responses items', () => {
    const items = convertAnthropicMessagesToResponsesInput([
      {
        role: 'assistant',
        content: [
          { type: 'text', text: 'Working...' },
          { type: 'tool_use', id: 'call_123', name: 'search', input: { q: 'x' } },
        ],
      },
      {
        role: 'user',
        content: [
          { type: 'tool_result', tool_use_id: 'call_123', content: 'done' },
        ],
      },
    ])

    expect(items).toEqual([
      {
        type: 'message',
        role: 'assistant',
        content: [{ type: 'output_text', text: 'Working...' }],
      },
      {
        type: 'function_call',
        id: 'fc_123',
        call_id: 'call_123',
        name: 'search',
        arguments: '{"q":"x"}',
      },
      {
        type: 'function_call_output',
        call_id: 'call_123',
        output: 'done',
      },
    ])
  })

  test('converts completed Codex tool response into Anthropic message', () => {
    const message = convertCodexResponseToAnthropicMessage(
      {
        id: 'resp_1',
        model: 'gpt-5.3-codex-spark',
        output: [
          {
            type: 'function_call',
            id: 'fc_1',
            call_id: 'call_1',
            name: 'ping',
            arguments: '{"value":"ping"}',
          },
        ],
        usage: { input_tokens: 12, output_tokens: 4 },
      },
      'gpt-5.3-codex-spark',
    )

    expect(message.stop_reason).toBe('tool_use')
    expect(message.content).toEqual([
      {
        type: 'tool_use',
        id: 'call_1',
        name: 'ping',
        input: { value: 'ping' },
      },
    ])
  })

  test('translates Codex SSE text stream into Anthropic events', async () => {
    const responseText = [
      'event: response.output_item.added',
      'data: {"type":"response.output_item.added","item":{"id":"msg_1","type":"message","status":"in_progress","content":[],"role":"assistant"},"output_index":0,"sequence_number":0}',
      '',
      'event: response.content_part.added',
      'data: {"type":"response.content_part.added","content_index":0,"item_id":"msg_1","output_index":0,"part":{"type":"output_text","text":""},"sequence_number":1}',
      '',
      'event: response.output_text.delta',
      'data: {"type":"response.output_text.delta","content_index":0,"delta":"ok","item_id":"msg_1","output_index":0,"sequence_number":2}',
      '',
      'event: response.output_item.done',
      'data: {"type":"response.output_item.done","item":{"id":"msg_1","type":"message","status":"completed","content":[{"type":"output_text","text":"ok"}],"role":"assistant"},"output_index":0,"sequence_number":3}',
      '',
      'event: response.completed',
      'data: {"type":"response.completed","response":{"id":"resp_1","status":"completed","model":"gpt-5.4","output":[{"type":"message","role":"assistant","content":[{"type":"output_text","text":"ok"}]}],"usage":{"input_tokens":2,"output_tokens":1}},"sequence_number":4}',
      '',
    ].join('\n')

    const eventTypes = await collectStreamEventTypes(responseText)

    expect(eventTypes).toEqual([
      'message_start',
      'content_block_start',
      'content_block_delta',
      'content_block_stop',
      'message_delta',
      'message_stop',
    ])
  })
})
