import { ItemCategory, ItemType, type Item } from '../types';
import type { ProfessionDefinitionLibraryStateV1 } from './professionDefinitionLibrary';
import type { ProfessionToolLibraryStateV1, ProfessionToolDefinitionV1 } from './professionToolCatalog';
import { resolveCurrentProfessionToolCatalogV1, validateProfessionToolDefinitionV1 } from './professionToolCatalog';
import { resolveProfessionResourceProfessionSnapshotV1 } from './professionResourceCatalogCore';

export interface ProfessionToolItemBindingRecordV1 {
  schemaVersion: 1;
  recordId: string;
  itemId: string;
  bindingVersion: number;
  changeKind: 'bind' | 'unbind';
  toolDefinitionId: string;
  toolDefinitionVersion: number;
  professionDefinitionId: string;
  professionDefinitionVersion: number;
  /** Lifecycle facts captured at the bind event; later catalog retirement must not invalidate history. */
  toolLifecycleAtBinding: 'active';
  toolKindAtBinding: ProfessionToolDefinitionV1['toolKind'];
  professionLifecycleAtBinding: 'active';
  itemFingerprint: string;
  actorCharacterId: string;
  createdAtWorldHours: number;
}
export interface ProfessionToolItemBindingStateV1 {
  schemaVersion: 1;
  revision: number;
  records: ProfessionToolItemBindingRecordV1[];
}
export interface ProfessionToolItemBindingInputV1 {
  state: ProfessionToolItemBindingStateV1;
  toolLibrary: ProfessionToolLibraryStateV1;
  professionLibrary: ProfessionDefinitionLibraryStateV1;
  item: Item;
  itemId: string;
  toolDefinitionId: string;
  toolDefinitionVersion: number;
  actorCharacterId: string;
  boundAtWorldHours: number;
}
export interface ProfessionToolEnrollmentEvidenceResolutionV1 {
  status: 'RESOLVED' | 'UNKNOWN' | 'CONFLICT';
  ownedToolIds: string[];
  reasons: string[];
}

