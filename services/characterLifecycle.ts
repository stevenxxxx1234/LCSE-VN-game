import { Character, RelationshipState } from '../types';
import { useCharacterStore } from '../stores/useCharacterStore';
import { buildCharacterBehaviorProfile } from '../domain/characterProfileRules';
import '../domain/v216ModelExtensions';
import { useEroticStatusStore } from '../stores/useEroticStatusStore';
import { useInteractionStore } from '../stores/useInteractionStore';
import { useWorldStore } from '../stores/useWorldStore';
import { useGameStore } from '../stores/useGameStore';
import * as characterImageService from './characterImageService';
import { canonicalizeGender, isFemaleSex } from './genderUtils';
import { createEmptyEroticCard } from '../stores/useEroticStatusStore';
import * as genesisEngine from './genesisEngine';
import { useCharacterInventoryStore } from '../stores/useCharacterInventoryStore';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { assertUniqueCharacterDisplayName, normalizeCharacterDisplayName } from '../domain/characterIdentityRules';
import { scrubCharacterPurgeReferences } from '../domain/characterPurgeRules';
import { getInitialAffinityBonusFromRelationTypes } from '../domain/relationshipBonusRules';
import { mapWorldFactions } from '../domain/worldTerritory';

/** 从所有角色的 affinities / relationships 中通过关系命令移除目标名 */
async function scrubReferencesTo(name: string): Promise<void> {
    const characters = useCharacterStore.getState().getAllCharacters();
    const characterId = characters.find(character => character.name === name)?.characterId;
    const { removeAffinityPair } = await import('./authoritativeRelationshipService');
    const related = characters.filter(character => character.name !== name
        && ((character.affinities || []).some(item => item.targetName === name)
            || (character.relationships || []).some(item => item.with === name)));
    for (const character of related) await removeAffinityPair(character.name, name, true);
    if (characterId) {
        for (const character of useCharacterStore.getState().getAllCharacters()) {
            if (character.characterId === characterId) continue;
            const scrubbed = scrubCharacterPurgeReferences(character as any, { characterId, displayName: name });
            if (!scrubbed.changed) continue;
            useCharacterStore.getState()._internal_updateCharacter(character.characterId || character.name, scrubbed.patch as any, {
                origin: 'character-lifecycle:purge-all-survivor-references',
                parameters: { removedCharacterId: characterId, removedGoalCount: scrubbed.removedGoalIds.length },
            });
        }
    }
}

