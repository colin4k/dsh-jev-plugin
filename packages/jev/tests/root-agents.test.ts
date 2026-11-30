import { describe, expect, it, vi } from 'vitest'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { rootAgents } from '../src/root-agents.ts'

const agent = (id: string, subagent = false): Agent => ({ id, session: { header: { origin: subagent ? 'subagent' : 'user' } } }) as Agent

describe('rootAgents', () => {
  it('prefers the legacy roots() method unchanged when both methods exist', () => {
    const legacy = [agent('legacy-root'), agent('legacy-entry', true)]
    const roots = vi.fn(() => legacy)
    const list = vi.fn(() => [agent('modern-root')])

    expect(rootAgents({ roots, list })).toBe(legacy)
    expect(roots).toHaveBeenCalledOnce()
    expect(list).not.toHaveBeenCalled()
  })

  it('filters subagents from list() on rc.5 registries without roots()', () => {
    const modernRoot = agent('modern-root')
    const list = vi.fn(() => [modernRoot, agent('modern-subagent', true)])

    expect(rootAgents({ list })).toEqual([modernRoot])
    expect(list).toHaveBeenCalledOnce()
  })

  it('filters subagents from list() when roots is not callable', () => {
    const modernRoot = agent('modern-root')
    const list = vi.fn(() => [modernRoot, agent('modern-subagent', true)])

    expect(rootAgents({ roots: undefined, list })).toEqual([modernRoot])
    expect(list).toHaveBeenCalledOnce()
  })

  it('fails explicitly when neither listing method exists', () => {
    expect(() => rootAgents({})).toThrow('AgentRegistry exposes neither roots() nor list()')
  })
})
