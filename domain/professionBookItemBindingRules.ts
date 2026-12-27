import { ItemCategory, ItemType, type Item } from '../types';
import type { ProfessionDefinitionLibraryStateV1 } from './professionDefinitionLibrary';
import type { ProfessionBookLibraryStateV1, ProfessionBookDefinitionV1 } from './professionBookCatalog';
import { resolveCurrentProfessionBookCatalogV1, validateProfessionBookDefinitionV1 } from './professionBookCatalog';
import { resolveProfessionResourceProfessionSnapshotV1 } from './professionResourceCatalogCore';

export interface ProfessionBookItemBindingRecordV1 {
  schemaVersion: 1;
  recordId: string;
  itemId: string;
  bindingVersion: number;
  changeKind: 'bind' | 'unbind';
  bookDefinitionId: string;
  bookDefinitionVersion: number;
  professionDefinitionId: string;
  professionDefinitionVersion: number;
  /** Lifecycle facts captured at the bind event; later catalog retirement must not invalidate history. */
  bookLifecycleAtBinding: 'active';
  professionLifecycleAtBinding: 'active';
  itemFingerprint: string;
  actorCharacterId: string;
  createdAtWorldHours: number;
}
export interface ProfessionBookItemBindingStateV1 {
  schemaVersion: 1;
  revision: number;
  records: ProfessionBookItemBindingRecordV1[];
}
export interface ProfessionBookItemBindingInputV1 {
  state: ProfessionBookItemBindingStateV1;
  bookLibrary: ProfessionBookLibraryStateV1;
  professionLibrary: ProfessionDefinitionLibraryStateV1;
  item: Item;
  itemId: string;
  bookDefinitionId: string;
  bookDefinitionVersion: number;
  actorCharacterId: string;
  boundAtWorldHours: number;
}
export interface ProfessionBookEnrollmentEvidenceResolutionV1 {
  status: 'RESOLVED' | 'UNKNOWN' | 'CONFLICT';
  ownedBookIds: string[];
  reasons: string[];
}

