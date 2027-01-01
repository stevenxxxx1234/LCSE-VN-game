import type { Country, Faction } from '../types';
import '../domain/v213ModelExtensions';
import '../domain/v215ModelExtensions';
import {
  canonicalizeFactionTechniqueCatalogs,
  buildFactionTechniqueOfferFromDefinition,
  buildFactionTechniqueLibrarySnapshot,
} from '../domain/factionTechniqueCatalogRules';
import {
  resolveAndValidateTechniqueDefinitionReference,
  resolveCurrentTechniqueDefinition,
} from '../domain/techniqueLibraryRules';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { useWorldStore } from '../stores/useWorldStore';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';

type FactionLocation = { country: Country; faction: Faction };

function listFactionLocations(countries: readonly Country[]): FactionLocation[] {
  return (countries || []).flatMap(country => [
    ...(country.factions || []).map(faction => ({ country, faction })),
    ...(country.cities || []).flatMap(city => (city.factions || []).map(faction => ({ country, faction }))),
  ]);
}

function findFaction(countries: readonly Country[], factionId: string): Faction {
  const matches = listFactionLocations(countries).filter(row => row.faction.id === factionId);
  if (matches.length !== 1) throw new Error(matches.length ? 'FACTION_TECHNIQUE_FACTION_ID_AMBIGUOUS' : 'FACTION_TECHNIQUE_FACTION_NOT_FOUND');
  return matches[0].faction;
}

function replaceFaction(countries: readonly Country[], factionId: string, replacement: Faction): Country[] {
  const matches = listFactionLocations(countries).filter(row => row.faction.id === factionId);
  if (matches.length !== 1) throw new Error(matches.length ? 'FACTION_TECHNIQUE_FACTION_ID_AMBIGUOUS' : 'FACTION_TECHNIQUE_FACTION_NOT_FOUND');
  return countries.map(country => ({
    ...country,
    factions: (country.factions || []).map(faction => faction.id === factionId ? replacement : faction),
    cities: (country.cities || []).map(city => ({
      ...city,
      factions: (city.factions || []).map(faction => faction.id === factionId ? replacement : faction),
    })),
  }));
}

function assertPlayerActor(actorCharacterId: string): void {
  const protagonist = useCharacterStore.getState().getProtagonist();
  if (!actorCharacterId || !protagonist?.characterId || protagonist.characterId !== actorCharacterId) {
    throw new Error('FACTION_TECHNIQUE_CATALOG_PLAYER_ONLY');
  }
}

function assertCanonicalReadback(): void {
  const state = useWorldStore.getState();
  const verification = canonicalizeFactionTechniqueCatalogs(
    state.countries || [], state.techniqueLibrary || [], useGameStore.getState().gameTimeInHours || 0,
  );
  if (verification.changed || verification.definitionsToCreate.length) {
    throw new Error('FACTION_TECHNIQUE_CATALOG_READBACK_NOT_CANONICAL');
  }
}

let canonicalizationInFlight: Promise<{ changed: boolean; createdDefinitionCount: number }> | null = null;

export async function ensureFactionTechniqueCatalogsCanonical(): Promise<{ changed: boolean; createdDefinitionCount: number }> {
  if (canonicalizationInFlight) return canonicalizationInFlight;
  const task = (async () => {
    const initial = useWorldStore.getState();
    const countries = initial.countries || [];
    if (!countries.length) return { changed: false, createdDefinitionCount: 0 };
    const now = useGameStore.getState().gameTimeInHours || 0;
    const initialCountriesSnapshot = JSON.stringify(countries);
    const plan = canonicalizeFactionTechniqueCatalogs(countries, initial.techniqueLibrary || [], now);
    if (!plan.changed && plan.definitionsToCreate.length === 0) return { changed: false, createdDefinitionCount: 0 };
    let createdDefinitionCount = 0;
    await executeAuthoritativeMutation({
      mode: 'story',
      commandType: 'world.countries.set',
      actorId: 'system',
      origin: 'faction-technique-catalog:canonicalize',
      parameters: {
        factionCount: listFactionLocations(countries).length,
        createdDefinitionCount: plan.definitionsToCreate.length,
        createdDefinitionIds: plan.definitionsToCreate.slice(0, 20).map(row => row.definitionId),
      },
      beforeExecute: async () => {
        const currentRows = useWorldStore.getState().techniqueLibrary || [];
        const missing = plan.definitionsToCreate.filter(definition =>
          !currentRows.some(row => row.definitionId === definition.definitionId && row.definitionVersion === definition.definitionVersion));
        for (let offset = 0; offset < missing.length; offset += 100) {
          const batch = missing.slice(offset, offset + 100);
          await useWorldStore.getState().createTechniqueDefinitionsBulk(batch);
          createdDefinitionCount += batch.length;
        }
      },
      mutate: async () => {
        const currentCountries = useWorldStore.getState().countries || [];
        if (JSON.stringify(currentCountries) !== initialCountriesSnapshot) throw new Error('FACTION_TECHNIQUE_CATALOG_STALE_COUNTRY_SNAPSHOT');
        await useWorldStore.getState()._internal_setCountries(plan.countries);
        assertCanonicalReadback();
        return { changed: true, createdDefinitionCount };
      },
    });
    return { changed: true, createdDefinitionCount };
  })();
  canonicalizationInFlight = task;
  try {
    return await task;
  } finally {
    if (canonicalizationInFlight === task) canonicalizationInFlight = null;
  }
}

