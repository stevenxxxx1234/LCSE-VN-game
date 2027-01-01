import React from 'react';
import { createRoot } from 'react-dom/client';
import ProfessionDefinitionLibraryPanel from '../../components/ProfessionDefinitionLibraryPanel';
import { getProfessionDefinitionByIdV1 } from '../../domain/professionDefinitionCatalog';
import { createEmptyProfessionDefinitionLibraryStateV1, createProfessionDefinitionV1, resolveCurrentProfessionDefinitionCatalogV1 } from '../../domain/professionDefinitionLibrary';
import { useWorldStore } from '../../stores/useWorldStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { AIPlatform } from '../../types';

let mountedRoot: ReturnType<typeof createRoot> | null = null;
export function mountProfessionDefinitionLibraryPanel(): void {
  // The default profession catalog is already part of the resolved library.
  // Preserve the live world library and seed only IDs that are genuinely absent;
  // recreating baseline IDs as authored records violates stable-ID uniqueness.
  let library = useWorldStore.getState().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
  const existingIds = new Set(resolveCurrentProfessionDefinitionCatalogV1(library, { includeRetired: true }).map(row => row.id));
  for (const id of ['profession.life.legal-services', 'profession.life.female-personal-assistant', 'profession.life.female-erotic-reference', 'profession.cultivation.energy-array-designer']) {
    if (existingIds.has(id)) continue;
    const seed = getProfessionDefinitionByIdV1(id);
    if (!seed) throw new Error('PRE-U05 browser fixture seed missing: ' + id);
    const definition = { ...structuredClone(seed), provenance: { ...seed.provenance, sourceKind: 'player-authored' as const, sourceId: 'pre-u05-browser-fixture:' + id } };
    library = createProfessionDefinitionV1(library, { definition, source: 'manual', createdAtWorldHours: 100 });
    existingIds.add(id);
  }
  useWorldStore.setState({ professionDefinitionLibrary: library });
  useSettingsStore.setState({ aiConfig: { platform: AIPlatform.CUSTOM, config: { textApiUrl: 'http://mock.local/v1', textApiKey: 'pre-u05-test-key', textModel: 'pre-u05-test-model' } } });
  const host = document.createElement('div');
  host.id = 'prestage-profession-definition-library-root';
  document.body.appendChild(host);
  mountedRoot = createRoot(host);
  mountedRoot.render(<ProfessionDefinitionLibraryPanel onClose={() => {}} />);
}
export function readProfessionDefinitionLibraryFixtureState() {
  const library = useWorldStore.getState().professionDefinitionLibrary;
  return { revision: library.revision, records: structuredClone(library.records), definitions: structuredClone(resolveCurrentProfessionDefinitionCatalogV1(library, { includeRetired: true })) };
}
export function unmountProfessionDefinitionLibraryPanel(): void {
  mountedRoot?.unmount();
  mountedRoot = null;
  document.getElementById('prestage-profession-definition-library-root')?.remove();
}
