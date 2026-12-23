/** Additive media-model fields. Keep the shared core types.ts untouched. */
import '../types';

declare module '../types' {
    interface Character {
        /** Stable reference into the independent portrait_assets media library. */
        portraitAssetId?: number;
    }

    interface StorySegment {
        /** Stable, human-readable scene name used only for scene-locked video selection. */
        sceneLocation?: string;
    }
}

export {};