/** 从所有势力成员名单中移除 */
async function scrubFactionMembers(name: string): Promise<void> {
    const { countries, _internal_setCountries } = useWorldStore.getState();
    if (!countries?.length) return;
    let dirty = false;
    const characterRows = useCharacterStore.getState().getAllCharacters();
    const target = characterRows.find(character => character.name === name);
    const targetId = target?.characterId;
    const targetNameKey = normalizeCharacterDisplayName(name);
    const matchesDeletedName = (value: unknown) => normalizeCharacterDisplayName(value) === targetNameKey;
    const scrubFactionLedger = (assets: any) => {
        if (!assets || !Array.isArray(assets.ledger)) return assets;
        const ledger = assets.ledger.filter((entry: any) => entry?.counterpartyCharacterId !== targetId
            && !String(entry?.description || '').normalize('NFKC').toLowerCase().includes(targetNameKey));
        return ledger.length === assets.ledger.length ? assets : { ...assets, ledger };
    };
    const nameIsUnique = characterRows.filter(character => normalizeCharacterDisplayName(character.name) === targetNameKey).length === 1;
    const next = mapWorldFactions(countries, f => {
        const members = (f.members || []).filter(member => !(nameIsUnique && matchesDeletedName(member)));
        const applications = (f.applications || []).filter(application => application.characterName !== name && (!targetId || application.characterId !== targetId));
        const jobApplications = ((f as any).jobApplications || []).filter((application: any) => application.characterName !== name && (!targetId || application.characterId !== targetId));
        const enrollments = (f.enrollments || []).filter(enrollment => !targetId || enrollment.characterId !== targetId);
        const memberCharacterIds = (f.memberCharacterIds || []).filter(id => !targetId || id !== targetId);
        const roleAssignments = ((f as any).roleAssignments || []).filter((row: any) =>
            targetId ? row.characterId !== targetId : !matchesDeletedName(row.characterName));
        const leader = matchesDeletedName(f.leader) ? '' : f.leader;
        const leaderCharacterId = !targetId || (f as any).leaderCharacterId !== targetId ? (f as any).leaderCharacterId : undefined;
        const ownerCharacterId = !targetId || (f as any).ownerCharacterId !== targetId ? (f as any).ownerCharacterId : undefined;
        const controllerCharacterId = !targetId || (f as any).controllerCharacterId !== targetId ? (f as any).controllerCharacterId : undefined;
        const assets = scrubFactionLedger(f.assets);
        if (members.length !== (f.members || []).length || applications.length !== (f.applications || []).length
            || jobApplications.length !== (((f as any).jobApplications || []).length)
            || enrollments.length !== (f.enrollments || []).length || memberCharacterIds.length !== (f.memberCharacterIds || []).length
            || roleAssignments.length !== (((f as any).roleAssignments || []).length) || leader !== f.leader
            || leaderCharacterId !== (f as any).leaderCharacterId || ownerCharacterId !== (f as any).ownerCharacterId
            || controllerCharacterId !== (f as any).controllerCharacterId || assets !== f.assets) dirty = true;
        return { ...f, assets, members, applications, jobApplications, enrollments, memberCharacterIds, leader,
            roleAssignments, leaderCharacterId, ownerCharacterId, controllerCharacterId };
    });
    if (dirty) await _internal_setCountries(next);
    // Legacy company ownership snapshots are still used by the P5 asset-trading
    // bridge. Remove the deleted identity from other owners' mirrored rosters too.
    for (const owner of useCharacterStore.getState().getAllCharacters()) {
        if (targetId && owner.characterId === targetId) continue;
        const rows = owner.assets?.ownedFactions || [];
        if (!rows.some(faction => faction.leader === name || (faction.members || []).includes(name)
            || ((faction as any).roleAssignments || []).some((row: any) => targetId && row.characterId === targetId)
            || ((faction.assets as any)?.ledger || []).some((entry: any) => entry.counterpartyCharacterId === targetId))) continue;
        const ownedFactions = rows.map(faction => ({
            ...faction,
            assets: scrubFactionLedger(faction.assets),
            leader: matchesDeletedName(faction.leader) ? '' : faction.leader,
            members: (faction.members || []).filter(member => !(nameIsUnique && matchesDeletedName(member))),
            ...((faction as any).jobApplications ? { jobApplications: (faction as any).jobApplications.filter((row: any) => targetId ? row.characterId !== targetId : !matchesDeletedName(row.characterName)) } : {}),
            ...(((faction as any).roleAssignments) ? { roleAssignments: (faction as any).roleAssignments.filter((row: any) => targetId ? row.characterId !== targetId : !matchesDeletedName(row.characterName)) } : {}),
        }));
        useCharacterStore.getState()._internal_updateCharacter(owner.characterId || owner.name, { assets: { ...owner.assets, ownedFactions } }, {
            origin: 'character-lifecycle:purge-legacy-owned-faction-roster', parameters: { removedCharacterId: targetId || name },
        });
    }
}

