/** Additive V20.14 model extensions. No shared dual-mode contract file is modified. */
import type { DerivedEPAttribute } from './attributeRules';
import type { AbilityCategory } from './abilityCatalog';

export type EconomyLedgerKind = 'salary' | 'passive_income' | 'crafting' | 'service' | 'asset_purchase' | 'asset_sale' | 'stock_purchase' | 'stock_sale' | 'inheritance' | 'combat_loot' | 'ransom' | 'transfer' | 'application_fee' | 'tuition' | 'book_purchase' | 'capital_seed';
export interface EconomyLedgerEntry {
  id: string;
  kind: EconomyLedgerKind;
  occurredAtHours: number;
  amount: number;
  currencyBefore: number;
  currencyAfter: number;
  description: string;
  referenceId?: string;
  counterpartyCharacterId?: string;
  counterpartyFactionId?: string;
  relatedOfferId?: string;
  relatedItemId?: string;
  relatedItemName?: string;
}

export type NpcGoalType = 'earn_income' | 'improve_ability' | 'cultivate' | 'insight' | 'join_faction' | 'socialize' | 'protect_assets' | 'explore';
export interface NpcGoalRecord {
  id: string;
  type: NpcGoalType;
  description: string;
  priority: number;
  status: 'active' | 'completed' | 'abandoned';
  createdAtHours: number;
  targetId?: string;
}
export interface NpcMemoryRecord {
  id: string;
  type: 'life_event' | 'relationship' | 'profession' | 'learning' | 'faction' | 'combat' | 'economy' | 'world';
  description: string;
  occurredAtHours: number;
  relatedCharacterIds: string[];
  importance: number;
  /** Committed TurnTransaction that produced this memory; absent only on legacy records. */
  sourceTransactionId?: string;
}
export interface NpcAgentProfile {
  schemaVersion: 1;
  goals: NpcGoalRecord[];
  memories: NpcMemoryRecord[];
  lastDecisionAtHours: number;
  currentIntent?: { goalId: string; action: string; decidedAtHours: number };
}

export interface CombatStatusEffect {
  id: string;
  type: 'bleeding' | 'stunned' | 'guarded' | 'exposed';
  remainingTurns: number;
  magnitude: number;
  sourceCharacterId?: string;
}

export interface CombatSessionState {
  id: string;
  opponentCharacterId: string;
  turn: number;
  startedAtHours: number;
  status: 'active' | 'won' | 'lost' | 'draw' | 'escaped';
  /** Legacy saves omit intent and are interpreted as standard combat. */
  intent?: 'standard' | 'sparring';
  lastCommandId?: string;
  lastRoundResult?: Record<string, unknown>;
}

export interface InheritanceEstateState {
  eventId: string;
  ownerCharacterId: string;
  beneficiaryCharacterId: string | null;
  createdAtHours: number;
  status: 'pending' | 'distributed';
  currencyAtDeath: number;
  assetIds: string[];
  itemIds: string[];
}

/** Typed promise for non-cash ransom assets; redemption requires the canonical asset/faction/territory owner adapter. */
export interface RansomAssetTransferCredential {
  schemaVersion: 1;
  credentialId: string;
  assetKind: 'real_estate' | 'owned_faction' | 'territory';
  assetId: string;
  regionId?: string;
  issuerCharacterId: string;
  beneficiaryCharacterId: string;
  captiveCharacterId: string;
  issuedAtHours: number;
  status: 'issued' | 'redeemed' | 'rejected' | 'expired';
  ruleId: 'ransom-asset-transfer-v1';
  transferAuthority: 'asset-ownership' | 'faction-ownership' | 'territory-control';
}

export interface ServiceReceiptRecord {
  id: string;
  providerCharacterId: string;
  clientCharacterId: string;
  skillId: string;
  title: string;
  description: string;
  fee: number;
  deliveredAtHours: number;
  status: 'delivered';
  professionId?: string;
  minimumSkillTier?: number;
  /** Exact committed domain event that settled this bilateral service transaction. */
  sourceEventId?: string;
  /** Explicit employer attribution; absent means this service is personal and not credited to an organization. */
  contributionFactionId?: string;
}

declare module '../types' {
  interface Item {
    /** Explicit positive EP bonuses applied only while this item is equipped. */
    derivedEPBonuses?: Partial<Record<DerivedEPAttribute, number>>;
  }
  interface Profession {
    /** Salary periods are measured from hire/first observation, not world-calendar boundaries. */
    salaryLastSettledAtHours?: number;
    salaryFractionalRemainder?: number;
    contractStatus?: 'active' | 'terminated';
    employerFactionId?: string;
    /** Exact ability that qualified this role; prevents unrelated skills from authorizing services. */
    jobOpeningId?: string;
    linkedSkillId?: string;
    linkedSkillCategory?: AbilityCategory;
    linkedSkillSubCategory?: string;
  }
  interface PlayerAssets {
    ledger?: EconomyLedgerEntry[];
  }
  interface Character {
    /** Versioned battle-skill growth; intentionally independent from cultivation EP and ability proficiency. */
    battleSkillProgression?: { schemaVersion: 1; ruleId?: string; experience: number; tier: number; masteryRealm: number; settlementReceipts: string[] };
    /** Directed preference for friendly sparring; legacy characters default to neutral interest (50/100). */
    sparringInterest?: number;
    /** Player-controlled policy: lifespan simulation cannot kill this living character. */
    preventDeath?: boolean;
    /** Female NPC may form social/romantic links with the protagonist only. */
    protagonistExclusive?: boolean;
    /** Idempotent narrative notes created when protected lifespan boundaries are reached. */
    lifeSupportHistory?: Array<{ id: string; occurredAtHours: number; action: 'cultivation' | 'longevity_search'; description: string }>;
    npcAgent?: NpcAgentProfile;
    combatEffects?: CombatStatusEffect[];
    combatSession?: CombatSessionState;
    designatedHeirCharacterId?: string | null;
    inheritanceEstate?: InheritanceEstateState;
    /** Independent custody state; does not alter relationship SSOT or either game mode. */
    captivity?: { schemaVersion: 1; captureId?: string; captorCharacterId: string; capturedAtHours: number; status: 'captured'; custodyLocationKind: 'captor-residence' | 'future-facility'; custodyLocationId: string; rescueEligible: boolean };
    /** Idempotent combat disposition receipt for death/loot settlement. */
    combatDispositionReceiptId?: string;
    /** Non-cash ransom certificates awaiting a future canonical ownership-transfer adapter. */
    receivedRansomAssetCredentials?: RansomAssetTransferCredential[];
    serviceHistory?: ServiceReceiptRecord[];
  }
}
