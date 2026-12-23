import { findForbiddenFemaleDescriptionTerms } from '../domain/worldContentPolicy';

/** Global non-human/animal themes remain banned; object metaphors and body-word
 * restrictions are applied only when the sentence describes a female character. */

export type DualModeValidationResult = {
  ok: boolean;
  step: string;
  message: string;
  hits?: string[];
};

/** 明确违禁复合词 / 非人指女 / 主题 */
const BANNED_PHRASES =
  /心猿意马|龙蛇混杂|蛛丝马迹|像猫一样|妖艳|魔鬼身材|天使容颜|人妖|克苏鲁|粪便|如蛇|天使|神明|尸体|尸骸|血腥|肢解|残肢|断肢/;

/**
 * 动物/兽相关字（字符级，按全游戏规则绝对执行）。「尾」仅属于女性描述禁词，不是全局动物主题禁字。
 */
const ANIMAL_CHARS =
  /[猿马龙蛇狐虎豹狼狗猫鼠鸟鱼虫猪羊牛鸡鸭兔熊狮鹤凤蛛兽禽畜驹驴骡骆驼鹰鸦鹊燕雀蜂蝶蚁蝉蛙龟鳞羽爪蹄鬃]/;

const THEME_BAN = /粪便|克苏鲁|人妖|变性人|妖魔|鬼怪/;

/** 主角主动施事（情爱 V5） */
const PROTAG_ACTIVE =
  /(?:^|[。！？\n])\s*(?:你|夜临)(?:正)?(?:在)?(?:吮吸|抽插|把玩|进入)(?![^。！？]*被)/m;

function findAnimalHits(text: string): string[] {
  const hits = text.match(new RegExp(ANIMAL_CHARS.source, 'g')) || [];
  return [...new Set(hits)];
}

function findFemaleContextHits(text: string, femaleNames: string[] = []): string[] {
  const sentences = text.split(/(?<=[。！？!?；;\n])/u);
  const hits = new Set<string>();
  for (const sentence of sentences) {
    const hasFemaleContext = /她|女人|女性|女子|少女|女修|女NPC|女角色/u.test(sentence) || femaleNames.some(name => name && sentence.includes(name));
    if (!hasFemaleContext) continue;
    const normalized = femaleNames.reduce((value, name) => name ? value.replaceAll(name, '她') : value, sentence);
    for (const hit of findForbiddenFemaleDescriptionTerms(normalized)) hits.add(hit);
  }
  return [...hits];
}

export function validateStoryTextCompliance(text: string, femaleNames: string[] = []): DualModeValidationResult {
  if (!text?.trim()) return { ok: false, step: 'S0', message: '空文本' };
  if (THEME_BAN.test(text)) return { ok: false, step: 'S4', message: '剧情模式主题排除未通过' };
  if (BANNED_PHRASES.test(text)) {
    return {
      ok: false,
      step: 'S1',
      message: '剧情模式词汇过滤未通过',
      hits: text.match(BANNED_PHRASES) || [],
    };
  }
  const femaleHits = findFemaleContextHits(text, femaleNames);
  if (femaleHits.length) return { ok: false, step: 'S2', message: '女性描写违反双模式女性语言与比喻禁令', hits: femaleHits.slice(0, 20) };
  const animalHits = findAnimalHits(text);
  if (animalHits.length) {
    return {
      ok: false,
      step: 'S1',
      message: '剧情模式禁止动物相关字词，必须改写为纯人类表述',
      hits: animalHits.slice(0, 20),
    };
  }
  return { ok: true, step: 'PASS', message: '剧情模式基础合规' };
}

export function validateEroticTextCompliance(text: string, femaleNames: string[] = []): DualModeValidationResult {
  if (!text?.trim()) return { ok: false, step: 'V0', message: '空文本' };
  if (THEME_BAN.test(text)) return { ok: false, step: 'V1', message: '情爱模式主题合规未通过' };
  if (BANNED_PHRASES.test(text)) {
    return {
      ok: false,
      step: 'V2',
      message: '情爱模式词汇过滤未通过',
      hits: text.match(BANNED_PHRASES) || [],
    };
  }
  const femaleHits = findFemaleContextHits(text, femaleNames);
  if (femaleHits.length) return { ok: false, step: 'V3', message: '女性描写违反双模式女性语言与比喻禁令', hits: femaleHits.slice(0, 20) };
  const animalHits = findAnimalHits(text);
  if (animalHits.length) {
    return {
      ok: false,
      step: 'V2',
      message: '情爱模式禁止一切动物相关字词，必须改写为纯人类表述',
      hits: animalHits.slice(0, 20),
    };
  }
  if (PROTAG_ACTIVE.test(text)) {
    return { ok: false, step: 'V5', message: '情爱模式叙事视角：疑似主角主动施事句式' };
  }
  return { ok: true, step: 'PASS', message: '情爱模式基础合规' };
}

export function validateDualModeText(text: string, isErotic: boolean, femaleNames: string[] = []): DualModeValidationResult {
  return isErotic ? validateEroticTextCompliance(text, femaleNames) : validateStoryTextCompliance(text, femaleNames);
}
