import { isFemaleGenderLabel } from './genderRules';

/**
 * Global world-setting guard. This policy applies to every generated content
 * channel, not only visible story paragraphs or one interaction mode.
 */
export const WORLD_CONTENT_POLICY_PROMPT = `
【全游戏内容硬规则】世界中只允许男性与女性人类角色；不允许任何动物/兽类、非人类生物、妖魔鬼怪、灵异存在、宠物、坐骑及其相关建筑、组织、职业、功法、技能、招式或背景。“乳”字本身不属于全局禁字：仅涉及女性人体部位或女性自身生理产物的“双乳”“母乳期”等女性语境允许；涉及动物乳源的“乳制品、奶制品、奶酪、奶油、黄油、酸奶、奶粉”等必须拒绝，不能因女性语境而放行同句中的动物来源商品。所有 AI 返回文本字段（包括人物姓名/简介/性格/动机/喜好/状态卡、事件/传闻/目标/对话/旁白/地点/组织/物品/技能/装备/功法/任务/记忆/摘要/选项，以及结构化 JSON 的所有字符串值和动态字典键）都必须通过同一程序词汇扫描，任何 AI 提供方、生成入口或数据结构都不得绕过。动物相关禁字按字符级规则处理，明确包括猿、马、龙、蛇、蛛、狐、虎、豹、狼、狗、猫、鼠、鸟、鱼、虫、猪、羊、牛、鸡、鸭、鹅、兔、熊、狮、鹤、凤、兽等；这些示例并非完整清单，最终以程序字符级禁字表为准；“尾”作为常见人体方位词不作全局禁字，但在女性描述中禁止出现。还必须遵守双模式规则中非人类/物品词汇及女性描写的绝对比喻禁令；普通物品和花卉可作为物品/场景存在，但不得用来比喻女性。女性角色的外貌、身体、神态、声音、动作描写还必须通过专用词汇校验。女性描述专用规则：绝对禁止把女性与动物、非人类实体、植物、器具、自然景观或其他非女性实体作任何明喻、暗喻、类比；“像、如、似、仿佛、好比、好像、如同、宛如、犹如、恰似、宛若”等词一旦用于比较或形容女性，必须拒绝。女性描述应直接描写人物本身，不得用比喻替代。注意“例如、比如、如期、如实、如果、似乎、相似”等非比较语义不得误判为女性比喻；它们也不得成为规避真正比喻禁令的借口。输出不合格时重生成，最多三次；仍不合格则拒绝该次结果，禁止降级写入、静默保留违规值或只净化故事段落。道路统一称为“街道”，不得输出道路旧称。
`;

/** Character-level bans explicitly include cited examples plus the user's
 * additional rejected characters. This is intentionally stricter than phrase
 * matching: a single occurrence anywhere in generated text is a violation. */
export const FORBIDDEN_WORLD_CHARACTERS: readonly string[] = Object.freeze(
  Array.from('猿马馬龙龍蛇狐虎豹狼狗犬猫鼠鸟鱼虫猪羊牛鸡鸭鹅兔熊狮鹤凤蛛兽禽畜驹驴骡骆驼鹰鸦鹊燕雀蜂蝶蚁蝉蚊蛾蛙龟鳞羽爪蹄鬃蟑螂蟑蝉蟒鲨鲸虾蟹鳄蜥蟾蚕蝎蜈蚣蝠麒鲲鹏驼妖')
);

export class WorldContentPolicyError extends Error {
  readonly code = 'WORLD_CONTENT_POLICY_VIOLATION';
  constructor(readonly fieldPath: string, readonly hits: string[]) {
    super(`${fieldPath}包含当前双模式完整规则禁止的字词：${hits.join('、')}。本次 AI 输出已拒绝，未写入游戏状态。`);
    this.name = 'WorldContentPolicyError';
  }
}