export async function addFactionTechniqueDefinitionToCatalog(input: {
  actorCharacterId: string;
  factionId: string;
  definitionId: string;
  definitionVersion: number;
}): Promise<{ added: boolean; offerId: string }> {
  assertPlayerActor(input.actorCharacterId);
  await ensureFactionTechniqueCatalogsCanonical();
  const state = useWorldStore.getState();
  const definition = resolveCurrentTechniqueDefinition(state.techniqueLibrary || [], input.definitionId);
  if (!definition || definition.definitionVersion !== input.definitionVersion) {
    throw new Error('FACTION_TECHNIQUE_DEFINITION_VERSION_STALE');
  }
  const faction = findFaction(state.countries || [], input.factionId);
  const existing = (faction.techniqueOffers || []).find(row => row.definitionId === definition.definitionId);
  if (existing) return { added: false, offerId: existing.id };
  const offer = buildFactionTechniqueOfferFromDefinition(input.factionId, definition);
  if ([...(faction.learningOffers || []), ...(faction.techniqueOffers || [])].some(row => row.id === offer.id)) {
    throw new Error('FACTION_TECHNIQUE_OFFER_ID_CONFLICT');
  }
  const book = buildFactionTechniqueLibrarySnapshot(input.factionId, offer);
  if ((faction.libraryOffers || []).some(row => row.sourceOfferId === offer.id)) {
    throw new Error('FACTION_TECHNIQUE_LIBRARY_OFFER_ID_CONFLICT');
  }
  const nextFaction: Faction = {
    ...faction,
    techniqueOffers: [...(faction.techniqueOffers || []), offer],
    libraryOffers: [...(faction.libraryOffers || []), book],
  };
  const nextCountries = replaceFaction(state.countries || [], input.factionId, nextFaction);
  const expectedWorldVersion = useGameStore.getState().worldVersion;
  return executeAuthoritativeMutation({
    mode: 'story',
    commandType: 'world.countries.set',
    actorId: input.actorCharacterId,
    expectedWorldVersion,
    origin: 'faction-technique-catalog:add',
    parameters: { factionId: input.factionId, definitionId: input.definitionId, definitionVersion: input.definitionVersion },
    mutate: async () => {
      if (JSON.stringify(useWorldStore.getState().countries || []) !== JSON.stringify(state.countries || [])) throw new Error('FACTION_TECHNIQUE_ADD_STALE_COUNTRY_SNAPSHOT');
      await useWorldStore.getState()._internal_setCountries(nextCountries);
      const after = useWorldStore.getState();
      const updatedFaction = findFaction(after.countries || [], input.factionId);
      const linkedOffers = (updatedFaction.techniqueOffers || []).filter(row =>
        row.definitionId === definition.definitionId && row.definitionVersion === definition.definitionVersion);
      if (linkedOffers.length !== 1) throw new Error('FACTION_TECHNIQUE_ADD_POST_COMMAND_READBACK_MISMATCH');
      const linkedBooks = (updatedFaction.libraryOffers || []).filter(row => row.sourceOfferId === linkedOffers[0].id);
      if (linkedBooks.length !== 1) throw new Error('FACTION_TECHNIQUE_BOOK_LINK_POST_COMMAND_READBACK_MISMATCH');
      resolveAndValidateTechniqueDefinitionReference(after.techniqueLibrary || [], linkedOffers[0]);
      resolveAndValidateTechniqueDefinitionReference(after.techniqueLibrary || [], linkedBooks[0]);
      assertCanonicalReadback();
      return { added: true, offerId: linkedOffers[0].id };
    },
  });
}

