/** Deterministic authorization and goodwill rules for quick-gift item transfers. */
export interface TransferRelationshipLike { met?: boolean; senderLinked?: boolean; recipientLinked?: boolean; }
export interface TransferCharacterLike {
  characterId?: string;
  name: string;
  lifeStatus?: string;
}

export function canQuickGiftBetween(
  sender: TransferCharacterLike | null | undefined,
  recipient: TransferCharacterLike | null | undefined,
  relationship: TransferRelationshipLike | null | undefined,
): boolean {
  if (!sender || !recipient || !sender.name || !recipient.name) return false;
  if (sender.characterId && recipient.characterId && sender.characterId === recipient.characterId) return false;
  if (sender.name === recipient.name || recipient.lifeStatus === 'deceased') return false;
  return relationship?.met === true && relationship.senderLinked === true && relationship.recipientLinked === true;
}

/**
 * Gifts are deliberately modest and logarithmic: expensive objects matter more,
 * but a single system gift cannot instantly max a relationship.
 */
export function calculateQuickGiftAffinityBonus(itemValue: number): number {
  if (!Number.isFinite(itemValue) || itemValue <= 0) return 0;
  return Math.min(10, Math.max(1, Math.floor(Math.log10(itemValue + 1))));
}
