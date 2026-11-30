/** Prefer the legacy method so older Hosts retain their exact behavior. */
export function rootAgents(agents) {
    if (typeof agents.roots === 'function')
        return agents.roots();
    if (typeof agents.list === 'function') {
        return agents.list().filter(agent => agent.session.header.origin !== 'subagent' && agent.session.header.parentSession === undefined);
    }
    throw new Error('AgentRegistry exposes neither roots() nor list()');
}
//# sourceMappingURL=root-agents.js.map