function factionReferencesDefinition(faction: Faction, definitionId: string): boolean {
  return [
    ...(faction.learningOffers || []),
    ...(faction.techniqueOffers || []),
    ...(faction.libraryOffers || []),
  ].some(row => row.definitionId === definitionId);
}

export async function removeFactionTechniqueFromCatalog(input: {
  actorCharacterId: string;
  factionId: string;
  offerId: string;
}): Promise<{ removed: boolean; definitionLifecycle: 'shared' | 'retired' | 'deleted' | 'none' }> {
  assertPlayerActor(input.actorCharacterId);
  await ensureFactionTechniqueCatalogsCanonical();
  const state = useWorldStore.getState();
  const faction = findFaction(state.countries || [], input.factionId);
  const offer = (faction.techniqueOffers || []).find(row => row.id === input.offerId);
  if (!offer) throw new Error('FACTION_TECHNIQUE_OFFER_NOT_FOUND');
  if (!offer.definitionId || !Number.isSafeInteger(offer.definitionVersion)) {
    throw new Error('FACTION_TECHNIQUE_REFERENCE_INVALID');
  }
  const matchingBooks = (faction.libraryOffers || []).filter(book => book.sourceOfferId === offer.id);
  if (matchingBooks.length !== 1) throw new Error('FACTION_TECHNIQUE_LIBRARY_LINK_MISSING_OR_AMBIGUOUS');
  const nextFaction: Faction = {
    ...faction,
    techniqueOffers: (faction.techniqueOffers || []).filter(row => row.id !== offer.id),
    libraryOffers: (faction.libraryOffers || []).filter(book => book.sourceOfferId !== offer.id),
  };
  const nextCountries = replaceFaction(state.countries || [], input.factionId, nextFaction);
  const now = useGameStore.getState().gameTimeInHours || 0;
  const expectedWorldVersion = useGameStore.getState().worldVersion;
  return executeAuthoritativeMutation({
    mode: 'story',
    commandType: 'world.countries.set',
    actorId: input.actorCharacterId,
    expectedWorldVersion,
    origin: 'faction-technique-catalog:remove',
    parameters: { factionId: input.factionId, offerId: input.offerId, definitionId: offer.definitionId },
    mutate: async () => {
      if (JSON.stringify(useWorldStore.getState().countries || []) !== JSON.stringify(state.countries || [])) throw new Error('FACTION_TECHNIQUE_REMOVE_STALE_COUNTRY_SNAPSHOT');
      await useWorldStore.getState()._internal_setCountries(nextCountries);
      const afterCountries = useWorldStore.getState().countries || [];
      const stillInFactionCatalog = listFactionLocations(afterCountries).some(row =>
        factionReferencesDefinition(row.faction, offer.definitionId!));
      let definitionLifecycle: 'shared' | 'retired' | 'deleted' | 'none' = 'none';
      if (stillInFactionCatalog) {
        definitionLifecycle = 'shared';
      } else {
        const references = await useWorldStore.getState().getTechniqueDefinitionReferences(offer.definitionId!);
        const active = resolveCurrentTechniqueDefinition(useWorldStore.getState().techniqueLibrary || [], offer.definitionId!);
        if (references.length === 0) {
          await useWorldStore.getState().deleteTechniqueDefinition(offer.definitionId!);
          definitionLifecycle = 'deleted';
        } else if (active) {
          await useWorldStore.getState().retireTechniqueDefinition(offer.definitionId!, active.definitionVersion, now);
          definitionLifecycle = 'retired';
        } else {
          definitionLifecycle = 'retired';
        }
      }
      const readbackFaction = findFaction(useWorldStore.getState().countries || [], input.factionId);
      if ((readbackFaction.techniqueOffers || []).some(row => row.id === offer.id)
        || (readbackFaction.libraryOffers || []).some(row => row.sourceOfferId === offer.id)) {
        throw new Error('FACTION_TECHNIQUE_REMOVE_POST_COMMAND_READBACK_MISMATCH');
      }
      return { removed: true, definitionLifecycle };
    },
  });
}

export const syncFactionTechniqueCatalogsFromLibrary = ensureFactionTechniqueCatalogsCanonical;
