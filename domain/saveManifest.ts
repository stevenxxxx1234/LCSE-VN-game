import type { SaveBundleV2 } from './saveBundleContract';

export const SAVE_MANIFEST_FORMAT = 'vn-simulator-save-manifest' as const;
export const SAVE_MANIFEST_VERSION = 1 as const;

/**
 * Descriptive integrity manifest. It is not a signature, provenance proof,
 * or cryptographic authenticity claim. No world identity is fabricated when
 * the existing game save does not expose a stable worldId contract.
 */
export interface SaveManifestV1 {
  format: typeof SAVE_MANIFEST_FORMAT;
  manifestVersion: typeof SAVE_MANIFEST_VERSION;
  bundleFormatVersion: number;
  gameSchemaVersion: number;
  createdAt: string;
  includedKeys: string[];
  payloadByteLength: number;
  bundleChecksum: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function createSaveManifest(bundle: SaveBundleV2): SaveManifestV1 {
  const payload = JSON.stringify(bundle.data);
  const includedKeys = Object.keys(bundle.data).sort();
  return {
    format: SAVE_MANIFEST_FORMAT,
    manifestVersion: SAVE_MANIFEST_VERSION,
    bundleFormatVersion: bundle.formatVersion,
    gameSchemaVersion: bundle.gameSchemaVersion,
    createdAt: bundle.createdAt,
    includedKeys,
    payloadByteLength: new TextEncoder().encode(payload).byteLength,
    bundleChecksum: bundle.checksum,
  };
}

export function validateSaveManifest(value: unknown, bundle: SaveBundleV2): { ok: boolean; error?: string } {
  if (!isRecord(value)) return { ok: false, error: '存档 Manifest 结构无效' };
  if (value.format !== SAVE_MANIFEST_FORMAT || value.manifestVersion !== SAVE_MANIFEST_VERSION) {
    return { ok: false, error: '不支持的存档 Manifest 版本' };
  }
  const expected = createSaveManifest(bundle);
  if (value.bundleFormatVersion !== expected.bundleFormatVersion
      || value.gameSchemaVersion !== expected.gameSchemaVersion
      || value.createdAt !== expected.createdAt
      || value.payloadByteLength !== expected.payloadByteLength
      || value.bundleChecksum !== expected.bundleChecksum
      || !Array.isArray(value.includedKeys)
      || value.includedKeys.length !== expected.includedKeys.length
      || !expected.includedKeys.every((key, index) => Object.hasOwn(value.includedKeys as unknown[], index)
        && (value.includedKeys as unknown[])[index] === key)) {
    return { ok: false, error: '存档 Manifest 与快照内容不一致' };
  }
  return { ok: true };
}