const ID = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,119}$/u;
const ACTOR_ID = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,159}$/u;
const FINGERPRINT = /^[a-f0-9]{16}$/u;
const PORTABLE_TOOL_KINDS = new Set<ProfessionToolDefinitionV1['toolKind']>(['hand-tool','instrument','specialized-equipment']);
export function isProfessionToolKindPortableV1(value: unknown): value is ProfessionToolDefinitionV1['toolKind'] {
  return typeof value === 'string' && PORTABLE_TOOL_KINDS.has(value as ProfessionToolDefinitionV1['toolKind']);
}
function clone<T>(value:T):T { return structuredClone(value); }
function stable(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
  const row = value as Record<string, unknown>;
  return '{' + Object.keys(row).filter(key => row[key] !== undefined).sort()
    .map(key => JSON.stringify(key) + ':' + stable(row[key])).join(',') + '}';
}
function hash(value: string): string {
  // 64-bit FNV-1a is a deterministic corruption/mutation fingerprint, not
  // an authentication primitive. Authorization remains a WorldStore concern.
  const mask = 0xffffffffffffffffn;
  let result = 0xcbf29ce484222325n;
  for (let index = 0; index < value.length; index += 1) {
    result = ((result ^ BigInt(value.charCodeAt(index))) * 0x100000001b3n) & mask;
  }
  return result.toString(16).padStart(16, '0');
}
export function fingerprintProfessionToolPhysicalItemV1(item: Item): string {
  if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !ID.test(item.id)
    || item.category !== ItemCategory.SPECIAL || item.type !== ItemType.SPECIAL_EQUIPMENT) {
    throw new Error('PROFESSION_TOOL_ITEM_BINDING:PHYSICAL_PROFESSION_TOOL_REQUIRED');
  }
  return hash(stable({ id: item.id, category: item.category, type: item.type, grade: item.grade, effects: item.effects }));
}
export function createEmptyProfessionToolItemBindingStateV1(): ProfessionToolItemBindingStateV1 {
  return { schemaVersion: 1, revision: 0, records: [] };
}
function latestByItem(state: ProfessionToolItemBindingStateV1): Map<string, ProfessionToolItemBindingRecordV1> {
  const latest = new Map<string, ProfessionToolItemBindingRecordV1>();
  for (const row of state.records) {
    const previous = latest.get(row.itemId);
    if (!previous || row.bindingVersion > previous.bindingVersion) latest.set(row.itemId, row);
  }
  return latest;
}
function exactTool(toolLibrary: ProfessionToolLibraryStateV1, toolId: string, version: number): ProfessionToolDefinitionV1 | null {
  const row = toolLibrary.records.find(record => record.definition.id === toolId
    && record.definition.definitionVersion === version);
  return row ? clone(row.definition) : null;
}
function exactProfession(professionLibrary: ProfessionDefinitionLibraryStateV1, tool: ProfessionToolDefinitionV1) {
  return resolveProfessionResourceProfessionSnapshotV1(professionLibrary,
    tool.professionDefinitionId, tool.professionDefinitionVersion);
}
export function validateProfessionToolItemBindingStateShapeV1(value: unknown): string[] {
  const errors:string[]=[];
  if (!value || typeof value !== 'object' || Array.isArray(value)) return ['PROFESSION_TOOL_ITEM_BINDING:STATE_INVALID'];
  const state=value as ProfessionToolItemBindingStateV1;
  if (state.schemaVersion !== 1 || !Number.isSafeInteger(state.revision) || state.revision < 0
    || !Array.isArray(state.records) || state.revision !== state.records.length || state.records.length > 100_000) {
    return ['PROFESSION_TOOL_ITEM_BINDING:STATE_INVALID'];
  }
  const seen = new Set<string>();
  const byItem = new Map<string, ProfessionToolItemBindingRecordV1[]>();
  for (const row of state.records) {
    if (!row || row.schemaVersion !== 1 || typeof row.itemId !== 'string' || !ID.test(row.itemId)
      || !Number.isSafeInteger(row.bindingVersion) || row.bindingVersion < 1
      || row.recordId !== row.itemId + '@' + row.bindingVersion
      || !['bind','unbind'].includes(row.changeKind)
      || !ID.test(row.toolDefinitionId || '')
      || !Number.isSafeInteger(row.toolDefinitionVersion) || row.toolDefinitionVersion < 1
      || !ID.test(row.professionDefinitionId || '')
      || !Number.isSafeInteger(row.professionDefinitionVersion) || row.professionDefinitionVersion < 1
      || row.toolLifecycleAtBinding !== 'active' || row.professionLifecycleAtBinding !== 'active'
      || !isProfessionToolKindPortableV1(row.toolKindAtBinding)
      || !FINGERPRINT.test(row.itemFingerprint || '')
      || !ACTOR_ID.test(row.actorCharacterId || '')
      || !Number.isSafeInteger(row.createdAtWorldHours) || row.createdAtWorldHours < 0) {
      errors.push('PROFESSION_TOOL_ITEM_BINDING:RECORD_INVALID');
      continue;
    }
    if (seen.has(row.recordId)) errors.push('PROFESSION_TOOL_ITEM_BINDING:DUPLICATE_RECORD:' + row.recordId);
    seen.add(row.recordId);
    const rows = byItem.get(row.itemId) || [];
    rows.push(row);
    byItem.set(row.itemId, rows);
  }
  for (const [itemId, rows] of byItem) {
    rows.sort((a,b)=>a.bindingVersion-b.bindingVersion);
    let active: ProfessionToolItemBindingRecordV1 | null = null;
    rows.forEach((row,index)=>{
      if (row.bindingVersion !== index + 1) errors.push('PROFESSION_TOOL_ITEM_BINDING:VERSION_GAP:' + itemId);
      const previous = rows[index-1];
      if (previous && row.createdAtWorldHours < previous.createdAtWorldHours) {
        errors.push('PROFESSION_TOOL_ITEM_BINDING:WORLD_TIME_REGRESSION:' + itemId);
      }
      if (row.changeKind === 'bind') {
        if (active) errors.push('PROFESSION_TOOL_ITEM_BINDING:ITEM_ALREADY_BOUND:' + itemId);
        active = row;
      } else {
        if (!active || !previous || row.toolDefinitionId !== active.toolDefinitionId
          || row.toolDefinitionVersion !== active.toolDefinitionVersion
          || row.professionDefinitionId !== active.professionDefinitionId
          || row.professionDefinitionVersion !== active.professionDefinitionVersion
          || row.toolKindAtBinding !== active.toolKindAtBinding
          || row.itemFingerprint !== active.itemFingerprint) {
          errors.push('PROFESSION_TOOL_ITEM_BINDING:UNBIND_WITHOUT_MATCHING_BIND:' + itemId);
        }
        active = null;
      }
    });
  }
  return [...new Set(errors)];
}

