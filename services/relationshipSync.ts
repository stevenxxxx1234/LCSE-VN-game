import { Character, RelationshipState, AutonomousAffinityRecord } from '../types';
import { useCharacterStore } from '../stores/useCharacterStore';
import { affinityBonusFromRelationTypes } from './characterLifecycle';
import { mapAffinityValueToState } from './systemCalculator';
import { useRelationStore } from '../stores/useRelationStore';

/** 将 NPC 与主角的关系类型列表同步到双方，并按规则抬高初始好感（不覆盖更高已有值） */
export function syncProtagonistRelations(npcName: string, relationTypes: string[]) {
    const { getProtagonist, getAllCharacters, _internal_updateCharacter } = useCharacterStore.getState();
    const hero = getProtagonist();
    const npc = getAllCharacters().find(c => c.name === npcName);
    if (!hero || !npc || hero.name === npcName) return;

    const types = relationTypes.map(t => t.trim()).filter(Boolean);
    // NPC 侧：只保留与主角的关系为 types
    const otherRels = (npc.relationships || []).filter(r => r.with !== hero.name);
    const npcRels = [...otherRels, ...types.map(type => ({ with: hero.name, type }))];
    // 主角侧：不存「我是她的养母」这种反向文案，只存对称类型标签
    const heroOther = (hero.relationships || []).filter(r => r.with !== npcName);
    const heroRels = [...heroOther, ...types.map(type => ({ with: npcName, type }))];

    const bonus = affinityBonusFromRelationTypes(types);
    const bump = (list: AutonomousAffinityRecord[], target: string): AutonomousAffinityRecord[] => {
        const next = [...list];
        const i = next.findIndex(a => a.targetName === target);
        if (i >= 0) {
            const v = Math.max(next[i].affinityValue, bonus);
            next[i] = { ...next[i], affinityValue: v, state: mapAffinityValueToState(v) };
        } else if (types.length > 0 || bonus > 0) {
            const v = bonus;
            next.push({
                targetName: target,
                affinityValue: v,
                state: mapAffinityValueToState(v),
            });
        }
        return next;
    };

    _internal_updateCharacter(npcName, {
        relationships: npcRels,
        affinities: bump(npc.affinities || [], hero.name),
    });
    _internal_updateCharacter(hero.name, {
        relationships: heroRels,
        affinities: bump(hero.affinities || [], npcName),
    });
    // OPT-PLAN-V2.0：同步写入关系边 SSOT
    try {
        useRelationStore.getState().setTags(npcName, hero.name, types);
        const npcAff = bump(npc.affinities || [], hero.name).find(a => a.targetName === hero.name);
        const heroAff = bump(hero.affinities || [], npcName).find(a => a.targetName === npcName);
        if (npcAff) useRelationStore.getState().setAffinity(npcName, hero.name, npcAff.affinityValue);
        if (heroAff) useRelationStore.getState().setAffinity(hero.name, npcName, heroAff.affinityValue);
    } catch (e) { console.warn('relation edge sync', e); }
}

/** 删除双向好感记录（并可选清掉双方关系标签） */
export function removeAffinityPair(aName: string, bName: string, clearRelationships = true) {
    const { getAllCharacters, _internal_updateCharacter } = useCharacterStore.getState();
    const a = getAllCharacters().find(c => c.name === aName);
    const b = getAllCharacters().find(c => c.name === bName);
    if (a) {
        _internal_updateCharacter(aName, {
            affinities: (a.affinities || []).filter(x => x.targetName !== bName),
            relationships: clearRelationships
                ? (a.relationships || []).filter(r => r.with !== bName)
                : a.relationships,
        });
    }
    if (b) {
        _internal_updateCharacter(bName, {
            affinities: (b.affinities || []).filter(x => x.targetName !== aName),
            relationships: clearRelationships
                ? (b.relationships || []).filter(r => r.with !== aName)
                : b.relationships,
        });
    }
    try { useRelationStore.getState().removeEdge(aName, bName); } catch {}
}

/** 读取 A 与 B 之间的关系类型（以 A 的 relationships 为准） */
export function getRelationTypes(fromName: string, toName: string): string[] {
    const ch = useCharacterStore.getState().getAllCharacters().find(c => c.name === fromName);
    if (!ch) return [];
    return (ch.relationships || []).filter(r => r.with === toName).map(r => r.type).filter(Boolean);
}
