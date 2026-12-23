import { useGameStore } from '../stores/useGameStore';
import { clearFailedSpeechGenerations, isSpeechConfigurationErrorMessage } from './speechGenerationStatus';

/**
 * Clears speech-only UI feedback. This is presentation cleanup only; the Fish
 * Audio proxy transport is kept healthy by the Vite server's non-reuse agent.
 */
export function resetSpeechConfigurationFeedback(): number {
    const clearedFailures = clearFailedSpeechGenerations();
    const gameState = useGameStore.getState();
    if (isSpeechConfigurationErrorMessage(gameState.error || '')) gameState.clearError();
    return clearedFailures;
}
