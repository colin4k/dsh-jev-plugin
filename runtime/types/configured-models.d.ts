/** Discover typed Jev classifiers from providers already configured in DSH. */
import type { ClassifierApi, ClassifierModel, MutableModels, ProviderHeaders } from '@earendil-works/pi-ai';
import type { JevConfiguredModel, JevModelRef } from './types.ts';
interface ProviderProfile {
    displayName?: unknown;
    baseURL?: unknown;
    apiKeyEnv?: unknown;
    headers?: unknown;
    models?: unknown;
}
export interface ResolvedConfiguredJevModel extends JevConfiguredModel {
    classifier: ClassifierModel<ClassifierApi>;
    credentialRef: string;
    headers?: ProviderHeaders;
}
/** Shared registry used to invoke the built-in classifier implementation. */
export declare function configuredModelStore(): MutableModels;
/** Keep aliases such as `opencodego`/`opencode-go` comparable without leaking profile data. */
export declare function providerProfiles(value: unknown): Readonly<Record<string, ProviderProfile>>;
export declare function isJevModel(id: string, name?: string): boolean;
/** List non-secret classifier options; profile headers and credential values never leave this module. */
export declare function listConfiguredJevModels(value: unknown): JevConfiguredModel[];
/** Resolve one saved reference against the latest redacted DSH model settings. */
export declare function resolveConfiguredJevModel(value: unknown, ref: JevModelRef): ResolvedConfiguredJevModel | undefined;
export {};
//# sourceMappingURL=configured-models.d.ts.map