export function validateProfessionToolItemBindingStateV1(
  state: ProfessionToolItemBindingStateV1,
  toolLibrary: ProfessionToolLibraryStateV1,
  professionLibrary: ProfessionDefinitionLibraryStateV1,
): string[] {
  const errors=validateProfessionToolItemBindingStateShapeV1(state);
  if(errors.length) return errors;
  for (const row of state.records) {
    const tool = exactTool(toolLibrary, row.toolDefinitionId, row.toolDefinitionVersion);
    if (!tool) {
      errors.push('PROFESSION_TOOL_ITEM_BINDING:TOOL_DEFINITION_NOT_FOUND:' + row.toolDefinitionId + '@' + row.toolDefinitionVersion);
      continue;
    }
    if (!isProfessionToolKindPortableV1(tool.toolKind) || row.toolKindAtBinding !== tool.toolKind) {
      errors.push('PROFESSION_TOOL_ITEM_BINDING:TOOL_KIND_MISMATCH:' + row.toolDefinitionId);
    }
    const profession = exactProfession(professionLibrary, tool);
    if (!profession || profession.id !== row.professionDefinitionId
      || profession.definitionVersion !== row.professionDefinitionVersion) {
      errors.push('PROFESSION_TOOL_ITEM_BINDING:PROFESSION_SNAPSHOT_NOT_FOUND:' + row.toolDefinitionId);
      continue;
    }
    const definitionErrors = validateProfessionToolDefinitionV1(tool, profession);
    if (definitionErrors.length) errors.push('PROFESSION_TOOL_ITEM_BINDING:TOOL_DEFINITION_INVALID:' + definitionErrors.join('|'));
  }
  return [...new Set(errors)];
}
function append(state:ProfessionToolItemBindingStateV1,row:ProfessionToolItemBindingRecordV1,
  tools:ProfessionToolLibraryStateV1,professions:ProfessionDefinitionLibraryStateV1):ProfessionToolItemBindingStateV1 {
  const next={schemaVersion:1 as const,revision:state.revision+1,records:[...state.records,clone(row)]};
  const errors=validateProfessionToolItemBindingStateV1(next,tools,professions);
  if(errors.length)throw new Error('PROFESSION_TOOL_ITEM_BINDING:NEXT_STATE_INVALID:'+errors.join('|'));
  return next;
}
export function bindProfessionToolItemV1(input:ProfessionToolItemBindingInputV1):ProfessionToolItemBindingStateV1 {
  if (!Number.isSafeInteger(input.boundAtWorldHours) || input.boundAtWorldHours < 0) throw new Error('PROFESSION_TOOL_ITEM_BINDING:WORLD_HOUR_INVALID');
  if (!ACTOR_ID.test(input.actorCharacterId || '')) throw new Error('PROFESSION_TOOL_ITEM_BINDING:ACTOR_INVALID');
  const errors=validateProfessionToolItemBindingStateV1(input.state,input.toolLibrary,input.professionLibrary);
  if(errors.length)throw new Error('PROFESSION_TOOL_ITEM_BINDING:STATE_INVALID:'+errors.join('|'));
  if(input.itemId!==input.item?.id)throw new Error('PROFESSION_TOOL_ITEM_BINDING:ITEM_ID_MISMATCH');
  const itemFingerprint=fingerprintProfessionToolPhysicalItemV1(input.item);
  const tools=resolveCurrentProfessionToolCatalogV1(input.toolLibrary,input.professionLibrary,{includeRetired:true});
  const tool=tools.find(row=>row.id===input.toolDefinitionId&&row.definitionVersion===input.toolDefinitionVersion);
  if(!tool||tool.lifecycle!=='active')throw new Error('PROFESSION_TOOL_ITEM_BINDING:ACTIVE_TOOL_DEFINITION_REQUIRED');
  if(!isProfessionToolKindPortableV1(tool.toolKind))throw new Error('PROFESSION_TOOL_ITEM_BINDING:NON_PORTABLE_TOOL_KIND');
  const profession=exactProfession(input.professionLibrary,tool);
  if(!profession||profession.lifecycle!=='active')throw new Error('PROFESSION_TOOL_ITEM_BINDING:ACTIVE_PINNED_PROFESSION_REQUIRED');
  const definitionErrors=validateProfessionToolDefinitionV1(tool,profession);
  if(definitionErrors.length)throw new Error('PROFESSION_TOOL_ITEM_BINDING:TOOL_DEFINITION_INVALID:'+definitionErrors.join('|'));
  const latest=latestByItem(input.state).get(input.itemId);
  if(latest?.changeKind==='bind')throw new Error('PROFESSION_TOOL_ITEM_BINDING:ITEM_ALREADY_BOUND');
  const version=(latest?.bindingVersion||0)+1;
  return append(input.state,{schemaVersion:1,recordId:input.itemId+'@'+version,itemId:input.itemId,
    bindingVersion:version,changeKind:'bind',toolDefinitionId:tool.id,toolDefinitionVersion:tool.definitionVersion,
    professionDefinitionId:tool.professionDefinitionId,professionDefinitionVersion:tool.professionDefinitionVersion,
    toolLifecycleAtBinding:'active',toolKindAtBinding:tool.toolKind,professionLifecycleAtBinding:'active',
    itemFingerprint,actorCharacterId:input.actorCharacterId,createdAtWorldHours:input.boundAtWorldHours},
    input.toolLibrary,input.professionLibrary);
}
export function unbindProfessionToolItemV1(input:{
  state:ProfessionToolItemBindingStateV1;toolLibrary:ProfessionToolLibraryStateV1;
  professionLibrary:ProfessionDefinitionLibraryStateV1;itemId:string;expectedBindingVersion:number;
  actorCharacterId:string;unboundAtWorldHours:number;
}):ProfessionToolItemBindingStateV1 {
  if(!Number.isSafeInteger(input.unboundAtWorldHours)||input.unboundAtWorldHours<0)throw new Error('PROFESSION_TOOL_ITEM_BINDING:WORLD_HOUR_INVALID');
  if(!ACTOR_ID.test(input.actorCharacterId||''))throw new Error('PROFESSION_TOOL_ITEM_BINDING:ACTOR_INVALID');
  const errors=validateProfessionToolItemBindingStateV1(input.state,input.toolLibrary,input.professionLibrary);
  if(errors.length)throw new Error('PROFESSION_TOOL_ITEM_BINDING:STATE_INVALID:'+errors.join('|'));
  const current=latestByItem(input.state).get(input.itemId);
  if(!current||current.changeKind!=='bind'||current.bindingVersion!==input.expectedBindingVersion)throw new Error('PROFESSION_TOOL_ITEM_BINDING:VERSION_CONFLICT');
  const version=current.bindingVersion+1;
  return append(input.state,{...clone(current),recordId:input.itemId+'@'+version,bindingVersion:version,
    changeKind:'unbind',actorCharacterId:input.actorCharacterId,createdAtWorldHours:input.unboundAtWorldHours},
    input.toolLibrary,input.professionLibrary);
}
export function resolveCurrentProfessionToolItemBindingsV1(state:ProfessionToolItemBindingStateV1):ProfessionToolItemBindingRecordV1[] {
  const latest=latestByItem(state);
  return [...latest.values()].filter(row=>row.changeKind==='bind').map(clone)
    .sort((a,b)=>a.toolDefinitionId.localeCompare(b.toolDefinitionId)||a.itemId.localeCompare(b.itemId));
}
export function resolveProfessionToolEnrollmentEvidenceV1(input:{
  state:ProfessionToolItemBindingStateV1;toolLibrary:ProfessionToolLibraryStateV1;
  professionLibrary:ProfessionDefinitionLibraryStateV1;requiredToolIds:readonly string[];
  ownedItems:readonly Item[];allItems:readonly Item[];
}):ProfessionToolEnrollmentEvidenceResolutionV1 {
  const errors=validateProfessionToolItemBindingStateV1(input.state,input.toolLibrary,input.professionLibrary);
  if(errors.length)return {status:'CONFLICT',ownedToolIds:[],reasons:errors};
  if (!Array.isArray(input.requiredToolIds)
    || input.requiredToolIds.some(id => typeof id !== 'string' || !ID.test(id))
    || new Set(input.requiredToolIds).size !== input.requiredToolIds.length) {
    return { status: 'CONFLICT', ownedToolIds: [], reasons: ['PROFESSION_TOOL_REQUIRED_IDS_INVALID'] };
  }
  if (!Array.isArray(input.ownedItems) || !Array.isArray(input.allItems)) {
    return { status: 'CONFLICT', ownedToolIds: [], reasons: ['PROFESSION_TOOL_ITEM_INVENTORY_INVALID'] };
  }
  const activeTools=resolveCurrentProfessionToolCatalogV1(input.toolLibrary,input.professionLibrary)
    .filter(row=>row.lifecycle==='active');
  const owned=new Set<string>(),unknown:string[]=[],conflicts:string[]=[];
  for(const toolId of input.requiredToolIds){
    const tool=activeTools.find(row=>row.id===toolId);
    if(!tool){conflicts.push('PROFESSION_TOOL_DEFINITION_NOT_ACTIVE:'+toolId);continue;}
    if(!isProfessionToolKindPortableV1(tool.toolKind)){
      unknown.push('PROFESSION_TOOL_KIND_REQUIRES_FACILITY_OR_LICENSE_EVIDENCE:'+toolId);
      continue;
    }
    const bindings=resolveCurrentProfessionToolItemBindingsV1(input.state)
      .filter(row=>row.toolDefinitionId===toolId&&row.toolDefinitionVersion===tool.definitionVersion);
    if(!bindings.length){unknown.push('PROFESSION_TOOL_ITEM_BINDING_NOT_MATERIALIZED:'+toolId);continue;}
    let validOwned=false,validExisting=false;
    for(const binding of bindings){
      const all=input.allItems.filter(item=>item.id===binding.itemId);
      const ownedMatches=input.ownedItems.filter(item=>item.id===binding.itemId);
      if(all.length>1||ownedMatches.length>1){
        conflicts.push('PROFESSION_TOOL_ITEM_IDENTITY_AMBIGUOUS:'+binding.itemId);
        continue;
      }
      if(all.length===0){
        if(ownedMatches.length>0) conflicts.push('PROFESSION_TOOL_ITEM_OWNERSHIP_SNAPSHOT_CONFLICT:'+binding.itemId);
        else unknown.push('PROFESSION_TOOL_ITEM_INSTANCE_MISSING:'+toolId);
        continue;
      }
      const item=all[0];
      try{
        if(fingerprintProfessionToolPhysicalItemV1(item)!==binding.itemFingerprint){
          conflicts.push('PROFESSION_TOOL_ITEM_FINGERPRINT_CONFLICT:'+binding.itemId);
          continue;
        }
        if(ownedMatches.length===1
          && fingerprintProfessionToolPhysicalItemV1(ownedMatches[0])!==binding.itemFingerprint){
          conflicts.push('PROFESSION_TOOL_OWNERSHIP_ITEM_FINGERPRINT_CONFLICT:'+binding.itemId);
          continue;
        }
      }catch{conflicts.push('PROFESSION_TOOL_ITEM_TYPE_CONFLICT:'+binding.itemId);continue;}
      validExisting=true;
      if(ownedMatches.length===1)validOwned=true;
    }
    if(validOwned)owned.add(toolId);
    else if(!validExisting && !unknown.some(reason=>reason==='PROFESSION_TOOL_ITEM_INSTANCE_MISSING:'+toolId))
      unknown.push('PROFESSION_TOOL_ITEM_INSTANCE_MISSING:'+toolId);
  }
  if(conflicts.length)return {status:'CONFLICT',ownedToolIds:[...owned].sort(),reasons:[...new Set(conflicts)]};
  if(unknown.length)return {status:'UNKNOWN',ownedToolIds:[...owned].sort(),reasons:[...new Set(unknown)]};
  return {status:'RESOLVED',ownedToolIds:[...owned].sort(),reasons:[]};
}