/** 全维度删除角色（不可用于主角） */
export async function purgeCharacterCompletely(characterName: string): Promise<boolean> {
    const { getProtagonist, getAllCharacters, _internal_removeCharacter } = useCharacterStore.getState();
    const { _setLoading } = useGameStore.getState();
    if (!characterName) return false;
    const requestedNameKey = normalizeCharacterDisplayName(characterName);
    const sameNameTargets = getAllCharacters().filter(character => normalizeCharacterDisplayName(character.name) === requestedNameKey);
    if (sameNameTargets.length !== 1) throw new Error(`角色“${characterName}”存在 ${sameNameTargets.length} 个规范化后同名身份，已拒绝按姓名执行删除，以免误删其他角色。`);
    const target = sameNameTargets[0];
    if (!target) return false;
    if (target.characterId === getProtagonist()?.characterId) return false;
    if (!target.characterId) throw new Error(`角色“${characterName}”缺少稳定身份 ID，已拒绝不安全删除。`);
    // All cleanup uses the exact canonical display name stored on the resolved identity.
    characterName = target.name;
    const otherCharacterNames = getAllCharacters().filter(character => character.characterId !== target.characterId).map(character => character.name).sort((a, b) => b.length - a.length);
    const stripDeletedName = (value: unknown): string => {
        let result = String(value || '');
        const placeholders: string[] = [];
        otherCharacterNames.forEach((otherName, index) => {
            if (!otherName || !result.includes(otherName)) return;
            const token = `\u0000CHAR_${index}\u0000`;
            result = result.split(otherName).join(token);
            placeholders.push(token + '\u0000' + otherName);
        });
        result = result.split(characterName).join('').split(target.characterId || '').join('');
        for (const entry of placeholders) {
            const splitAt = entry.indexOf('\u0000', 1);
            const token = entry.slice(0, splitAt);
            const original = entry.slice(splitAt + 1);
            result = result.split(token).join(original);
        }
        return result;
    };
    const personalBag = target.characterId ? useCharacterInventoryStore.getState().inventories[target.characterId] || [] : [];
    const equippedItems = Object.values(target.equipment || {}).filter(Boolean);

    let stagedMediaOperationId: string | null = null;
    try {
        await executeAuthoritativeMutation({
        mode: 'story', commandType: 'character.purge',
        actorId: useCharacterStore.getState().getProtagonist()?.characterId || 'system',
        // Removal mutates ECS before command execution; do not ask the executor
        // to resolve a target that the preflight cleanup has already removed.
        targetId: null,
        origin: 'character-lifecycle:purge-completely',
        parameters: { characterId: target.characterId || target.name, characterName, discardedPersonalBagCount: personalBag.length, discardedEquippedCount: equippedItems.length, forcePurge: true },
        beforeExecute: async () => {
            // Keep character images in a durable sidecar journal. A crash before the
            // canonical delete commits restores them; a crash after commit finalizes deletion.
            stagedMediaOperationId = await characterImageService.stageCharacterImageDeletion(target.characterId || '', characterName);
            // Relationship, faction, interaction and character identity cleanup share one snapshot.
            const inter = useInteractionStore.getState();
            inter.removeInteractionTarget?.(characterName);
            inter.removeStoryInteractionTarget?.(characterName);

            const erotic = useEroticStatusStore.getState();
            if (erotic.cards?.[characterName]) {
                const cards = { ...erotic.cards };
                delete cards[characterName];
                useEroticStatusStore.setState({ cards });
            }
            await scrubReferencesTo(characterName);
            await scrubFactionMembers(characterName);
            // Remove the deleted identity from every retained narrative segment and structured scene record.
            const game = useGameStore.getState();
            game._setStoryHistory(game.storyHistory.map(segment => ({
                ...segment,
                story: stripDeletedName(segment.story),
                choices: Array.isArray(segment.choices) ? segment.choices.map(choice => stripDeletedName(choice)).filter(Boolean) : segment.choices,
                interactionChoices: Array.isArray(segment.interactionChoices) ? segment.interactionChoices.map(choice => stripDeletedName(choice)).filter(Boolean) : segment.interactionChoices,
                charactersInScene: (segment.charactersInScene || []).filter(entry => entry.name !== characterName),
                affinityChanges: (segment.affinityChanges || []).filter(change => change.source !== characterName && change.target !== characterName),
            })));
            // Clear all durable world/journal records tied to the removed identity.
            const world = useWorldStore.getState();
            useWorldStore.setState({ worldEvents: (world.worldEvents || []).filter(event =>
                !String(event.description || '').includes(characterName) && !String(event.description || '').includes(target.characterId || '')) });
            const { useJournalStore } = await import('../stores/useJournalStore');
            useJournalStore.setState(state => ({
                goals: state.goals.filter(item => !String(item.description || '').includes(characterName) && !String(item.description || '').includes(target.characterId || '')),
                rumors: state.rumors.filter(item => !String(item.description || '').includes(characterName) && !String(item.description || '').includes(target.characterId || '')),
                trackedGoalId: state.goals.some(item => item.id === state.trackedGoalId && !String(item.description || '').includes(characterName) && !String(item.description || '').includes(target.characterId || '')) ? state.trackedGoalId : null,
            }));
            _internal_removeCharacter(characterName, true);
            // A purge removes every edge touching this now-absent endpoint, but
            // must not reconcile/rewrite unrelated active pairs: doing so could
            // discard Edge-only legacy tags or overwrite unresolved projections.
            const { pruneOrphanedRelationEdgesAfterCharacterRemoval } = await import('./authoritativeRelationshipService');
            await pruneOrphanedRelationEdgesAfterCharacterRemoval();
            useCharacterStore.setState(s => ({ version: s.version + 1 }));
        },
        mutate: () => true,
        });
    } catch (error) {
        if (stagedMediaOperationId) {
            try { await characterImageService.rollbackCharacterImageOperation(stagedMediaOperationId); }
            catch (mediaRollbackError) {
                _setLoading(true, '角色图片恢复未完成，已锁定写入；请重新打开游戏完成恢复。');
                throw new Error(`${error instanceof Error ? error.message : String(error)}；角色图片补偿失败，恢复日志已保留：${mediaRollbackError instanceof Error ? mediaRollbackError.message : String(mediaRollbackError)}`);
            }
        }
        throw error;
    }

    // The canonical deletion is committed. A failed media finalization leaves a
    // durable journal which startup recovery will safely finish; it never revives the character.
    try { await characterImageService.commitCharacterImageOperation(stagedMediaOperationId); }
    catch (error) { console.warn('[character-purge] image cleanup deferred to startup recovery', error); }
    try { await characterImageService.reconcileCharacterImageOwnership(useCharacterStore.getState().getAllCharacters()); }
    catch (error) { console.warn('[character-purge] orphaned character images cleanup deferred to startup recovery', error); }

    // Clear undo history only after the purge transaction and its media journal have committed.
    const { useTurnHistoryStore } = await import('../stores/useTurnHistoryStore');
    useTurnHistoryStore.getState().clearSnapshots();
    return true;
}

