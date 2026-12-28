import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const ts = require('typescript');
const Module = require('node:module');
require.extensions['.ts'] = (mod, filename) => {
 const source=fs.readFileSync(filename,'utf8');
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 mod._compile(compiled,filename);
};
function create(){return init=>{let state;const listeners=new Set();const api=selector=>selector?selector(state):state;api.getState=()=>state;api.setState=(partial,replace=false)=>{const patch=typeof partial==='function'?partial(state):partial;state=replace?patch:{...state,...patch};for(const l of listeners)l(state)};api.subscribe=l=>{listeners.add(l);return()=>listeners.delete(l)};state=init(api.setState,api.getState,api);api.persist={hasHydrated:()=>true,rehydrate:async()=>undefined};return api;};}
let characterPersistOptions;
const middleware={persist:(init,options)=>{if(options?.name==='visualNovelCharacterState_v10')characterPersistOptions=options;return init;},createJSONStorage:factory=>factory()};
let idbStoredCharacterValue=null;
const idbStorage={async getItem(){return idbStoredCharacterValue},async setItem(){},async removeItem(){}};
const originalLoad=Module._load;
Module._load=function(request,parent,isMain){
 if(request==='zustand') return {create};
 if(request==='zustand/middleware') return middleware;
 if(request==='../services/persistentStorage'||request==='./persistentStorage') return {idbStorage};
 if(request==='../services/domainEventJournal') return {getDomainEventJournalReadSnapshot:()=>({readiness:{ready:true},journal:{schemaVersion:1,events:[]}})};
 return originalLoad.call(this,request,parent,isMain);
};
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const {useCharacterStore}=require(path.join(root,'stores/useCharacterStore.ts'));
const {useGameStore}=require(path.join(root,'stores/useGameStore.ts'));
const {ecsManager}=require(path.join(root,'services/ecsManager.ts'));
const {setAuthoritativeWriteContext}=require(path.join(root,'domain/authoritativeWriteContext.ts'));
const {ensureCharacterActivityTimeline,appendCharacterSceneEntryWithResult,isCharacterSceneTimelineReadbackConsistent}=require(path.join(root,'domain/characterTimelineRules.ts'));
useGameStore.setState({gameTimeInHours:500,worldVersion:0});
const characterId='char_v367_store_roundtrip';
const initial=useCharacterStore.getState().sanitizeAndCalculateStats({
 characterId,name:'时间线整链测试角色',gender:'男性',description:'测试简介',personalityTraitsText:'测试性格',
 skills:[],combatStats:{},location:{countryName:'测试国',cityName:'测试城'},
},{});
assert.equal(initial.characterId,characterId);
ecsManager.addEntity({id:characterId,components:{character:{...initial,entityVersion:1}}});
const before=useCharacterStore.getState().getAllCharacters().find(c=>c.characterId===characterId);
assert.ok(before);
const timeline=ensureCharacterActivityTimeline(before,500);
const result=appendCharacterSceneEntryWithResult(timeline,{characterId,worldHour:500,segmentId:'first-scene',mode:'story',story:'这是首轮已生成并通过规则校验的剧情。',location:before.location});
assert.equal(result.status,'retained');
setAuthoritativeWriteContext('v367-test-snapshot');
try {
 useCharacterStore.getState()._internal_updateCharacter(characterId,{activityTimeline:result.timeline},{origin:'story:character-scene-timeline',parameters:{segmentId:'first-scene',mode:'story',retentionOutcome:result.status}});
} finally { setAuthoritativeWriteContext(null); }
const after=useCharacterStore.getState().getAllCharacters().find(c=>c.characterId===characterId);
assert.ok(after);
assert.equal(after.activityTimeline.entries.some(e=>e.id===result.entryId),true);
assert.equal(isCharacterSceneTimelineReadbackConsistent(result,after.activityTimeline),true);
assert.equal(after.entityVersion,2);
// Match the real narrative ordering: the story segment is appended only after
// the authoritative character timeline projection passes its in-memory readback.
const committedSegment = { id: 'first-scene', story: '这是首轮已生成并通过规则校验的剧情。', choices: [], charactersInScene: [{ name: after.name }] };
useGameStore.getState()._addStorySegment(committedSegment);
assert.equal(useGameStore.getState().storyHistory.length, 1);
assert.equal(useGameStore.getState().storyHistory[0].id, 'first-scene');

