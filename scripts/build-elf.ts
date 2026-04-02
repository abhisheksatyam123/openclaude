import { mkdirSync, readFileSync } from 'fs'
import { dirname, join } from 'path'

const args = process.argv.slice(2)
const targetsArgIndex = args.findIndex(arg => arg === '--targets')
const rawTargets = targetsArgIndex >= 0 && args[targetsArgIndex + 1]
  ? args[targetsArgIndex + 1]
  : 'bun-linux-x64'

const targets = rawTargets
  .split(',')
  .map(t => t.trim())
  .filter(Boolean)

if (targets.length === 0) {
  console.error('No targets specified. Use --targets bun-linux-x64,bun-linux-arm64')
  process.exit(1)
}

const pkg = JSON.parse(readFileSync('./package.json', 'utf-8'))
const version = pkg.version

for (const target of targets) {
  const targetDir = target.replace(/^bun-/, '')
  const outputPath = join('dist', targetDir, 'openclaude')

  mkdirSync(dirname(outputPath), { recursive: true })

  const proc = Bun.spawnSync([
    'bun',
    'build',
    'dist/cli.mjs',
    '--compile',
    `--target=${target}`,
    `--outfile=${outputPath}`,
    '--external', '@aws-sdk/client-bedrock',
    '--external', '@aws-sdk/client-sts',
    '--external', '@aws-sdk/credential-providers',
    '--external', '@azure/identity',
    '--external', 'google-auth-library',
    '--external', '@opentelemetry/exporter-metrics-otlp-grpc',
    '--external', '@opentelemetry/exporter-metrics-otlp-http',
    '--external', '@opentelemetry/exporter-metrics-otlp-proto',
    '--external', '@opentelemetry/exporter-prometheus',
    '--external', '@opentelemetry/exporter-logs-otlp-grpc',
    '--external', '@opentelemetry/exporter-logs-otlp-proto',
    '--external', '@opentelemetry/exporter-trace-otlp-http',
    '--external', '@opentelemetry/exporter-trace-otlp-proto',
    '--external', '@opentelemetry/exporter-logs-otlp-http',
    '--external', '@opentelemetry/exporter-trace-otlp-grpc',
    '--external', '@aws-sdk/client-bedrock-runtime',
  ], {
    stdout: 'inherit',
    stderr: 'inherit',
  })

  if (proc.exitCode !== 0) {
    process.exit(proc.exitCode)
  }

  console.log(`✓ Built ELF for ${target} → ${outputPath}`)
}

console.log(`✓ Completed ELF build for openclaude v${version}`)