const ID = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,119}$/u;
const ACTOR_ID = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,159}$/u;
const FINGERPRINT = /^[a-f0-9]{16}$/u;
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
export function fingerprintProfessionBookPhysicalItemV1(item: Item): string {
  if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !ID.test(item.id)
    || item.category !== ItemCategory.BOOK || item.type !== ItemType.PROFESSION_BOOK) {
    throw new Error('PROFESSION_BOOK_ITEM_BINDING:PHYSICAL_PROFESSION_BOOK_REQUIRED');
  }
  return hash(stable({ id: item.id, category: item.category, type: item.type, grade: item.grade, effects: item.effects }));
}
export function createEmptyProfessionBookItemBindingStateV1(): ProfessionBookItemBindingStateV1 {
  return { schemaVersion: 1, revision: 0, records: [] };
}
function latestByItem(state: ProfessionBookItemBindingStateV1): Map<string, ProfessionBookItemBindingRecordV1> {
  const latest = new Map<string, ProfessionBookItemBindingRecordV1>();
  for (const row of state.records) {
    const previous = latest.get(row.itemId);
    if (!previous || row.bindingVersion > previous.bindingVersion) latest.set(row.itemId, row);
  }
  return latest;
}
function exactBook(bookLibrary: ProfessionBookLibraryStateV1, bookId: string, version: number): ProfessionBookDefinitionV1 | null {
  const row = bookLibrary.records.find(record => record.definition.id === bookId
    && record.definition.definitionVersion === version);
  return row ? clone(row.definition) : null;
}
function exactProfession(professionLibrary: ProfessionDefinitionLibraryStateV1, book: ProfessionBookDefinitionV1) {
  return resolveProfessionResourceProfessionSnapshotV1(professionLibrary,
    book.professionDefinitionId, book.professionDefinitionVersion);
}
export function validateProfessionBookItemBindingStateShapeV1(value: unknown): string[] {
  const errors:string[]=[];
  if (!value || typeof value !== 'object' || Array.isArray(value)) return ['PROFESSION_BOOK_ITEM_BINDING:STATE_INVALID'];
  const state=value as ProfessionBookItemBindingStateV1;
  if (state.schemaVersion !== 1 || !Number.isSafeInteger(state.revision) || state.revision < 0
    || !Array.isArray(state.records) || state.revision !== state.records.length || state.records.length > 100_000) {
    return ['PROFESSION_BOOK_ITEM_BINDING:STATE_INVALID'];
  }
  const seen = new Set<string>();
  const byItem = new Map<string, ProfessionBookItemBindingRecordV1[]>();
  for (const row of state.records) {
    if (!row || row.schemaVersion !== 1 || typeof row.itemId !== 'string' || !ID.test(row.itemId)
      || !Number.isSafeInteger(row.bindingVersion) || row.bindingVersion < 1
      || row.recordId !== row.itemId + '@' + row.bindingVersion
      || !['bind','unbind'].includes(row.changeKind)
      || !ID.test(row.bookDefinitionId || '')
      || !Number.isSafeInteger(row.bookDefinitionVersion) || row.bookDefinitionVersion < 1
      || !ID.test(row.professionDefinitionId || '')
      || !Number.isSafeInteger(row.professionDefinitionVersion) || row.professionDefinitionVersion < 1
      || row.bookLifecycleAtBinding !== 'active' || row.professionLifecycleAtBinding !== 'active'
      || !FINGERPRINT.test(row.itemFingerprint || '')
      || !ACTOR_ID.test(row.actorCharacterId || '')
      || !Number.isSafeInteger(row.createdAtWorldHours) || row.createdAtWorldHours < 0) {
      errors.push('PROFESSION_BOOK_ITEM_BINDING:RECORD_INVALID');
      continue;
    }
    if (seen.has(row.recordId)) errors.push('PROFESSION_BOOK_ITEM_BINDING:DUPLICATE_RECORD:' + row.recordId);
    seen.add(row.recordId);
    const rows = byItem.get(row.itemId) || [];
    rows.push(row);
    byItem.set(row.itemId, rows);
  }
  for (const [itemId, rows] of byItem) {
    rows.sort((a,b)=>a.bindingVersion-b.bindingVersion);
    let active: ProfessionBookItemBindingRecordV1 | null = null;
    rows.forEach((row,index)=>{
      if (row.bindingVersion !== index + 1) errors.push('PROFESSION_BOOK_ITEM_BINDING:VERSION_GAP:' + itemId);
      const previous = rows[index-1];
      if (previous && row.createdAtWorldHours < previous.createdAtWorldHours) {
        errors.push('PROFESSION_BOOK_ITEM_BINDING:WORLD_TIME_REGRESSION:' + itemId);
      }
      if (row.changeKind === 'bind') {
        if (active) errors.push('PROFESSION_BOOK_ITEM_BINDING:ITEM_ALREADY_BOUND:' + itemId);
        active = row;
      } else {
        if (!active || !previous || row.bookDefinitionId !== active.bookDefinitionId
          || row.bookDefinitionVersion !== active.bookDefinitionVersion
          || row.professionDefinitionId !== active.professionDefinitionId
          || row.professionDefinitionVersion !== active.professionDefinitionVersion
          || row.itemFingerprint !== active.itemFingerprint) {
          errors.push('PROFESSION_BOOK_ITEM_BINDING:UNBIND_WITHOUT_MATCHING_BIND:' + itemId);
        }
        active = null;
      }
    });
  }
  return [...new Set(errors)];
}

