//#region packages/jev/lib/types/root-agents.js
/** Prefer the legacy method so older Hosts retain their exact behavior. */
function rootAgents(agents) {
	if (typeof agents.roots === "function") return agents.roots();
	if (typeof agents.list === "function") return agents.list().filter((agent) => agent.session.header.origin !== "subagent" && agent.session.header.parentSession === void 0);
	throw new Error("AgentRegistry exposes neither roots() nor list()");
}
//#endregion
export { rootAgents as t };