/** 根据临时面板 + 故事上下文生成新角色 */
export async function createCharacterFromTempForm(opts: {
    name: string;
    gender: '男性' | '女性';
    summary: string;
    sceneInteraction?: string;
    rewriteCurrentScene?: boolean;
    /** Legacy callers may still pass this; full purge deliberately releases the old display name. */
    replaceExistingCharacterName?: string;
}): Promise<Character | null> {
    const { getAllCharacters, sanitizeAndCalculateStats } = useCharacterStore.getState();
    // A fully purged identity leaves no name reservation. Reusing that display
    // name is allowed because its CharacterId, media, relationships, memories,
    // inventory and history references were removed with the old identity.
    const name = assertUniqueCharacterDisplayName(getAllCharacters(), opts.name);
    const gender = canonicalizeGender(opts.gender);
    const story = useGameStore.getState().storyHistory.map(s => s.story).join('\n\n');
    const context = {
        fullStory: `${story}\n\n【玩家设定】姓名:${name} 性别:${gender}\n总述:${opts.summary}\n场景互动:${opts.sceneInteraction || ''}`,
        existingNames: getAllCharacters().map(c => c.name),
    };
    // The old identity has already been permanently purged by the caller. A failed
    // generation must never imply that it was retained or restore it from a snapshot.
    const forgedResult = await genesisEngine.forgeCharacterWithRelationshipCandidates(name, gender, context);
    const forged = forgedResult.character;
    if (!forged || forged.name !== name) {
        throw new Error('新人物生成失败；旧人物已经按规则彻底删除，不会恢复。请重新提交新人物信息。');
    }
    // The model may return stale identity fields. Strip them so the new character
    // receives a fresh CharacterId and cannot overwrite a different ECS entity.
    const forgedForNewIdentity = { ...forged } as Character;
    delete (forgedForNewIdentity as Partial<Character>).characterId;
    delete (forgedForNewIdentity as Partial<Character>).entityVersion;
    forgedForNewIdentity.gender = gender;
    if (opts.summary?.trim()) {
        forgedForNewIdentity.description = opts.summary.trim() + (forgedForNewIdentity.description ? `\n${forgedForNewIdentity.description}` : '');
    }
    const finalChar = sanitizeAndCalculateStats(forgedForNewIdentity, {});
    finalChar.gender = gender;
    finalChar.isFollowed = true;

    let createdCharacter: Character | null = null;
    await executeAuthoritativeMutation({
        mode: 'story', commandType: 'character.create',
        actorId: useCharacterStore.getState().getProtagonist()?.characterId || 'system',
        targetId: null,
        origin: 'character-lifecycle:create-from-temp-form',
        parameters: { displayName: name, gender, source: 'temporary-form' },
        mutate: () => {
            // Recheck identity uniqueness at commit time, after the AI call and
            // transaction snapshot have completed; never overwrite a concurrent NPC.
            const latestCharacters = useCharacterStore.getState().getAllCharacters();
            const matchesAtCommit = latestCharacters.some(character =>
                character.name.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase()
                === name.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase()
            );
            if (matchesAtCommit) throw new Error(`人物姓名“${name}”在生成期间已被其他人物使用，已拒绝覆盖。`);
            assertUniqueCharacterDisplayName(latestCharacters, name);
            const erotic = useEroticStatusStore.getState();
            if (erotic.cards?.[name]) throw new Error(`姓名“${name}”仍存在旧情爱状态卡，已拒绝复用旧身份数据。`);
            useCharacterStore.getState()._internal_addOrUpdateCharacter(finalChar);
            if (isFemaleSex(gender)) {
                erotic.upsertCard(createEmptyEroticCard(name, {
                    appearance: buildCharacterBehaviorProfile(finalChar).description,
                    personality: buildCharacterBehaviorProfile(finalChar).personalityTraitsText,
                    desireValue: 15,
                }));
            }
            createdCharacter = useCharacterStore.getState().getAllCharacters().find(character => character.name === name) || null;
            if (!createdCharacter?.characterId) throw new Error('新人物未能写入唯一身份 ID，已中止提交。');
            return createdCharacter.characterId;
        },
    });

    if (forgedResult.relationshipCandidates.length) {
        // Dynamic import avoids a static cycle: the authoritative relationship service
        // already depends on characterLifecycle for the legacy affinity bonus rule.
        const { applyGeneratedRelationshipCandidatesForCharacter } = await import('./authoritativeRelationshipService');
        await applyGeneratedRelationshipCandidatesForCharacter(name, forgedResult.relationshipCandidates, context.fullStory);
    }

    if (opts.rewriteCurrentScene && opts.sceneInteraction?.trim()) {
        // 触发一轮轻量场景重写：由玩家指令说明「替换角色后的场景」
        const { processPlayerAction } = await import('./actionHandler');
        await processPlayerAction(
            `【系统：角色已替换为${name}（${gender}）。请保持在场其他角色行为逻辑不变，仅移除旧角色并按以下互动重写本段场景】${opts.sceneInteraction.trim()}`,
            false,
            { generateText: true, hoursToAdvance: 1, trackedGoal: null }
        );
    }
    return createdCharacter;
}

/** 返回上一步时：删除「仅在被撤销段落首次出现」的角色 */
export function purgeCharactersFirstSeenInSegment(segmentStory: string, remainingHistoryStories: string[]) {
    const remaining = remainingHistoryStories.join('\n');
    // 粗略：从段落实体名单无法直接拿，改为扫描所有 followed 角色——若名字不在剩余历史而在该段中出现，则清除
    const { getAllCharacters } = useCharacterStore.getState();
    const protag = useCharacterStore.getState().getProtagonist()?.name;
    for (const c of getAllCharacters()) {
        if (c.name === protag) continue;
        const inSeg = segmentStory.includes(c.name);
        const inRest = remaining.includes(c.name);
        if (inSeg && !inRest) {
            // 首次出现于被撤销段
            void purgeCharacterCompletely(c.name);
        }
    }
}

/** 关系类型 → 初始好感加成 */
export function affinityBonusFromRelationTypes(types: string[]): number {
    return getInitialAffinityBonusFromRelationTypes(types);
}