export function validateProfessionBookItemBindingStateV1(
  state: ProfessionBookItemBindingStateV1,
  bookLibrary: ProfessionBookLibraryStateV1,
  professionLibrary: ProfessionDefinitionLibraryStateV1,
): string[] {
  const errors=validateProfessionBookItemBindingStateShapeV1(state);
  if(errors.length) return errors;
  for (const row of state.records) {
    const book = exactBook(bookLibrary, row.bookDefinitionId, row.bookDefinitionVersion);
    if (!book) {
      errors.push('PROFESSION_BOOK_ITEM_BINDING:BOOK_DEFINITION_NOT_FOUND:' + row.bookDefinitionId + '@' + row.bookDefinitionVersion);
      continue;
    }
    const profession = exactProfession(professionLibrary, book);
    if (!profession || profession.id !== row.professionDefinitionId
      || profession.definitionVersion !== row.professionDefinitionVersion) {
      errors.push('PROFESSION_BOOK_ITEM_BINDING:PROFESSION_SNAPSHOT_NOT_FOUND:' + row.bookDefinitionId);
      continue;
    }
    const definitionErrors = validateProfessionBookDefinitionV1(book, profession);
    if (definitionErrors.length) errors.push('PROFESSION_BOOK_ITEM_BINDING:BOOK_DEFINITION_INVALID:' + definitionErrors.join('|'));
  }
  return [...new Set(errors)];
}
function append(state:ProfessionBookItemBindingStateV1,row:ProfessionBookItemBindingRecordV1,
  books:ProfessionBookLibraryStateV1,professions:ProfessionDefinitionLibraryStateV1):ProfessionBookItemBindingStateV1 {
  const next={schemaVersion:1 as const,revision:state.revision+1,records:[...state.records,clone(row)]};
  const errors=validateProfessionBookItemBindingStateV1(next,books,professions);
  if(errors.length)throw new Error('PROFESSION_BOOK_ITEM_BINDING:NEXT_STATE_INVALID:'+errors.join('|'));
  return next;
}
export function bindProfessionBookItemV1(input:ProfessionBookItemBindingInputV1):ProfessionBookItemBindingStateV1 {
  if (!Number.isSafeInteger(input.boundAtWorldHours) || input.boundAtWorldHours < 0) throw new Error('PROFESSION_BOOK_ITEM_BINDING:WORLD_HOUR_INVALID');
  if (!ACTOR_ID.test(input.actorCharacterId || '')) throw new Error('PROFESSION_BOOK_ITEM_BINDING:ACTOR_INVALID');
  const errors=validateProfessionBookItemBindingStateV1(input.state,input.bookLibrary,input.professionLibrary);
  if(errors.length)throw new Error('PROFESSION_BOOK_ITEM_BINDING:STATE_INVALID:'+errors.join('|'));
  if(input.itemId!==input.item?.id)throw new Error('PROFESSION_BOOK_ITEM_BINDING:ITEM_ID_MISMATCH');
  const itemFingerprint=fingerprintProfessionBookPhysicalItemV1(input.item);
  const books=resolveCurrentProfessionBookCatalogV1(input.bookLibrary,input.professionLibrary,{includeRetired:true});
  const book=books.find(row=>row.id===input.bookDefinitionId&&row.definitionVersion===input.bookDefinitionVersion);
  if(!book||book.lifecycle!=='active')throw new Error('PROFESSION_BOOK_ITEM_BINDING:ACTIVE_BOOK_DEFINITION_REQUIRED');
  const profession=exactProfession(input.professionLibrary,book);
  if(!profession||profession.lifecycle!=='active')throw new Error('PROFESSION_BOOK_ITEM_BINDING:ACTIVE_PINNED_PROFESSION_REQUIRED');
  const definitionErrors=validateProfessionBookDefinitionV1(book,profession);
  if(definitionErrors.length)throw new Error('PROFESSION_BOOK_ITEM_BINDING:BOOK_DEFINITION_INVALID:'+definitionErrors.join('|'));
  const latest=latestByItem(input.state).get(input.itemId);
  if(latest?.changeKind==='bind')throw new Error('PROFESSION_BOOK_ITEM_BINDING:ITEM_ALREADY_BOUND');
  const version=(latest?.bindingVersion||0)+1;
  return append(input.state,{schemaVersion:1,recordId:input.itemId+'@'+version,itemId:input.itemId,
    bindingVersion:version,changeKind:'bind',bookDefinitionId:book.id,bookDefinitionVersion:book.definitionVersion,
    professionDefinitionId:book.professionDefinitionId,professionDefinitionVersion:book.professionDefinitionVersion,
    bookLifecycleAtBinding:'active',professionLifecycleAtBinding:'active',
    itemFingerprint,actorCharacterId:input.actorCharacterId,createdAtWorldHours:input.boundAtWorldHours},
    input.bookLibrary,input.professionLibrary);
}
export function unbindProfessionBookItemV1(input:{
  state:ProfessionBookItemBindingStateV1;bookLibrary:ProfessionBookLibraryStateV1;
  professionLibrary:ProfessionDefinitionLibraryStateV1;itemId:string;expectedBindingVersion:number;
  actorCharacterId:string;unboundAtWorldHours:number;
}):ProfessionBookItemBindingStateV1 {
  if(!Number.isSafeInteger(input.unboundAtWorldHours)||input.unboundAtWorldHours<0)throw new Error('PROFESSION_BOOK_ITEM_BINDING:WORLD_HOUR_INVALID');
  if(!ACTOR_ID.test(input.actorCharacterId||''))throw new Error('PROFESSION_BOOK_ITEM_BINDING:ACTOR_INVALID');
  const errors=validateProfessionBookItemBindingStateV1(input.state,input.bookLibrary,input.professionLibrary);
  if(errors.length)throw new Error('PROFESSION_BOOK_ITEM_BINDING:STATE_INVALID:'+errors.join('|'));
  const current=latestByItem(input.state).get(input.itemId);
  if(!current||current.changeKind!=='bind'||current.bindingVersion!==input.expectedBindingVersion)throw new Error('PROFESSION_BOOK_ITEM_BINDING:VERSION_CONFLICT');
  const version=current.bindingVersion+1;
  return append(input.state,{...clone(current),recordId:input.itemId+'@'+version,bindingVersion:version,
    changeKind:'unbind',actorCharacterId:input.actorCharacterId,createdAtWorldHours:input.unboundAtWorldHours},
    input.bookLibrary,input.professionLibrary);
}
export function resolveCurrentProfessionBookItemBindingsV1(state:ProfessionBookItemBindingStateV1):ProfessionBookItemBindingRecordV1[] {
  const latest=latestByItem(state);
  return [...latest.values()].filter(row=>row.changeKind==='bind').map(clone)
    .sort((a,b)=>a.bookDefinitionId.localeCompare(b.bookDefinitionId)||a.itemId.localeCompare(b.itemId));
}
export function resolveProfessionBookEnrollmentEvidenceV1(input:{
  state:ProfessionBookItemBindingStateV1;bookLibrary:ProfessionBookLibraryStateV1;
  professionLibrary:ProfessionDefinitionLibraryStateV1;requiredBookIds:readonly string[];
  ownedItems:readonly Item[];allItems:readonly Item[];
}):ProfessionBookEnrollmentEvidenceResolutionV1 {
  const errors=validateProfessionBookItemBindingStateV1(input.state,input.bookLibrary,input.professionLibrary);
  if(errors.length)return {status:'CONFLICT',ownedBookIds:[],reasons:errors};
  if (!Array.isArray(input.requiredBookIds)
    || input.requiredBookIds.some(id => typeof id !== 'string' || !ID.test(id))
    || new Set(input.requiredBookIds).size !== input.requiredBookIds.length) {
    return { status: 'CONFLICT', ownedBookIds: [], reasons: ['PROFESSION_BOOK_REQUIRED_IDS_INVALID'] };
  }
  if (!Array.isArray(input.ownedItems) || !Array.isArray(input.allItems)) {
    return { status: 'CONFLICT', ownedBookIds: [], reasons: ['PROFESSION_BOOK_ITEM_INVENTORY_INVALID'] };
  }
  const activeBooks=resolveCurrentProfessionBookCatalogV1(input.bookLibrary,input.professionLibrary)
    .filter(row=>row.lifecycle==='active');
  const owned=new Set<string>(),unknown:string[]=[],conflicts:string[]=[];
  for(const bookId of input.requiredBookIds){
    const book=activeBooks.find(row=>row.id===bookId);
    if(!book){conflicts.push('PROFESSION_BOOK_DEFINITION_NOT_ACTIVE:'+bookId);continue;}
    const bindings=resolveCurrentProfessionBookItemBindingsV1(input.state)
      .filter(row=>row.bookDefinitionId===bookId&&row.bookDefinitionVersion===book.definitionVersion);
    if(!bindings.length){unknown.push('PROFESSION_BOOK_ITEM_BINDING_NOT_MATERIALIZED:'+bookId);continue;}
    let validOwned=false,validExisting=false;
    for(const binding of bindings){
      const all=input.allItems.filter(item=>item.id===binding.itemId);
      const ownedMatches=input.ownedItems.filter(item=>item.id===binding.itemId);
      if(all.length>1||ownedMatches.length>1){
        conflicts.push('PROFESSION_BOOK_ITEM_IDENTITY_AMBIGUOUS:'+binding.itemId);
        continue;
      }
      if(all.length===0){
        if(ownedMatches.length>0) conflicts.push('PROFESSION_BOOK_ITEM_OWNERSHIP_SNAPSHOT_CONFLICT:'+binding.itemId);
        else unknown.push('PROFESSION_BOOK_ITEM_INSTANCE_MISSING:'+bookId);
        continue;
      }
      const item=all[0];
      try{
        if(fingerprintProfessionBookPhysicalItemV1(item)!==binding.itemFingerprint){
          conflicts.push('PROFESSION_BOOK_ITEM_FINGERPRINT_CONFLICT:'+binding.itemId);
          continue;
        }
        if(ownedMatches.length===1
          && fingerprintProfessionBookPhysicalItemV1(ownedMatches[0])!==binding.itemFingerprint){
          conflicts.push('PROFESSION_BOOK_OWNERSHIP_ITEM_FINGERPRINT_CONFLICT:'+binding.itemId);
          continue;
        }
      }catch{conflicts.push('PROFESSION_BOOK_ITEM_TYPE_CONFLICT:'+binding.itemId);continue;}
      validExisting=true;
      if(ownedMatches.length===1)validOwned=true;
    }
    if(validOwned)owned.add(bookId);
    else if(!validExisting && !unknown.some(reason=>reason==='PROFESSION_BOOK_ITEM_INSTANCE_MISSING:'+bookId))
      unknown.push('PROFESSION_BOOK_ITEM_INSTANCE_MISSING:'+bookId);
  }
  if(conflicts.length)return {status:'CONFLICT',ownedBookIds:[...owned].sort(),reasons:[...new Set(conflicts)]};
  if(unknown.length)return {status:'UNKNOWN',ownedBookIds:[...owned].sort(),reasons:[...new Set(unknown)]};
  return {status:'RESOLVED',ownedBookIds:[...owned].sort(),reasons:[]};
}
