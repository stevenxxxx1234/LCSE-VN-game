import { Character, AIConfig, Goal, WorldEvent, Country, StorySegment } from '../types';
import type { TechniqueDefinitionSuggestionSeed } from '../domain/techniqueLibraryImportRules';
import type { TechniqueDefinitionRecord } from '../domain/techniqueLibraryRules';
import type { ProfessionDefinitionSuggestionSeedV1 } from '../domain/professionDefinitionAiProposalRules';
import type { PlayerJobInterviewGenerationContextV1 } from '../domain/playerJobInterviewRules';
import { CharacterSpark, WorldContext } from './blueprints';

/**
 * Defines the contract that all AI service providers must adhere to.
 * This interface ensures that the application can interact with any AI
 * platform in a consistent way, abstracting away the platform-specific
 * implementation details. This is the core of the Strategy Pattern.
 */
export interface IAIProvider {
    /**
     * Generates the initial story segment and protagonist character data.
     */
    generateInitialGameData(
        characterDesc: string,
        worldDesc: string,
        storyDirectives: string,
        isNsfw: boolean,
        webSearchEnabled: boolean
    ): Promise<{ storySegment: Omit<import("../types").StorySegment, "id">; protagonist: Character; }>;

    /**
     * Generates the next story segment and updates protagonist data based on player choice.
     */
    generateNextGameData(
        storyHistory: string,
        playerChoice: string,
        protagonist: Character,
        followedNPCs: Character[],
        storyDirectives: string,
        isNsfw: boolean,
        webSearchEnabled: boolean,
        interactionTargets: Character[],
        isInteraction: boolean,
        trackedGoal: Goal | null,
        hoursToAdvance: number,
        storyInteractionTargets: Character[], // 法则归正: 新增剧情互动目标
        protocolPrefix?: string
    ): Promise<{ storySegment: Omit<import("../types").StorySegment, "id">; protagonist: Character; }>;
    
    /**
     * Generates a sequence of story segments for the "Story Cruise" mode.
     */
    generateStoryCruiseGameData(
        storyHistory: string,
        playerChoice: string,
        protagonist: Character,
        followedNPCs: Character[],
        storyDirectives: string,
        isNsfw: boolean,
        webSearchEnabled: boolean,
        trackedGoal: Goal | null,
        hoursToAdvance: number,
        storyInteractionTargets: Character[],
        protocolPrefix?: string
    ): Promise<{ storySegments: Omit<StorySegment, "id">[]; protagonist: Character; }>;

    /**
     * "Silent Mode" for world-level actions. Simulates the outcome without generating narrative text.
     * Used for actions like travel, building, etc.
     */
    simulateWorldAction(
        prompt: string,
        daysToAdvance: number,
        protagonist: Character,
        worldState: { countries: Country[]; techniqueLibrary: TechniqueDefinitionRecord[] }
    ): Promise<{ protagonistUpdate: Partial<Character>, worldUpdate: any, newNpcs: Character[], message: string }>;

    /**
     * "Silent Mode" for direct character interactions. Adjudicates the outcome as pure data changes.
     * Used for actions like gifting, quick interactions, etc.
     */
    adjudicateInteractionAction(
        prompt: string,
        protagonist: Character,
        targets: Character[]
    ): Promise<{ protagonistUpdate: Partial<Character>, targetsUpdate: Partial<Character>[], message: string }>;


    /**
     * Fetches updated CREATIVE TEXT fields for a character based on the story.
     * This method is intentionally limited to prevent AI from altering core character structure.
     */
    fetchUpdatedCharacterInfo(
        character: Character,
        fullStory: string
    ): Promise<{ description: string; personalityTraitsText: string; preferencesText: string; }>;
    
    /**
     * Generates the initial descriptive "spark" for a newly encountered character.
     * The AI's role is to provide the creative text, not the full data structure.
     */
    generateCharacterSpark(
        name: string,
        gender: string,
        context: WorldContext
    ): Promise<Omit<CharacterSpark, 'name' | 'gender'>>;

    /**
     * Generates a series of world events that happen "off-screen" between player turns.
     */
    generateWorldEvents(
        fullStory: string,
        protagonist: Character,
        followedNPCs: Character[]
    ): Promise<string[]>;

    /**
     * Generates potential goals and rumors for the player based on the current game state.
     */
    generateGoalsAndRumors(
        fullStory: string,
        protagonist: Character,
        worldEvents: WorldEvent[]
    ): Promise<{ goals: string[]; rumors: string[]; }>;

    /**
     * Analyzes the world description to create a mapping of custom cultivation rank names to game tiers.
     */
    generateCultivationSystemMap(worldDesc: string): Promise<Record<string, number>>;

    /** Candidate drafts only; authoritative Character creation is a separate command. */
    generatePlayerJobInterviewCandidates(context: PlayerJobInterviewGenerationContextV1): Promise<unknown>;

    /** AI may propose only profession title/description text; all career, numeric, eligibility and contract fields stay template-bound. */
    generateProfessionDefinitionSuggestionsV1(seeds: ProfessionDefinitionSuggestionSeedV1[]): Promise<unknown>;

    /** AI may propose only text fields; deterministic domain rules own numeric effects and eligibility. */
    generateTechniqueDefinitionSuggestions(seeds: TechniqueDefinitionSuggestionSeed[]): Promise<unknown>;
}