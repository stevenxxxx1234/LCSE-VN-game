/** PRE-07 V437: explicit territorial governance charter and city delegation metadata. */

import './v425ModelExtensions';

export interface CountryTerritorialGovernanceCharterV1 {
  schemaVersion: 1;
  /** One exact root-registered government Faction is chartered to exercise territorial governance. */
  governingFactionId: string;
  establishedAtWorldHours: number;
  establishedByCharacterId: string;
  sourceEventId: string;
}

declare module '../types' {
  interface Country {
    /**
     * Explicit legal/governance root. Its absence means no A-layer issuer can be
     * newly configured through the authoring service. Existing legacy policies
     * remain readable until migrated/re-chartered.
     */
    territorialGovernance?: CountryTerritorialGovernanceCharterV1;
  }
}

declare module './v425ModelExtensions' {
  interface CityTerritorialAuthorityPolicyV1 {
    /** The root charter government that explicitly delegated this local registry. */
    delegatedByFactionId?: string;
    delegatedAtWorldHours?: number;
    sourceEventId?: string;
  }
}
