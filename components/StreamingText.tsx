
import React, { useState, useEffect, useCallback } from 'react';

interface StreamingTextProps {
    text: string;
    isStreaming: boolean;
    speed?: number;
    className?: string;
}

const StreamingText: React.FC<StreamingTextProps> = ({ text, isStreaming, speed = 30, className }) => {
    const [displayedText, setDisplayedText] = useState('');
    const [isComplete, setIsComplete] = useState(false);

    useEffect(() => {
        // Only start streaming if the component is told to and it hasn't completed for the current text
        if (isStreaming && !isComplete) {
            setDisplayedText(''); // Reset on new streaming text
            let i = 0;
            const intervalId = setInterval(() => {
                if (i < text.length) {
                    setDisplayedText(prev => prev + text.charAt(i));
                    i++;
                } else {
                    clearInterval(intervalId);
                    setIsComplete(true);
                }
            }, speed);

            return () => clearInterval(intervalId);
        } else {
            // If not streaming, or already complete, show the full text immediately.
            setDisplayedText(text);
            setIsComplete(true);
        }
    }, [text, isStreaming, speed, isComplete]);
    
    // When the `text` prop itself changes (e.g., navigating back in history), 
    // we must reset the completion flag to allow a potential new stream animation.
    useEffect(() => {
        setIsComplete(false);
    }, [text]);


    const skipStreaming = useCallback(() => {
        if (isStreaming && !isComplete) {
            setIsComplete(true); // This will stop the useEffect interval via its dependency array
            setDisplayedText(text);
        }
    }, [isStreaming, isComplete, text]);
    
    const baseClassName = "text-gray-300 leading-relaxed whitespace-pre-wrap flex-grow";
    const finalClassName = className ? `${baseClassName} ${className}` : baseClassName;

    return (
        <p className={finalClassName} onClick={skipStreaming} style={{ cursor: isStreaming && !isComplete ? 'pointer' : 'default' }}>
            {displayedText}
            {isStreaming && !isComplete && <span className="inline-block w-2 h-5 bg-indigo-300 animate-pulse ml-1 align-bottom" />}
        </p>
    );
};

export default StreamingText;
