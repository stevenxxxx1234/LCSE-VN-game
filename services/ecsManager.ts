import { Character } from '../types';
import { createCharacterId, createLegacyCharacterId } from '../domain/characterIdentity';
import { assertWorldTextAllowed, assertGeneratedWorldPayload, assertFemaleDescriptionPayload, sanitizeLegacyWorldPayload } from '../domain/worldContentPolicy';
import { normalizeAffinityRecords } from '../domain/affinityRules';
import { assertFemaleOnlyEquipmentSlotShape } from '../domain/characterEquipmentSlotRules';

// Runtime entities are keyed by stable characterId. Legacy name-based callers are
// resolved through a secondary index while old save/snapshot keys remain names.
type Component = Character;
type ComponentName = 'character';

interface Entity {
    id: string; // stable characterId at runtime
    components: Record<ComponentName, Component>;
}

type SerializableEntity = Omit<Entity, 'components'> & {
    components: Record<ComponentName, Omit<Component, 'portraitUrl' | 'fullBodyPortraitUrl'>>
};

class ECSManager {
    private normalizeNameKey(name: string): string {
        return String(name || '').normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();
    }

    private entities: Map<string, Entity> = new Map();
    private nameIndex: Map<string, Set<string>> = new Map();

    private indexName(name: string, id: string): void {
        const key = this.normalizeNameKey(name);
        const bucket = this.nameIndex.get(key) ?? new Set<string>();
        bucket.add(id);
        this.nameIndex.set(key, bucket);
    }

    private unindexName(name: string, id: string): void {
        const key = this.normalizeNameKey(name);
        const bucket = this.nameIndex.get(key);
        if (!bucket) return;
        bucket.delete(id);
        if (bucket.size === 0) this.nameIndex.delete(key);
    }

    private resolveId(identifier: string): string | undefined {
        if (this.entities.has(identifier)) return identifier;
        const bucket = this.nameIndex.get(this.normalizeNameKey(identifier));
        if (!bucket || bucket.size !== 1) return undefined; // ambiguous legacy name fails closed
        return bucket.values().next().value;
    }

    addEntity(entity: Entity): void {
        const character = entity.components.character;
        assertFemaleOnlyEquipmentSlotShape(character);
        assertGeneratedWorldPayload(character, 'ECS 角色创建权威写入');
        if (String(character.gender || '').trim() === '女性' || String(character.gender || '').trim() === '女') {
            assertFemaleDescriptionPayload(character, `ECS 女性角色 ${String(character.name || '')} 创建资料`);
        }
        const stableId = character.characterId || createCharacterId();
        const normalizedName = this.normalizeNameKey(character.name);
        if (!normalizedName) throw new Error('角色姓名不能为空，无法建立 ECS 实体');
        const existingIdForName = this.resolveId(character.name);
        if (existingIdForName && existingIdForName !== stableId) {
            // Existing name-keyed data was historically unique. Never silently
            // overwrite a different identity or route a name to the wrong NPC.
            throw new Error(`角色姓名“${character.name}”已被其他角色使用，无法安全建立同名实体`);
        }
        const prior = this.entities.get(stableId);
        if (prior) this.unindexName(prior.components.character.name, stableId);
        const normalizedCharacter = { ...character, affinities: normalizeAffinityRecords(character.affinities), characterId: stableId };
        this.entities.set(stableId, { id: stableId, components: { character: normalizedCharacter } });
        this.indexName(normalizedCharacter.name, stableId);
    }

    getEntity(identifier: string): Entity | undefined {
        const id = this.resolveId(identifier);
        return id ? this.entities.get(id) : undefined;
    }

    getStableIdByName(name: string): string | undefined {
        return this.resolveId(name);
    }

    removeEntity(identifier: string): void {
        const id = this.resolveId(identifier);
        if (!id) return;
        const entity = this.entities.get(id);
        if (entity) this.unindexName(entity.components.character.name, id);
        this.entities.delete(id);
    }

    hasEntity(identifier: string): boolean {
        return this.resolveId(identifier) !== undefined;
    }

    getComponent<T extends Component>(identifier: string, componentName: ComponentName): T | undefined {
        const entity = this.getEntity(identifier);
        return entity?.components[componentName] as T | undefined;
    }

    updateComponent(identifier: string, componentName: ComponentName, updates: Partial<Component>): void {
        const id = this.resolveId(identifier);
        if (!id) return;
        const entity = this.entities.get(id);
        if (!entity || !entity.components[componentName]) return;
        const oldName = entity.components.character.name;
        const updated = { ...entity.components[componentName], ...updates };
        assertFemaleOnlyEquipmentSlotShape(updated);
        updated.affinities = normalizeAffinityRecords(updated.affinities);
        assertGeneratedWorldPayload(updated, 'ECS 角色更新权威写入');
        if (String(updated.gender || '').trim() === '女性' || String(updated.gender || '').trim() === '女') {
            assertFemaleDescriptionPayload(updated, `ECS 女性角色 ${String(updated.name || '')} 更新资料`);
        }
        const newName = updated.name;
        if (newName !== oldName) {
            const collision = this.resolveId(newName);
            if (collision && collision !== id) {
                throw new Error(`角色姓名“${newName}”已被其他角色使用，不能将角色改名为该名称`);
            }
            this.unindexName(oldName, id);
            this.indexName(newName, id);
        }
        entity.components[componentName] = updated;
    }

