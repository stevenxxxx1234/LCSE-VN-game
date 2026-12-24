import type { FactionMembershipPolicy, FactionMembershipRecord } from './factionMembershipRules';

/** Optional B-layer member system. Missing fields preserve pre-V416 save behavior. */
declare module '../types' {
  interface Faction {
    /** Five-tier formal member program; independent from employment and student course accounting. */
    membershipPolicy?: FactionMembershipPolicy;
    /** B-layer membership records keyed by stable FactionId + CharacterId. */
    membershipRecords?: FactionMembershipRecord[];
  }
}
