import * as React from 'react';
import { createRoot } from 'react-dom/client';
import FactionOrganizationOverviewPanel from '../../components/FactionOrganizationOverviewPanel';

const hqId = 'faction:v547-browser:headquarters';
const regionalId = 'faction:v547-browser:regional';
const subsidiaryId = 'faction:v547-browser:subsidiary';
const passiveId = 'faction:v547-browser:passive';
const ownerId = 'char_v547_browser_owner';

const faction = (id: string, name: string, organizationStructure: any) => ({
  id, name, tier: 3, description: '', leader: '', members: [], memberCharacterIds: [],
  roleAssignments: [], enrollments: [], assets: { currency: 0 }, diplomacy: [],
  organizationStructure,
});
const structure = (nodeKind: string, extra: Record<string, unknown> = {}) => ({
  schemaVersion: 1, nodeKind, controlMode: 'none', controllerFactionIds: [], equityHoldings: [], ...extra,
});

const worldCountries = [{
  id: 'country:v547-browser:root', name: '北境', description: '',
  factions: [
    faction(hqId, '星河集团总部', structure('headquarters')),
    faction(regionalId, '北境区域分公司', structure('branch', {
      parentFactionId: hqId, controlMode: 'operational', controllerFactionIds: [hqId],
    })),
    faction(subsidiaryId, '星河物流子公司', structure('subsidiary', {
      parentFactionId: hqId, controlMode: 'governance', controllerFactionIds: [hqId],
      equityHoldings: [
        { holderKind: 'faction', holderId: hqId, shareBasisPoints: 3_000 },
        { holderKind: 'character', holderId: ownerId, shareBasisPoints: 7_000 },
      ],
    })),
    faction(passiveId, '被投资企业', structure('subsidiary', {
      parentFactionId: hqId, controlMode: 'none', controllerFactionIds: [],
      equityHoldings: [
        { holderKind: 'faction', holderId: hqId, shareBasisPoints: 6_000 },
        { holderKind: 'character', holderId: ownerId, shareBasisPoints: 4_000 },
      ],
    })),
  ],
  cities: [],
}];
const worldCharacters = [{ characterId: ownerId, name: '林远' }];

let root: ReturnType<typeof createRoot> | null = null;
let rootNode: HTMLDivElement | null = null;

export function mountFactionOrganizationOverviewFixture() {
  rootNode = document.createElement('div');
  rootNode.id = 'v547-faction-organization-overview-root';
  document.body.appendChild(rootNode);
  root = createRoot(rootNode);
  root.render(React.createElement(FactionOrganizationOverviewPanel, {
    factionId: hqId,
    worldCountries,
    worldCharacters,
  }));
  return { factionId: hqId, ownerId };
}

export function cleanupFactionOrganizationOverviewFixture() {
  root?.unmount();
  root = null;
  rootNode?.remove();
  rootNode = null;
}
