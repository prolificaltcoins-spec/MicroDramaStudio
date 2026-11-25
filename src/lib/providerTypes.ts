export type Capability = 'text' | 'image' | 'audio';

export const CAPABILITIES: Capability[] = ['text', 'image', 'audio'];

export interface ProviderMeta {
  id: string;
  name: string;
  secretName: string;
  defaultBaseUrl: string;
  capabilities: Capability[];
  needsAccountId: boolean;
}

export interface ChainEntry {
  id: string;
  capability: Capability;
  providerId: string;
  modelId: string;
  baseUrl: string;
  accountId: string;
  enabled: boolean;
}

export type ProviderChains = Record<Capability, ChainEntry[]>;
