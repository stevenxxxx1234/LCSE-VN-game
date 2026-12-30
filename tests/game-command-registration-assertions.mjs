import assert from 'node:assert/strict';

/**
 * Assert that required commands are both declared by the domain union and
 * present in the runtime whitelist. Keep test contracts independent of the
 * source file's formatting or line wrapping.
 */
export function assertGameCommandsDeclaredAndRegistered(source, requiredCommands) {
  const unionStart = source.indexOf('export type GameCommandType');
  const unionEnd = source.indexOf(';', unionStart);
  const registryStart = source.indexOf('export const GAME_COMMAND_TYPES');
  const registryAssignment = source.indexOf('= [', registryStart);
  const registryEnd = source.indexOf('];', registryAssignment);

  assert.ok(unionStart >= 0 && unionEnd > unionStart, 'GameCommandType union must be discoverable');
  assert.ok(registryStart >= 0 && registryAssignment > registryStart && registryEnd > registryAssignment,
    'GAME_COMMAND_TYPES runtime registry must be discoverable');

  const unionBody = source.slice(unionStart, unionEnd);
  const registryBody = source.slice(registryAssignment + 3, registryEnd);
  const declared = new Set([...unionBody.matchAll(/'([^']+)'/g)].map(match => match[1]));
  const registered = new Set([...registryBody.matchAll(/'([^']+)'/g)].map(match => match[1]));

  for (const command of requiredCommands) {
    assert.ok(declared.has(command), 'command missing from GameCommandType: ' + command);
    assert.ok(registered.has(command), 'command missing from GAME_COMMAND_TYPES: ' + command);
  }
}
