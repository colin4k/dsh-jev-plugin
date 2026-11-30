import type { Agent } from '@deepseek-ai/dsh-agent';
/** The root-agent listing method changed from roots() to list() in DSH rc.5. */
interface RootAgentRegistry {
    roots?: () => readonly Agent[];
    list?: () => readonly Agent[];
}
/** Prefer the legacy method so older Hosts retain their exact behavior. */
export declare function rootAgents(agents: RootAgentRegistry): readonly Agent[];
export {};
//# sourceMappingURL=root-agents.d.ts.map