export const FORBIDDEN_WORLD_TERMS: readonly string[] = Object.freeze([
  '乳制品', '奶制品', '奶酪', '奶油', '黄油', '酸奶', '奶粉',
  '妖魔鬼怪', '妖魔', '鬼怪', '妖怪', '鬼魂', '幽灵', '鬼魅', '魔物', '怪物', '妖狐', '狐妖', '鬼王', '阴魂', '灵异', '超自然', '天使', '神明', '神灵', '神魔', '精灵族', '精灵王', '精灵女王', '精灵种族', '精灵生物', '魔鬼', '非人类', '异族',
  '妖兽', '灵兽', '魔兽', '神兽', '兽类', '兽人', '猛兽', '野兽', '异兽', '兽潮', '兽穴', '兽皮', '兽骨', '兽角', '兽化',
  '宠物', '动物园', '动物', '坐骑', '骑乘', '御兽', '马车', '牛车', '驴车', '骡车', '马匹', '一匹马',
  '狗', '猫', '奶牛', '家畜', '家禽', '养殖', '饲养', '畜牧', '动物医院', '宠物店', '采集兽', '小狗', '小猫', '老虎', '白虎', '黑熊', '棕熊', '豹子', '狮子', '狐狸', '兔子', '白兔', '小兔', '老鼠', '松鼠', '蝙蝠', '骆驼', '大象', '猴子', '猿猴', '狼群', '野狼', '飞鸟', '鸟类', '鲸鱼', '鲨鱼', '海豚', '章鱼', '乌贼', '鳄鱼', '海龟', '乌龟', '青蛙', '蟾蜍', '蜥蜴', '壁虎', '蜘蛛', '蝎子', '蜈蚣', '蚂蚁', '蜜蜂', '蝴蝶', '飞蛾', '蚊虫', '苍蝇', '蟑螂', '蚕', '鱼类', '鸟类', '飞鸟', '飞禽', '走兽', '禽兽', '家猫', '家犬', '猎犬', '警犬', '导盲犬', '宠物犬', '宠物猫', '鹿群', '小鹿', '梅花鹿', '麋鹿', '猪', '小猪', '山羊', '绵羊', '小羊', '羊毛', '牛皮', '羊皮', '猪皮', '皮毛', '毛皮', '皮革', '兽肉', '兽血', '兽核', '兽丹', '兽晶', '妖核', '兽蛋', '公鸡', '母鸡', '小鸡', '鸡舍', '鸡蛋', '鸭舍', '小鸭', '鹅', '鹦鹉', '孔雀', '麻雀', '鸽子', '乌鸦', '燕子', '啄木鸟', '丹顶鹤', '蛇', '蜗牛', '蚯蚓', '水母', '海星', '海马', '螃蟹', '螃蟹壳', '龙虾', '虾', '贝壳', '蛤蜊', '牡蛎', '海参', '海胆', '马鞍', '马蹄', '马厩', '马术', '骑马', '牛棚', '羊圈', '猪圈',
  '龙凤', '龙族', '龙形', '化龙', '龙鳞', '龙角', '龙爪', '龙头', '凤羽', '凤翼', '猛虎', '虎拳', '虎爪', '虎啸', '狼牙', '狼爪', '鹰击', '鹰眼', '鹰翼', '蛇形', '蛇毒', '蛇鳞',
  '凤凰', '麒麟', '鲲鹏', '鸟兽', '龙马精神', '狼吞虎咽', '如虎添翼', '狐假虎威', '鱼跃',
  '占卜', '算命', '巫术', '通灵', '招魂', '驱魔', '降妖', '风水师', '灵媒', '巫师', '巫女', '占星', '占星术', '神秘学', '符咒', '符箓', '咒语', '召唤术', '祭坛', '驱邪', '玄学', '魔法', '法术', '法器', '附身',
  '傀儡', '克苏鲁', '克鲁苏', 'Cthulhu', '重口', '重口味', '恶心', '猎奇', '粪便', '人妖', '变性人', '尸体', '尸骸', '尸骨', '尸首', '死尸', '腐尸', '尸块', '骷髅', '血腥', '血肉模糊', '肢解', '残肢', '断肢', '恐怖场景', '恐怖仪式',
]);


/** Female-description-specific vocabulary is contextual: a literal item named
 * “水壶” must remain valid, while using an object/animal metaphor to describe a
 * female character is not. */
export const FORBIDDEN_FEMALE_DESCRIPTION_TERMS: readonly string[] = Object.freeze([
  '缠', '沙哑', '磁性', '慵懒', '天使', '神明',
  '魔鬼身材', '天使容颜', '像猫一样', '好比柳', '如蛇',
]);

/** Comparison markers are prohibited only when they function as comparisons in
 * female-description text. Substring matching was too broad: it rejected ordinary
 * words such as 例如、比如、如期、如实、似乎 and 相似. */