// A second consecutive scene must append to, not replace or reinitialize, the first.
const secondTimeline = ensureCharacterActivityTimeline(after, 500);
const secondResult = appendCharacterSceneEntryWithResult(secondTimeline, {
 characterId,worldHour:500,segmentId:'second-scene',mode:'story',story:'这是连续推进的第二段剧情。',location:after.location,
});
assert.equal(secondResult.status,'retained');
setAuthoritativeWriteContext('v367-test-snapshot-2');
try {
 useCharacterStore.getState()._internal_updateCharacter(characterId,{activityTimeline:secondResult.timeline},{origin:'story:character-scene-timeline',parameters:{segmentId:'second-scene',mode:'story',retentionOutcome:secondResult.status}});
} finally { setAuthoritativeWriteContext(null); }
const afterSecond=useCharacterStore.getState().getAllCharacters().find(c=>c.characterId===characterId);
assert.ok(afterSecond);
assert.equal(isCharacterSceneTimelineReadbackConsistent(secondResult,afterSecond.activityTimeline),true);
assert.equal(afterSecond.activityTimeline.entries.some(e=>e.id===result.entryId),true,'second scene must not erase first scene evidence');
assert.equal(afterSecond.activityTimeline.entries.some(e=>e.id===secondResult.entryId),true);
setAuthoritativeWriteContext('v367-test-snapshot-3');
try { useCharacterStore.getState()._internal_updateCharacter(characterId,{description:'非时间线字段的权威更新'},{origin:'test:unrelated-character-update'}); }
finally { setAuthoritativeWriteContext(null); }
const afterUnrelated=useCharacterStore.getState().getAllCharacters().find(c=>c.characterId===characterId);
assert.equal(afterUnrelated.activityTimeline.entries.some(e=>e.id===result.entryId),true,'unrelated updates must retain first scene evidence');
assert.equal(afterUnrelated.activityTimeline.entries.some(e=>e.id===secondResult.entryId),true,'unrelated updates must retain second scene evidence');
useGameStore.getState()._addStorySegment({ id:'second-scene',story:'这是连续推进的第二段剧情。',choices:[],charactersInScene:[{name:afterUnrelated.name}] });
assert.deepEqual(useGameStore.getState().storyHistory.map(s=>s.id),['first-scene','second-scene']);

const preHydrationEntities = ecsManager.toJSON();
idbStoredCharacterValue = JSON.stringify({
 state: {
  protagonistId: 'char_v525_hydration_male',
  version: 1,
  ecsState: {
   '恶意水合男性角色': { id: 'char_v525_hydration_male', components: { character: {
    characterId: 'char_v525_hydration_male', name: '恶意水合男性角色', gender: '男性',
    equipment: { LINGERIE: null },
   } } },
  },
 },
 version: 0,
});
assert.ok(characterPersistOptions?.storage?.getItem, 'CharacterStore must expose the real custom hydration adapter to the integration harness');
assert.equal(characterPersistOptions.name, 'visualNovelCharacterState_v10', 'the captured persistence options must belong to CharacterStore');
assert.match(characterPersistOptions.storage.getItem.toString(), /ecsManager\.fromJSON/,
 'the captured storage adapter must be the CharacterStore hydration adapter that rebuilds ECS');
assert.equal(await idbStorage.getItem('visualNovelCharacterState_v10'), idbStoredCharacterValue,
 'the test IndexedDB adapter must expose the crafted persisted payload');
let hydrationError = null;
let hydrationResult;
try { hydrationResult = await characterPersistOptions.storage.getItem('visualNovelCharacterState_v10'); }
catch (error) { hydrationError = error; }
assert.ok(hydrationError, `actual CharacterStore hydration returned instead of rejecting: ${JSON.stringify(hydrationResult)}`);
assert.match(String(hydrationError?.message || hydrationError), /不得定义女性专属槽位/,
 'actual Zustand IndexedDB hydration must reject a male character with an injected null-valued female-only slot');
assert.deepEqual(ecsManager.toJSON(), preHydrationEntities,
 'failed CharacterStore hydration must leave the existing canonical ECS entity map unchanged');
idbStoredCharacterValue = null;

console.log('V367 consecutive story path: actual CharacterStore sanitize → authoritative updates → ECS Map write → memory readback → retained checks → two StoryHistory appends → unrelated character update preserved both scenes.');
Module._load=originalLoad;
