/**
 * Normalize a newly generated opening payload. Unlike continuation requests,
 * initial generation has no pre-existing protagonist object to inherit policy
 * flags from; the returned protagonist must come exclusively from gameData.
 */
export function createInitialGamePayload<
    TStory extends object,
    TCharacter extends { isFollowed?: unknown },
>(
    gameData: { storySegment?: TStory | null; protagonist?: TCharacter | null },
    groundingChunks?: unknown,
): { storySegment: TStory; protagonist: Omit<TCharacter, 'isFollowed'> & { isFollowed: false } } {
    if (!gameData || !gameData.storySegment || !gameData.protagonist) {
        throw new Error('初始游戏响应缺少 storySegment 或 protagonist。');
    }
    const { isFollowed: _untrustedIsFollowed, ...untrustedProtagonist } = gameData.protagonist;
    const storySegment = groundingChunks === undefined
        ? gameData.storySegment
        : { ...gameData.storySegment, groundingChunks } as TStory;
    // This policy field is controlled by the game, never by provider output.
    return { storySegment, protagonist: { ...untrustedProtagonist, isFollowed: false } };
}
