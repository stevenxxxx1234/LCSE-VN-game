/** Explicit issuer configuration for A-layer territorial affiliation commands. */
export interface CountryTerritorialAuthorityPolicyV1 {
  schemaVersion: 1;
  /** Faction allowed to issue/terminate country-level citizenship records. */
  citizenshipIssuerFactionId?: string;
  /** Faction allowed to issue/terminate country-root residency records. */
  residencyIssuerFactionId?: string;
  /** Administrative issuer for military enrollment records. */
  militaryRecruitmentAuthorityFactionId?: string;
  /** Explicit armed-force FactionIds that may be recorded as military affiliations. */
  militaryFactionIds?: string[];
}

export interface CityTerritorialAuthorityPolicyV1 {
  schemaVersion: 1;
  /** Explicit local residency registrar. No implicit inheritance from the parent Country. */
  residencyIssuerFactionId?: string;
}

declare module '../types' {
  interface Country {
    /**
     * Explicit A-layer legal/admin issuer registry. Missing means no authority
     * is configured; the first root Faction, a leader name, or current Location
     * is never treated as sovereign authority by inference.
     */
    territorialAuthority?: CountryTerritorialAuthorityPolicyV1;
  }
  interface City {
    /** Local residency issuer only; citizenship and military enrollment are root-jurisdiction policies. */
    territorialAuthority?: CityTerritorialAuthorityPolicyV1;
  }
}