const FEMALE_COMPARISON_MARKERS: readonly string[] = Object.freeze([
  '好比', '仿佛', '如同', '宛如', '犹如', '恰如', '恰似', '宛若', '犹似', '好像', '像是', '像', '如', '似',
]);

function isNonComparativeMarkerUse(text: string, index: number, marker: string): boolean {
  const before = text.slice(Math.max(0, index - 3), index);
  const after = text.slice(index + marker.length);
  if (marker === '如') {
    if (/(?:例|比|譬|假)$/u.test(before)) return true; // 例如、比如、譬如、假如
    if (/^(?:期|实|實|数|數|此|何|果|今|常|意|约|約|愿|願|初|故|上|下|前|后|後|有|需|能|遇|若|实在)/u.test(after)) return true;
  }
  if (marker === '似') {
    if (/(?:相|类|類)$/u.test(before)) return true; // 相似、类似
    if (/^(?:乎|曾|是而非)/u.test(after)) return true; // 似乎、似曾相识、似是而非
  }
  if (marker === '像') {
    if (/(?:图|圖|肖|头|頭|画|畫|影|录|錄|音|想)$/u.test(before)) return true; // 图像、肖像、头像、画像等
    if (/^(?:素|样|樣)$/u.test(after)) return true; // 像素、像样
  }
  return false;
}

function findFemaleComparisonMarkerHits(normalized: string): string[] {
  const hits = new Set<string>();
  const sentences = normalized.split(/(?<=[。！？!?；;\n])/u);
  for (const sentence of sentences) {
    for (const marker of FEMALE_COMPARISON_MARKERS) {
      let from = 0;
      while (from < sentence.length) {
        const index = sentence.indexOf(marker, from);
        if (index < 0) break;
        if (!isNonComparativeMarkerUse(sentence, index, marker)) hits.add(marker);
        from = index + marker.length;
      }
    }
  }
  return [...hits];
}

const FEMALE_DESCRIPTION_FIELDS = new Set([
  'description', 'personalityTraitsText', 'motivation', 'preferencesText',
  'appearance', 'bodyDescription', 'faceDescription', 'voiceDescription',
  'mannerisms', 'personalityDescription', 'profile', 'profileText', 'height', 'bodyType', 'identity', 'identityText',
  'personality', 'temperament', 'mood', 'currentMood', 'expression', 'facialExpression', 'posture', 'movement',
  'appearanceText', 'body', 'face', 'voice', 'voiceTone', 'speechStyle', 'manner', 'likes', 'dislikes',
  'background', 'backstory', 'statusText', 'preferences',
]);

const FEMALE_DESCRIPTION_CONTAINERS = new Set([...FEMALE_DESCRIPTION_FIELDS, 'bodyDetails', 'appearanceDetails', 'physicalDetails', 'visualDetails', 'characterProfile', 'details']);

const FEMALE_METAPHOR_OBJECT_TERMS: readonly string[] = Object.freeze([
  '花', '花朵', '花瓣', '花蕊', '玫瑰', '莲花', '牡丹', '桃花', '柳叶', '柳枝', '月亮', '月光', '星辰', '壶', '羽毛',
  '明珠', '玉石', '瓷器', '湖水', '清泉', '山泉', '溪流', '溪水', '春水', '海洋', '海水', '蜜糖', '甘露',
  '火焰', '烈火', '烛光', '灯火', '冰雪', '冰晶', '白雪', '霜', '刀剑', '宝剑', '利刃', '明镜', '镜子',
  '丝绸', '绸缎', '锦缎', '丝线', '宝石', '珍珠', '水晶', '琥珀', '黄金', '白银', '琉璃',
  '雕塑', '雕像', '艺术品', '瓷娃娃', '木偶', '玩偶', '花瓶', '画卷', '诗篇', '乐曲', '音符',
  '春风', '清风', '微风', '太阳', '月亮', '星辰', '星河', '银河', '云霞', '云朵', '彩虹', '雪花', '水滴', '花园',
]);


