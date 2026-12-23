import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import Module from 'node:module';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(import.meta.url);
const { GameCommandExecutor, createGameCommand, GameCommandConflictError } = require('../.test-build/domain/gameCommand.js');
const { appendEconomySettlementLedger } = require('../.test-build/domain/economy.js');
const source = fs.readFileSync(path.join(root, 'services/assetTradingService.ts'), 'utf8');
const compiledPath = path.join(root, '.test-build/services/assetTradingService.js');
assert.ok(fs.existsSync(compiledPath), 'focused TypeScript transpilation must produce the asset-trading service');

const originalLoad = Module._load;
let fixture;
const mockCharacterStore = { getState: () => ({
  getAllCharacters: () => [fixture.character],
  _internal_updateCharacter: (_id, updates) => { fixture.character = { ...fixture.character, ...updates }; },
}) };
const mockGameStore = { getState: () => ({ gameTimeInHours: 120 }) };
Module._load = function(request, parent, isMain) {
  if (parent?.filename === compiledPath) {
    if (request === '../domain/v214ModelExtensions') return {};
    if (request === '../domain/economy') return require('../.test-build/domain/economy.js');
    if (request === './authoritativeMutation') return { executeAuthoritativeMutation: async input => {
      const command = createGameCommand({ commandType: input.commandType, actorId: input.actorId, targetId: input.targetId,
        commandId: input.commandId, origin: input.origin, parameters: input.parameters,
        expectedWorldVersion: fixture.worldVersion, eventId: `event:${input.commandId}`, createdAt: 1 });
      const replay = fixture.executor.getCompletedResult(command);
      if (replay.found) return replay.result;
      return fixture.executor.execute(command, {
        getWorldVersion: () => fixture.worldVersion,
        getEntityVersion: () => 0,
        incrementWorldVersion: () => { fixture.worldVersion += 1; },
      }, input.mutate);
    } };
    if (request === '../stores/useCharacterStore') return { useCharacterStore: mockCharacterStore };
    if (request === '../stores/useGameStore') return { useGameStore: mockGameStore };
    if (request === '../domain/worldContentPolicy') return { assertWorldTextAllowed: value => value };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const service = require(compiledPath);

function makeFixture() {
  fixture = {
    worldVersion: 0,
    executor: new GameCommandExecutor(),
    character: {
      characterId: 'character-1', lifeStatus: 'alive', assets: {
        currency: 1_000, realEstate: [], businesses: [], stocks: [], vehicles: [], specialVehicles: [],
        ownedFactions: [], knowledgeReserve: [], ledger: [],
      },
    },
  };
  return fixture;
}
const property = { id: 'property-1', name: '测试宅院', description: '交易测试', tier: 1, rarityTier: 1, value: 500, annualIncome: 10 };

// Exact successful purchase retry must be served by command replay before the
// now-existing portfolio item can trip the mutable-state precondition.
{
  const f = makeFixture();
  await service.purchaseAsset({ transactionId: 'buy-1', ownerCharacterId: 'character-1', category: 'realEstate', asset: property, price: 450 });
  const afterFirst = structuredClone(f.character.assets);
  await service.purchaseAsset({ transactionId: 'buy-1', ownerCharacterId: 'character-1', category: 'realEstate', asset: property, price: 450 });
  assert.deepEqual(f.character.assets, afterFirst);
  assert.equal(f.character.assets.currency, 550);
  assert.equal(f.character.assets.realEstate.filter(row => row.id === property.id).length, 1);
  await assert.rejects(service.purchaseAsset({ transactionId: 'buy-1', ownerCharacterId: 'character-1', category: 'realEstate', asset: property, price: 449 }), GameCommandConflictError);
}

// Exact successful sale retry must replay despite the asset no longer being owned.
{
  const f = makeFixture();
  f.character.assets.realEstate = [{ ...property, value: 450 }];
  await service.sellOwnedAsset({ transactionId: 'sell-1', ownerCharacterId: 'character-1', category: 'realEstate', assetId: property.id, salePrice: 400 });
  const afterFirst = structuredClone(f.character.assets);
  await service.sellOwnedAsset({ transactionId: 'sell-1', ownerCharacterId: 'character-1', category: 'realEstate', assetId: property.id, salePrice: 400 });
  assert.deepEqual(f.character.assets, afterFirst);
  assert.equal(f.character.assets.currency, 1_400);
  assert.equal(f.character.assets.realEstate.length, 0);
  await assert.rejects(service.sellOwnedAsset({ transactionId: 'sell-1', ownerCharacterId: 'character-1', category: 'realEstate', assetId: property.id, salePrice: 401 }), GameCommandConflictError);
}

// Settlement IDs are single-use even if the asset state would otherwise permit
// a purchase/sale, and invalid categories fail closed before mutation.
{
  const f = makeFixture();
  const duplicate = { id: 'asset-buy:dup:ledger', kind: 'asset_purchase', occurredAtHours: 120,
    amount: -100, currencyBefore: 1_000, currencyAfter: 900, description: '购买资产：测试宅院', referenceId: property.id };
  f.character.assets.ledger = [duplicate];
  await assert.rejects(service.purchaseAsset({ transactionId: 'dup', ownerCharacterId: 'character-1', category: 'realEstate', asset: property, price: 100 }), /拒绝重复结算/u);
  assert.equal(f.character.assets.currency, 1_000);
  await assert.rejects(service.purchaseAsset({ transactionId: 'bad-category', ownerCharacterId: 'character-1', category: 'stocks', asset: property, price: 100 }), /不支持的资产交易类别/u);
  await assert.rejects(service.purchaseAsset({ transactionId: 99, ownerCharacterId: 'character-1', category: 'realEstate', asset: property, price: 100 }), /交易 ID 不能为空/u);
  await assert.rejects(service.purchaseAsset({ transactionId: 'bad-asset-id', ownerCharacterId: 'character-1', category: 'realEstate', asset: { ...property, id: 7 }, price: 100 }), /待购资产信息无效/u);
}

// Readback is independent: a store adapter that silently ignores the write must
// not return success from the asset-trading service.
{
  const f = makeFixture();
  const update = mockCharacterStore.getState()._internal_updateCharacter;
  mockCharacterStore.getState = () => ({ getAllCharacters: () => [fixture.character], _internal_updateCharacter: () => {} });
  await assert.rejects(service.purchaseAsset({ transactionId: 'readback-fail', ownerCharacterId: 'character-1', category: 'realEstate', asset: property, price: 100 }), /回读失败/u);
  mockCharacterStore.getState = () => ({ getAllCharacters: () => [fixture.character], _internal_updateCharacter: (_id, updates) => { fixture.character = { ...fixture.character, ...updates }; } });
  assert.equal(f.character.assets.currency, 1_000);
  void update;
}

const commandSource = fs.readFileSync(path.join(root, 'domain/gameCommand.ts'), 'utf8');
assert.match(source, /appendEconomySettlementLedger/u);
assert.match(source, /executeAuthoritativeMutation/u);
assert.match(source, /资产交易回读失败/u);
assert.match(source, /State-dependent checks deliberately live inside mutate/u);
assert.match(commandSource, /'economy\.asset\.purchase'/u);
assert.match(commandSource, /'economy\.asset\.sell'/u);
Module._load = originalLoad;
console.log('V20.69.2 asset trading: purchase/sale exact replay, payload conflict, single-use settlement ledger IDs, category guard and independent readback — PASS');