    getAllEntitiesWithComponent(componentName: ComponentName): Entity[] {
        return Array.from(this.entities.values()).filter(entity => entity.components[componentName]);
    }

    clear(): void {
        this.entities.clear();
        this.nameIndex.clear();
    }

    /**
     * Keep legacy names as serialized keys and entity.id values so V20.2
     * turn snapshots and protagonistId remain readable. characterId is stored
     * inside the Character payload and becomes the runtime map key on restore.
     */
    toJSON(): Record<string, SerializableEntity> {
        const serializable: Record<string, SerializableEntity> = {};
        const serializedNameKeys = new Set<string>();
        for (const entity of this.entities.values()) {
            const character = entity.components.character;
            assertFemaleOnlyEquipmentSlotShape(character);
            const key = character.name;
            const normalizedKey = this.normalizeNameKey(key);
            if (Object.prototype.hasOwnProperty.call(serializable, key) || serializedNameKeys.has(normalizedKey)) {
                throw new Error(`存档中存在规范化后同名角色“${key}”，为避免覆盖角色数据已拒绝保存`);
            }
            serializedNameKeys.add(normalizedKey);
            const { portraitUrl, fullBodyPortraitUrl, ...serializableCharacter } = character;
            Object.defineProperty(serializable, key, {
                value: { id: key, components: { character: serializableCharacter } },
                enumerable: true, configurable: true, writable: true,
            });
        }
        return serializable;
    }

    /** Accept both legacy name-keyed saves and the current stable-ID payload.
     * Build and validate a replacement index first; a malformed save must never
     * leave the live ECS half-cleared or partially hydrated.
     */
    fromJSON(jsonData: Record<string, SerializableEntity>): void {
        const nextEntities = new Map<string, Entity>();
        const nextNameIndex = new Map<string, Set<string>>();
        for (const legacyKey of Object.keys(jsonData ?? {})) {
            const serialized = jsonData[legacyKey];
            const sourceCharacter = serialized?.components?.character;
            if (!sourceCharacter || typeof sourceCharacter.name !== 'string' || !sourceCharacter.name.trim()) {
                throw new Error(`角色存档实体“${legacyKey}”缺少有效姓名，已拒绝加载`);
            }
            const stableId = sourceCharacter.characterId || createLegacyCharacterId(legacyKey, sourceCharacter.name);
            if (typeof stableId !== 'string' || !/^char_[A-Za-z0-9_-]{8,80}$/.test(stableId)) {
                throw new Error(`角色存档实体“${legacyKey}”包含无效 characterId`);
            }
            const safeCharacterText = sanitizeLegacyWorldPayload(sourceCharacter, `角色旧档[${sourceCharacter.name}]`);
            const character = {
                ...safeCharacterText,
                affinities: normalizeAffinityRecords((safeCharacterText as any).affinities),
                name: assertWorldTextAllowed(sourceCharacter.name, `角色旧档姓名[${legacyKey}]`),
                characterId: stableId,
                entityVersion: typeof sourceCharacter.entityVersion === 'number' && Number.isInteger(sourceCharacter.entityVersion) && sourceCharacter.entityVersion >= 0
                    ? sourceCharacter.entityVersion : 0,
                portraitUrl: undefined,
                fullBodyPortraitUrl: undefined,
            } as Character;
            assertFemaleOnlyEquipmentSlotShape(character);
            if (nextEntities.has(stableId)) {
                throw new Error(`角色存档包含重复 characterId：${stableId}`);
            }
            const normalizedName = this.normalizeNameKey(character.name);
            if (nextNameIndex.has(normalizedName)) {
                const existingId = [...(nextNameIndex.get(normalizedName) || [])][0];
                const existingName = existingId ? nextEntities.get(existingId)?.components.character.name : '未知';
                throw new Error(`角色存档包含重复姓名（规范化后同名）人物「${character.name}」与「${existingName}」，为避免关系与财产误关联已拒绝加载；请先在旧版本中为其中一人改名。`);
            }
            nextEntities.set(stableId, { id: stableId, components: { character } });
            nextNameIndex.set(normalizedName, new Set([stableId]));
        }
        this.entities = nextEntities;
        this.nameIndex = nextNameIndex;
    }
}

export const ecsManager = new ECSManager();
