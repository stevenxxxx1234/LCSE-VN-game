import { create } from 'zustand';
import type { VideoFile } from '../types';
import { selectVideoForSceneAttempt } from '../domain/sceneVideoMatcher';

/**
 * Isolated local-media playback state machine.
 *
 * This store deliberately has no imports from game, interaction, AI, TTS,
 * world-time, character, or status-card modules. It only accepts an explicit
 * confirmed UI instruction, selected target labels, and the uploaded media list.
 * AI dispatches and game transactions cannot start, stop, or replay a video.
 */
interface EroticVideoPlaybackState {
    isVideoPlayerVisible: boolean;
    currentVideoUrl: string | null;
    isVisionSyncEnabled: boolean;
    isContinuousPlayEnabled: boolean;
    uploadedVideos: VideoFile[];
    lastUiInstruction: string;
    playbackContext: string;
    playCount: number;
    playedVideoIds: number[];

    triggerEroticVideoFromUi: (instruction: string, selectedTargets: string[], videos: VideoFile[]) => void;
    playNextVideo: () => boolean;
    closeVideoPlayer: () => void;
    handleVideoEnded: () => void;
    toggleVisionSync: () => void;
    toggleContinuousPlay: () => void;
    resetPlayback: () => void;
}

function revokeCurrentUrl(url: string | null): void {
    if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
}

export const useEroticVideoPlaybackStore = create<EroticVideoPlaybackState>((set, get) => ({
    isVideoPlayerVisible: false,
    currentVideoUrl: null,
    isVisionSyncEnabled: true,
    isContinuousPlayEnabled: false,
    uploadedVideos: [],
    lastUiInstruction: '',
    playbackContext: '',
    playCount: 0,
    playedVideoIds: [],

    triggerEroticVideoFromUi: (instruction, selectedTargets, videos) => {
        const current = get();
        const confirmedInstruction = String(instruction || '').trim();
        const safeTargets = (selectedTargets || []).map(name => String(name || '').trim()).filter(Boolean);
        if (!current.isVisionSyncEnabled || !confirmedInstruction || safeTargets.length === 0) return;

        // Media selection is based exclusively on the confirmed UI instruction
        // and the UI's selected target labels. No generated story/world context.
        const context = [...safeTargets, confirmedInstruction].join('\n');
        const library = Array.isArray(videos) ? videos : [];
        // Every explicit confirmed UI instruction opens a fresh local-media
        // session. Do not inherit the previous round's attempt counter/history:
        // the matcher only filename-matches on attempts 0 and 1. The current
        // session remains intact after End/natural completion for Switch.
        const selected = selectVideoForSceneAttempt(library, context, '', 0, []);
        if (!selected) {
            revokeCurrentUrl(current.currentVideoUrl);
            set({
                uploadedVideos: library,
                currentVideoUrl: null,
                isVideoPlayerVisible: false,
                lastUiInstruction: confirmedInstruction,
                playbackContext: context,
                playCount: 0,
                playedVideoIds: [],
            });
            return;
        }
        const nextUrl = URL.createObjectURL(selected.file);
        revokeCurrentUrl(current.currentVideoUrl);
        set({
            uploadedVideos: library,
            currentVideoUrl: nextUrl,
            isVideoPlayerVisible: true,
            lastUiInstruction: confirmedInstruction,
            playbackContext: context,
            playCount: 1,
            playedVideoIds: [selected.id],
        });
    },

    playNextVideo: () => {
        const current = get();
        if (!current.playbackContext || !current.uploadedVideos.length || !current.isVisionSyncEnabled) return false;
        const selected = selectVideoForSceneAttempt(
            current.uploadedVideos,
            current.playbackContext,
            '',
            current.playCount,
            current.playedVideoIds,
        );
        if (!selected) return false;
        const nextUrl = URL.createObjectURL(selected.file);
        revokeCurrentUrl(current.currentVideoUrl);
        set({
            currentVideoUrl: nextUrl,
            isVideoPlayerVisible: true,
            playCount: current.playCount + 1,
            playedVideoIds: [...current.playedVideoIds, selected.id],
        });
        return true;
    },

    // Closing is presentation-only: retain the local selection session so that
    // unrelated AI/game updates can never reopen or reselect a clip.
    closeVideoPlayer: () => {
        revokeCurrentUrl(get().currentVideoUrl);
        set({ isVideoPlayerVisible: false, currentVideoUrl: null });
    },

    handleVideoEnded: () => {
        // Natural completion closes only the current presentation. The local
        // library, matching context and rotation history remain available to Switch.
        if (get().isContinuousPlayEnabled && get().playNextVideo()) return;
        get().closeVideoPlayer();
    },

    toggleVisionSync: () => {
        const current = get();
        if (current.isVisionSyncEnabled) {
            revokeCurrentUrl(current.currentVideoUrl);
            set({
                isVisionSyncEnabled: false,
                currentVideoUrl: null,
                isVideoPlayerVisible: false,
                isContinuousPlayEnabled: false,
                uploadedVideos: [],
                lastUiInstruction: '',
                playbackContext: '',
                playCount: 0,
                playedVideoIds: [],
            });
        } else {
            set({ isVisionSyncEnabled: true });
        }
    },

    toggleContinuousPlay: () => {
        const current = get();
        const enabled = !current.isContinuousPlayEnabled;
        set({ isContinuousPlayEnabled: enabled });
        if (enabled && !current.isVideoPlayerVisible) get().playNextVideo();
        // “结束” stops the player/automatic continuation, not the local media
        // session. A separate explicit reset still clears all session state.
        if (!enabled) get().closeVideoPlayer();
    },

    resetPlayback: () => {
        revokeCurrentUrl(get().currentVideoUrl);
        set({
            isVideoPlayerVisible: false,
            currentVideoUrl: null,
            isContinuousPlayEnabled: false,
            uploadedVideos: [],
            lastUiInstruction: '',
            playbackContext: '',
            playCount: 0,
            playedVideoIds: [],
        });
    },
}));