function findFemaleObjectMetaphorHits(normalized: string): string[] {
  const hits = new Set<string>();
  const terms = FEMALE_METAPHOR_OBJECT_TERMS.filter(term => normalized.includes(term));
  if (!terms.length) return [];
  // Literal scene/object mentions remain valid (e.g. a woman holding a flower).
  // Reject object terms used as a copular predicate or directly attached to a
  // female/body descriptor, including metaphors without an explicit 比较词.
  const sentences = normalized.split(/(?<=[。！？!?；;\n])/u);
  for (const sentence of sentences) {
    for (const term of terms) {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
      const predicate = new RegExp(`(?:她|女人|女性|女子|少女|女修|她的[^，。！？!?；;]{0,12}|其容貌|其身形)[^，。！？!?；;]{0,12}(?:是|成为|化作|变成|宛若|犹如|恰似)[^，。！？!?；;]{0,8}${escaped}`, 'u');
      const descriptor = new RegExp(`(?:容貌|面容|脸庞|身形|身姿|肌肤|双眸|眼神|腰肢|声音|神态|笑容|气质)[^，。！？!?；;]{0,8}${escaped}`, 'u');
      const reverseDescriptor = new RegExp(`${escaped}[^，。！？!?；;]{0,6}(?:的)?(?:容貌|面容|脸庞|身形|身姿|肌肤|双眸|眼神|腰肢|声音|神态|笑容|气质)`, 'u');
      const idiom = new RegExp(`${escaped}(?:容月貌|一般|一样|似的|般)`, 'u');
      const explicitComparison = new RegExp(`(?:以|拿|用)${escaped}(?:作比|比喻|形容|称作)`, 'u');
      if (predicate.test(sentence) || descriptor.test(sentence) || reverseDescriptor.test(sentence) || idiom.test(sentence) || explicitComparison.test(sentence)) hits.add(term);
    }
  }
  return [...hits];
}

export function findForbiddenFemaleDescriptionTerms(value: string): string[] {
  const normalized = normalizeWorldText(value);
  const lexical = FORBIDDEN_FEMALE_DESCRIPTION_TERMS.filter(term => normalized.includes(term));
  const comparisonMarkers = findFemaleComparisonMarkerHits(normalized);
  const tailDescription = /眼尾|眉尾|发尾|鬓尾|耳尾|尾部特征|尾端|尾梢/u.test(normalized) ? ['尾'] : [];
  return [...new Set([...lexical, ...comparisonMarkers, ...tailDescription, ...findFemaleObjectMetaphorHits(normalized)])];
}

export function assertFemaleDescriptionTextAllowed(value: string, fieldName = '女性角色描述'): string {
  const normalized = assertWorldTextAllowed(value, fieldName);
  const hits = findForbiddenFemaleDescriptionTerms(normalized);
  if (hits.length) throw new WorldContentPolicyError(fieldName, hits);
  return normalized;
}

/** Canonicalize text before matching so compatibility forms and zero-width
 * separators cannot evade the character-level lexical filter. */
export function normalizeWorldText(value: string): string {
  return value.normalize('NFKC')
    .replace(/[\p{Cf}\u034F\u00AD]/gu, '');
}

export function findForbiddenWorldTerms(value: string): string[] {
  const normalized = normalizeWorldText(value);
  const found = new Set<string>();
  for (const character of FORBIDDEN_WORLD_CHARACTERS) {
    if (normalized.includes(character)) found.add(character);
  }
  for (const term of FORBIDDEN_WORLD_TERMS) {
    if (normalized.toLocaleLowerCase().includes(term.toLocaleLowerCase())) found.add(term);
  }
  return [...found];
}

export function assertWorldTextAllowed(value: string, fieldName = '世界内容'): string {
  const normalized = normalizeWorldText(value);
  const hits = findForbiddenWorldTerms(normalized);
  if (hits.length) throw new WorldContentPolicyError(fieldName, hits);
  return normalized;
}

