import React from 'react';

interface LoadingIndicatorProps {
    message: string;
    /** soft：半透明且不挡视频（情爱交互生成文本时） */
    soft?: boolean;
}

const LoadingIndicator: React.FC<LoadingIndicatorProps> = ({ message, soft = false }) => {
    if (soft) {
        return (
            <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[45] pointer-events-none">
                <div className="flex items-center gap-3 px-4 py-2 rounded-full bg-black/50 border border-pink-500/40 text-pink-100 shadow-lg">
                    <svg className="animate-spin h-5 w-5 text-pink-300" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span className="text-sm">{message}</span>
                </div>
            </div>
        );
    }

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-sm">
            <div className="flex flex-col items-center justify-center p-8 text-center text-gray-200">
                <svg className="animate-spin h-10 w-10 text-indigo-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                <p className="mt-4 text-lg">{message}</p>
            </div>
        </div>
    );
};

export default LoadingIndicator;
