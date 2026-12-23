/**
 * Combines a fixed shortcut intent with optional player-authored instructions.
 * This is prompt composition only: it never executes an action, advances time,
 * mutates a character, or changes either interaction mode's rules.
 */
export function composeShortcutInstruction(basePrompt: string, supplementalInstruction: string): string {
  const base = typeof basePrompt === 'string' ? basePrompt.trim() : '';
  const supplemental = typeof supplementalInstruction === 'string' ? supplementalInstruction.trim() : '';
  if (!base) throw new Error('快捷行动指令不能为空');
  if (supplemental.length > 2000) throw new Error('补充指令不能超过 2000 个字符');
  return supplemental ? `${base}\n\n【玩家补充指令】\n${supplemental}` : base;
}