/** Recursively inspect every string leaf in an AI response object. */
export function assertGeneratedWorldPayload<T>(value: T, fieldName = 'AI 输出'): T {
  const visited = new WeakSet<object>();
  const visit = (node: unknown, path: string, inheritedFemale = false): void => {
    if (typeof node === 'string') {
      assertWorldTextAllowed(node, path);
      return;
    }
    if (!node || typeof node !== 'object') return;
    if (visited.has(node as object)) return;
    visited.add(node as object);
    if (Array.isArray(node)) {
      node.forEach((entry, index) => visit(entry, `${path}[${index}]`, inheritedFemale));
      return;
    }
    const record = node as Record<string, unknown>;
    const femaleProfile = inheritedFemale || isFemaleGenderLabel(record.gender);
    for (const [key, entry] of Object.entries(record)) {
      assertWorldTextAllowed(key, `${path}.[key]`);
      if (femaleProfile && typeof entry === 'string' && FEMALE_DESCRIPTION_FIELDS.has(key)) {
        assertFemaleDescriptionTextAllowed(entry, `${path}.${key}`);
      } else if (femaleProfile && key === 'preferences' && entry && typeof entry === 'object') {
        const preferenceText = (entry as Record<string, unknown>).text;
        if (typeof preferenceText === 'string') assertFemaleDescriptionTextAllowed(preferenceText, `${path}.preferences.text`);
        visit(entry, `${path}.${key}`, femaleProfile && FEMALE_DESCRIPTION_CONTAINERS.has(key));
      } else {
        visit(entry, `${path}.${key}`, femaleProfile && FEMALE_DESCRIPTION_CONTAINERS.has(key));
      }
    }
  };
  visit(value, fieldName);
  return value;
}



/** Validate female-description fields on a character payload without treating
 * unrelated inventory, equipment, relationship or world-item descriptions as
 * descriptions of the woman. Status cards use assertFemaleContentPayload, where
 * every content field genuinely belongs to the female-description scope. */
export function assertFemaleDescriptionPayload<T>(value: T, fieldName = '女性角色资料'): T {
  const identityKeys = new Set(['characterName', 'characterId', 'id', 'updatedAtSegmentId']);
  const forcedFemaleContainers = new Set(['bodyDetails', 'appearanceDetails', 'physicalDetails', 'visualDetails', 'characterProfile', 'details']);
  const visit = (node: unknown, path: string, key = '', forceFemale = false, allowDirectFields = true): void => {
    if (typeof node === 'string') {
      if (identityKeys.has(key)) assertWorldTextAllowed(node, path);
      else if (forceFemale || (allowDirectFields && FEMALE_DESCRIPTION_FIELDS.has(key))) assertFemaleDescriptionTextAllowed(node, path);
      else assertWorldTextAllowed(node, path);
      return;
    }
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach((entry, index) => visit(entry, `${path}[${index}]`, key, forceFemale, allowDirectFields));
      return;
    }
    for (const [childKey, childValue] of Object.entries(node as Record<string, unknown>)) {
      assertWorldTextAllowed(childKey, `${path}.[key]`);
      const childFemaleScope = forcedFemaleContainers.has(childKey)
        || (allowDirectFields && FEMALE_DESCRIPTION_FIELDS.has(childKey));
      visit(childValue, `${path}.${childKey}`, childKey, forceFemale || childFemaleScope, childFemaleScope);
    }
  };
  visit(value, fieldName);
  return value;
}

/** Status-card payloads are wholly descriptive of one female NPC. Unlike a
 * generic character object (which may contain equipment/item descriptions),
 * every non-identity string in this payload must pass the female-description
 * language rules, including nested bodyDetails fields and local fallbacks. */
export function assertFemaleContentPayload<T>(value: T, fieldName = '女性角色内容'): T {
  const identityKeys = new Set(['characterName', 'characterId', 'id', 'updatedAtSegmentId']);
  const visited = new WeakSet<object>();
  const visit = (node: unknown, path: string, key = ''): void => {
    if (typeof node === 'string') {
      if (!identityKeys.has(key)) assertFemaleDescriptionTextAllowed(node, path);
      else assertWorldTextAllowed(node, path);
      return;
    }
    if (!node || typeof node !== 'object') return;
    if (visited.has(node as object)) return;
    visited.add(node as object);
    if (Array.isArray(node)) {
      node.forEach((entry, index) => visit(entry, `${path}[${index}]`, key));
      return;
    }
    for (const [childKey, childValue] of Object.entries(node as Record<string, unknown>)) {
      assertWorldTextAllowed(childKey, `${path}.[key]`);
      visit(childValue, `${path}.${childKey}`, childKey);
    }
  };
  visit(value, fieldName);
  return value;
}


/** Clean legacy female-only content recursively while preserving stable IDs.
 * Invalid display names are rejected; descriptive text is sanitized by sentence. */
