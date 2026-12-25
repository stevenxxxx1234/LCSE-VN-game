import type { Character } from '../types';
import {
  validatePlayerJobInterviewGenerationContextV1,
  validatePlayerJobInterviewerCandidateSeedsV1,
  type PlayerJobInterviewGenerationContextV1,
  type PlayerJobInterviewerCandidateSeedV1,
} from '../domain/playerJobInterviewRules';
import { normalizeCharacterDisplayName, assertUniqueCharacterDisplayName } from '../domain/characterIdentityRules';
import { assertGeneratedWorldPayload, assertFemaleDescriptionPayload } from '../domain/worldContentPolicy';
import * as genesisEngine from './genesisEngine';