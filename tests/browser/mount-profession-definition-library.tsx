import React from 'react';
import { createRoot } from 'react-dom/client';
import ProfessionDefinitionLibraryPanel from '../../components/ProfessionDefinitionLibraryPanel';

let mountedRoot: ReturnType<typeof createRoot> | null = null;
export function mountProfessionDefinitionLibraryPanel(): void {
  const host = document.createElement('div');
  host.id = 'prestage-profession-definition-library-root';
  document.body.appendChild(host);
  mountedRoot = createRoot(host);
  mountedRoot.render(<ProfessionDefinitionLibraryPanel onClose={() => {}} />);
}
export function unmountProfessionDefinitionLibraryPanel(): void {
  mountedRoot?.unmount();
  mountedRoot = null;
  document.getElementById('prestage-profession-definition-library-root')?.remove();
}
