import { beforeEach, describe, expect, test } from 'bun:test'
import {
  DEFAULT_SESSION_MEMORY_CONFIG,
  getIdleTimeThresholdMs,
  getSessionMemoryConfig,
  isIdleTimeTriggerEnabled,
  resetSessionMemoryState,
  setSessionMemoryConfig,
  shouldCoalesceTrigger,
} from './sessionMemoryUtils.js'

describe('sessionMemoryUtils trigger config', () => {
  beforeEach(() => {
    resetSessionMemoryState()
  })

  test('uses default idle trigger settings', () => {
    const config = getSessionMemoryConfig()

    expect(config.idleTimeTriggerEnabled).toBe(
      DEFAULT_SESSION_MEMORY_CONFIG.idleTimeTriggerEnabled,
    )
    expect(config.idleTimeThresholdMs).toBe(
      DEFAULT_SESSION_MEMORY_CONFIG.idleTimeThresholdMs,
    )
    expect(config.triggerCoalesceWindowMs).toBe(
      DEFAULT_SESSION_MEMORY_CONFIG.triggerCoalesceWindowMs,
    )
    expect(isIdleTimeTriggerEnabled()).toBe(false)
    expect(getIdleTimeThresholdMs()).toBe(
      DEFAULT_SESSION_MEMORY_CONFIG.idleTimeThresholdMs,
    )
  })

  test('coalesces near-simultaneous trigger attempts', () => {
    setSessionMemoryConfig({ triggerCoalesceWindowMs: 1000 })

    expect(shouldCoalesceTrigger(1000)).toBe(false)
    expect(shouldCoalesceTrigger(1500)).toBe(true)
    expect(shouldCoalesceTrigger(2001)).toBe(false)
  })

  test('resets coalescing state between runs', () => {
    setSessionMemoryConfig({ triggerCoalesceWindowMs: 1000 })

    expect(shouldCoalesceTrigger(1000)).toBe(false)
    expect(shouldCoalesceTrigger(1500)).toBe(true)

    resetSessionMemoryState()

    expect(shouldCoalesceTrigger(1500)).toBe(false)
  })
})
