import * as React from 'react'
import { Box, Text } from '../../ink.js'

export type ClawdPose = 'default' | 'arms-up' | 'look-left' | 'look-right'

type Props = {
  pose?: ClawdPose
}

const OPENCODE_LOGO_LINES = [
  '  █▀▀█  █▀▀  █▀▀█ █▀▀▄ █▀▀',
  '  █  █  █    █  █ █  █ █▀▀',
  '  ▀▀▀▀▀ ▀▀▀  ▀▀▀▀ ▀▀▀  ▀▀▀',
] as const

export function Clawd(_props: Props = {}): React.ReactNode {
  return (
    <Box flexDirection="column">
      {OPENCODE_LOGO_LINES.map(line => (
        <Text key={line} color="blue">
          {line}
        </Text>
      ))}
    </Box>
  )
}
