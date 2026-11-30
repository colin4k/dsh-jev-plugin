import type { Agent } from '@deepseek-ai/dsh-agent'

/** The root-agent listing method changed from roots() to list() in DSH rc.5. */
interface RootAgentRegistry {
  roots?: () => readonly Agent[]
  list?: () => readonly Agent[]
}

/** Prefer the legacy method so older Hosts retain their exact behavior. */
export function rootAgents(agents: RootAgentRegistry): readonly Agent[] {
  if (typeof agents.roots === 'function') return agents.roots()
  if (typeof agents.list === 'function') {
    return agents.list().filter(agent => agent.session.header.origin !== 'subagent' && agent.session.header.parentSession === undefined)
  }
  throw new Error('AgentRegistry exposes neither roots() nor list()')
}