export function sanitizeLegacyFemaleContentPayload<T>(value: T, fieldName = '女性角色旧内容'): T {
  const identityKeys = new Set(['characterName', 'characterId', 'id', 'updatedAtSegmentId']);
  const visit = (node: unknown, path: string, key = ''): unknown => {
    if (typeof node === 'string') {
      if (identityKeys.has(key)) return assertWorldTextAllowed(node, path);
      return sanitizePersistedWorldText(node, true);
    }
    if (Array.isArray(node)) return node.map((entry, index) => visit(entry, `${path}[${index}]`, key));
    if (!node || typeof node !== 'object') return node;
    const result: Record<string, unknown> = {};
    for (const [childKey, childValue] of Object.entries(node as Record<string, unknown>)) {
      assertWorldTextAllowed(childKey, `${path}.[key]`);
      result[childKey] = visit(childValue, `${path}.${childKey}`, childKey);
    }
    return result;
  };
  return visit(value, fieldName) as T;
}

/** Remove complete sentence units from old persisted text. If a whole field
 * contains banned terms, it becomes empty rather than preserving a bad fragment. */
export function sanitizePersistedWorldText(value: string, femaleDescription = false): string {
  const normalized = normalizeWorldText(value);
  const chunks = normalized.split(/(?<=[。！？!?；;\n])/u);
  return chunks.filter(chunk => findForbiddenWorldTerms(chunk).length === 0
    && (!femaleDescription || findForbiddenFemaleDescriptionTerms(chunk).length === 0)).join('').trim();
}

/** Clean historical character payloads on hydration without mutating identity.
 * Name-like fields fail closed; all other strings are sentence-sanitized. */
export function sanitizeLegacyWorldPayload<T>(value: T, fieldName = '旧档'): T {
  const identityFields = new Set(['characterId', 'entityVersion', 'id', 'assetId', 'portraitAssetId', 'portraitUrl', 'fullBodyPortraitUrl']);
  const visit = (node: unknown, path: string, key = '', inheritedFemale = false): unknown => {
    if (typeof node === 'string') {
      if (identityFields.has(key)) return node;
      return sanitizePersistedWorldText(node, inheritedFemale && FEMALE_DESCRIPTION_FIELDS.has(key));
    }
    if (Array.isArray(node)) return node.map((entry, index) => visit(entry, `${path}[${index}]`, key, inheritedFemale));
    if (!node || typeof node !== 'object') return node;
    const record = node as Record<string, unknown>;
    const femaleProfile = inheritedFemale || isFemaleGenderLabel(record.gender);
    const out: Record<string, unknown> = {};
    for (const [childKey, childValue] of Object.entries(record)) {
      assertWorldTextAllowed(childKey, `${path}.[key]`);
      if (typeof childValue === 'string') {
        const protectedIdentity = identityFields.has(childKey);
        const femaleDescription = femaleProfile && FEMALE_DESCRIPTION_FIELDS.has(childKey);
        out[childKey] = protectedIdentity ? childValue : sanitizePersistedWorldText(childValue, femaleDescription);
      } else if (femaleProfile && childKey === 'preferences' && childValue && typeof childValue === 'object') {
        const preferences = { ...(childValue as Record<string, unknown>) };
        if (typeof preferences.text === 'string') preferences.text = sanitizePersistedWorldText(preferences.text, true);
        out[childKey] = visit(preferences, `${path}.${childKey}`, childKey, femaleProfile && FEMALE_DESCRIPTION_CONTAINERS.has(childKey));
      } else {
        out[childKey] = visit(childValue, `${path}.${childKey}`, childKey, femaleProfile && FEMALE_DESCRIPTION_CONTAINERS.has(childKey));
      }
    }
    return out;
  };
  return visit(value, fieldName) as T;
}

/** Narrative fails closed at sentence boundaries. */
export function sanitizeNarrativeWorldText(value: string): { text: string; removedSentences: number; hits: string[] } {
  const normalized = normalizeWorldText(value);
  const chunks = normalized.split(/(?<=[。！？!?；;\n])/u);
  const kept: string[] = [];
  const hits = new Set<string>();
  let removedSentences = 0;
  for (const chunk of chunks) {
    const found = findForbiddenWorldTerms(chunk);
    if (found.length) {
      removedSentences += 1;
      found.forEach(term => hits.add(term));
    } else {
      kept.push(chunk);
    }
  }
  const text = kept.join('').trim();
  return {
    text: text || (removedSentences ? '相关叙事未能通过当前世界设定校验，本段已略过。' : normalized),
    removedSentences,
    hits: [...hits],
  };
}
