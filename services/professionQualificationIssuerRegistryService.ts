import type { Country } from '../types';
import { isValidCharacterId } from '../domain/characterIdentity';
import { assertWorldTextAllowed } from '../domain/worldContentPolicy';
import {
  appendProfessionQualificationIssuerRegistryEventV1,
  createEmptyProfessionQualificationIssuerRegistryStateV1,
  validateProfessionQualificationIssuerRegistryStateV1,
  type ProfessionQualificationIssuerRegistryMutationV1,
  type ProfessionQualificationIssuerRegistryStateV1,
} from '../domain/professionQualificationIssuerRegistry';
import type { GameCommandType } from '../domain/gameCommand';

interface IssuerRegistryWorldState {
  countries: Country[];
  professionQualificationIssuerRegistry?: ProfessionQualificationIssuerRegistryStateV1;
}

interface IssuerRegistryActorState {
  protagonistId: string | null;
  getAllCharacters: () => Array<{ characterId?: string; lifeStatus?: string }>;
}

interface ProfessionQualificationIssuerRegistryMutationDependencies {
  getWorldState: () => IssuerRegistryWorldState;
  setWorldState: (patch: Partial<IssuerRegistryWorldState>) => void;
  getCharacterState: () => IssuerRegistryActorState;
  commitWorldCommand: (
    commandType: GameCommandType,
    origin: string,
    parameters: Record<string, unknown>,
    mutation: () => unknown,
  ) => Promise<unknown>;
}

export async function mutateProfessionQualificationIssuerRegistryV1(
  input: ProfessionQualificationIssuerRegistryMutationV1,
  dependencies: ProfessionQualificationIssuerRegistryMutationDependencies,
): Promise<ProfessionQualificationIssuerRegistryStateV1> {
  const assertAdministrator = () => {
    const characters = dependencies.getCharacterState();
    if (!isValidCharacterId(input.actorCharacterId) || characters.protagonistId !== input.actorCharacterId) {
      throw new Error('PROFESSION_QUALIFICATION_ISSUER_ADMIN_NOT_PROTAGONIST');
    }
    const actor = characters.getAllCharacters().find(row => row.characterId === input.actorCharacterId);
    if (!actor || actor.lifeStatus !== 'alive') throw new Error('PROFESSION_QUALIFICATION_ISSUER_ADMIN_NOT_ALIVE');
  };
  assertAdministrator();
  const initialWorld = dependencies.getWorldState();
  const current = initialWorld.professionQualificationIssuerRegistry === undefined
    ? createEmptyProfessionQualificationIssuerRegistryStateV1() : initialWorld.professionQualificationIssuerRegistry;
  const normalizedReason = assertWorldTextAllowed(input.reason, '职业资格签发机构管理原因');
  const mutation = { ...input, reason: normalizedReason } as ProfessionQualificationIssuerRegistryMutationV1;
  const preview = appendProfessionQualificationIssuerRegistryEventV1(current, mutation, initialWorld.countries);
  const parameters: Record<string, unknown> = {
    action: input.action,
    issuerId: input.issuerId,
    ...(input.action === 'register' ? { issuerKind: input.issuerKind } : {}),
    expectedRegistryRevision: input.expectedRegistryRevision,
    ...(input.action === 'register' ? {} : { expectedIssuerVersion: input.expectedIssuerVersion }),
    actorCharacterId: input.actorCharacterId,
    atWorldHours: input.atWorldHours,
    reason: normalizedReason,
    requestId: input.requestId,
    nextRevision: preview.revision,
  };
  await dependencies.commitWorldCommand(
    'world.profession-qualification-issuer-registry.mutate',
    'world-store:profession-qualification-issuer-registry',
    parameters,
    () => {
      assertAdministrator();
      const latestWorld = dependencies.getWorldState();
      const latest = latestWorld.professionQualificationIssuerRegistry === undefined
        ? createEmptyProfessionQualificationIssuerRegistryStateV1() : latestWorld.professionQualificationIssuerRegistry;
      if (latest.revision !== current.revision) {
        throw new Error('PROFESSION_QUALIFICATION_ISSUER_REGISTRY_REVISION_CONFLICT');
      }
      const next = appendProfessionQualificationIssuerRegistryEventV1(
        latest, mutation, latestWorld.countries,
      );
      dependencies.setWorldState({ professionQualificationIssuerRegistry: next });
      return next;
    },
  );
  const savedWorld = dependencies.getWorldState();
  const saved = savedWorld.professionQualificationIssuerRegistry === undefined
    ? createEmptyProfessionQualificationIssuerRegistryStateV1() : savedWorld.professionQualificationIssuerRegistry;
  const errors = validateProfessionQualificationIssuerRegistryStateV1(saved, savedWorld.countries);
  if (errors.length || saved.revision !== preview.revision || JSON.stringify(saved) !== JSON.stringify(preview)) {
    throw new Error('PROFESSION_QUALIFICATION_ISSUER_REGISTRY_READBACK_MISMATCH:' + errors.join('|'));
  }
  return structuredClone(saved);
}
