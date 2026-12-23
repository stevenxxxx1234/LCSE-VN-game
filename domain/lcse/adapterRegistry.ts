import type { LcseDomainAdapter, LcseAdapterDescriptor } from './adapter';
import { describeLcseAdapter } from './adapter';

const adapters = new Map<string, LcseDomainAdapter>();
const operationKey = (operationType: string) => operationType.trim().toLowerCase();

export function registerLcseDomainAdapter(adapter: LcseDomainAdapter): () => void {
  if (!adapter || !/^[a-z][a-z0-9._-]{1,95}$/i.test(adapter.domainId)
    || !/^[a-z][a-z0-9._-]{1,95}$/i.test(adapter.operationType)
    || typeof adapter.adapterVersion !== 'string' || !adapter.adapterVersion.trim()
    || !Array.isArray(adapter.supportedStructureTypes) || adapter.supportedStructureTypes.length === 0
    || !adapter.supportedStructureTypes.every(value => typeof value === 'string' && /^[a-z][a-z0-9._-]{0,95}$/i.test(value))
    || !['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(adapter.riskLevel)
    || typeof adapter.getOperationScope !== 'function') throw new Error('LCSE_ADAPTER_DESCRIPTOR_INVALID');
  const key = operationKey(adapter.operationType);
  const existing = adapters.get(key);
  if (existing && existing !== adapter) {
    if (existing.domainId === adapter.domainId && existing.adapterVersion === adapter.adapterVersion) return () => undefined;
    throw new Error(`LCSE_ADAPTER_OPERATION_ALREADY_REGISTERED:${adapter.operationType}`);
  }
  adapters.set(key, adapter);
  return () => { if (adapters.get(key) === adapter) adapters.delete(key); };
}

export function getLcseDomainAdapter(operationType: string): LcseDomainAdapter | undefined {
  return adapters.get(operationKey(operationType));
}

export function listLcseAdapterDescriptors(): LcseAdapterDescriptor[] {
  return [...adapters.values()].map(describeLcseAdapter).sort((a, b) => a.operationType.localeCompare(b.operationType));
}

export function clearLcseDomainAdaptersForTests(): void { adapters.clear(); }
