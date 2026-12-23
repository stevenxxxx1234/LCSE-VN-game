import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

interface VideoPlayerProps {
    url: string | null;
    isVisible: boolean;
    onEnded: () => void;
    onClose: () => void;
}

const VideoPlayer: React.FC<VideoPlayerProps> = ({ url, isVisible, onEnded, onClose }) => {
    const videoRef = useRef<HTMLVideoElement>(null);

    useEffect(() => {
        const videoElement = videoRef.current;
        if (videoElement) {
            if (isVisible && url) {
                videoElement.play().catch(error => {
                    console.error("Video autoplay was prevented:", error);
                    // Handle autoplay prevention if necessary, e.g., show a play button.
                });
            } else {
                videoElement.pause();
            }
        }
    }, [isVisible, url]);

    if (!isVisible || !url) {
        return null;
    }

    return createPortal(
        <div
            className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-transparent"
            style={{ pointerEvents: 'none' }}
        >
            <div
                className="relative bg-black shadow-2xl rounded-lg overflow-hidden w-full max-w-5xl"
                style={{
                    pointerEvents: 'auto',
                    aspectRatio: '16 / 9',
                    maxHeight: 'calc(100vh - 200px)',
                    marginTop: '-100px',
                }}
            >
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="关闭视频"
                    title="关闭视频"
                    className="absolute top-2 right-2 z-10 h-9 w-9 rounded-full bg-black/75 text-white text-2xl leading-none hover:bg-black/95"
                >×</button>
                <video
                    ref={videoRef}
                    key={url}
                    src={url}
                    onEnded={onEnded}
                    controls
                    className="w-full h-full"
                />
            </div>
        </div>,
        document.body,
    );
};

export default VideoPlayer;