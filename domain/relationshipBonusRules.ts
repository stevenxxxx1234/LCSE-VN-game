export interface RelationshipBonusCharacter {
  name: string;
  gender?: string;
  relationships?: Array<{ with: string; type: string }>;
}

export interface RelationshipBonusEdge {
  a: string;
  b: string;
  tags?: string[];
}

const MARRIAGE_TYPE = /夫妻|配偶|妻子|丈夫|婚姻|结婚|正妻|夫君/u;
const ROMANTIC_TYPE = /男女朋友|男朋友|女朋友|情侣|恋人|情人|情爱关系|恋爱关系|性伴侣|性爱关系|性关系|床伴|炮友|性奴/u;
const KINSHIP_TYPE = /亲属|亲戚|家属|家人|亲人|母亲|母子|母女|母|父亲|父子|父女|父|儿子|女儿|子女|兄弟|姐妹|哥哥|姐姐|弟弟|妹妹|兄|弟|姐|妹|叔叔|伯伯|舅舅|姑姑|姨妈|侄子|侄女|外甥|外甥女|养父|养母|养子|养女|继父|继母|继子|继女/u;

export function isMarriageRelationshipType(type: string): boolean {
  return MARRIAGE_TYPE.test(String(type || '').normalize('NFKC').trim());
}

/**
 * Initial relationship affinity is a category bonus, never a sum of overlapping
 * keywords: marriage +20; romantic/sexual +10; kinship +10; ordinary social ties +0.
 */
export function getInitialAffinityBonusFromRelationTypes(types: readonly string[]): number {
  const joined = (types || []).map(value => String(value || '').normalize('NFKC').trim()).filter(Boolean).join(' ');
  if (MARRIAGE_TYPE.test(joined)) return 20;
  if (ROMANTIC_TYPE.test(joined)) return 10;
  if (KINSHIP_TYPE.test(joined)) return 10;
  return 0;
}

function isFemaleGender(gender: unknown): boolean {
  const value = String(gender || '').normalize('NFKC').trim().toLowerCase();
  return value === '女' || value === '女性' || value === 'female' || value === 'f';
}

function isMaleGender(gender: unknown): boolean {
  const value = String(gender || '').normalize('NFKC').trim().toLowerCase();
  return value === '男' || value === '男性' || value === 'male' || value === 'm';
}

function edgeHasMarriage(edge: RelationshipBonusEdge | undefined): boolean {
  return !!edge?.tags?.some(isMarriageRelationshipType);
}

/**
 * Enforce the game's polygynous marriage rule: a male may have multiple wives,
 * while each female character may have at most one male spouse. The same pair
 * may update/reaffirm its existing marriage. No affinity or relation track is split.
 */
export function getMarriageExclusivityError(
  a: RelationshipBonusCharacter,
  b: RelationshipBonusCharacter,
  characters: readonly RelationshipBonusCharacter[],
  edges: readonly RelationshipBonusEdge[] = [],
): string | null {
  if (isFemaleGender(a.gender) && isMaleGender(b.gender)) {
    return getFemaleSpouseConflict(a, b, characters, edges);
  }
  if (isFemaleGender(b.gender) && isMaleGender(a.gender)) {
    return getFemaleSpouseConflict(b, a, characters, edges);
  }
  return '夫妻关系仅允许男性与女性角色结成。';
}

function getFemaleSpouseConflict(
  female: RelationshipBonusCharacter,
  proposedMale: RelationshipBonusCharacter,
  characters: readonly RelationshipBonusCharacter[],
  edges: readonly RelationshipBonusEdge[],
): string | null {
  for (const other of characters) {
    if (!isMaleGender(other.gender) || other.name === proposedMale.name) continue;
    const projectedMarriage = (female.relationships || []).some(row => row.with === other.name && isMarriageRelationshipType(row.type))
      || (other.relationships || []).some(row => row.with === female.name && isMarriageRelationshipType(row.type));
    const edgeMarriage = edges.some(edge => ((edge.a === female.name && edge.b === other.name) || (edge.a === other.name && edge.b === female.name)) && edgeHasMarriage(edge));
    if (projectedMarriage || edgeMarriage) {
      return `${female.name}已经与${other.name}结成夫妻关系；女性角色只能有一位男性配偶。`;
    }
  }
  return null;
}
