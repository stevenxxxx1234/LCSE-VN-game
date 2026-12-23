import React, { useState } from 'react';

interface QuickInteractPanelProps {
    buttons: { text: string }[];
    onUpdate: (buttons: { text: string }[]) => void;
    onInteract: (prompt: string) => void;
    isInteracting: boolean;
}

const QuickInteractPanel: React.FC<QuickInteractPanelProps> = ({ buttons, onUpdate, onInteract, isInteracting }) => {
    const [editIndex, setEditIndex] = useState<number | null>(null);
    const [editText, setEditText] = useState('');

    const handleEdit = (index: number) => {
        setEditIndex(index);
        setEditText(buttons[index].text);
    };

    const handleSave = (index: number) => {
        const newButtons = [...buttons];
        const maxLength = index < 4 ? 5 : 10;
        newButtons[index] = { text: editText.slice(0, maxLength) };
        onUpdate(newButtons);
        setEditIndex(null);
        setEditText('');
    };

    const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
        if (e.key === 'Enter') {
            handleSave(index);
        } else if (e.key === 'Escape') {
            setEditIndex(null);
            setEditText('');
        }
    };

    return (
        <div className="flex flex-col gap-2 w-40 flex-shrink-0">
            <div className="grid grid-cols-2 gap-2">
                {buttons.slice(0, 4).map((button, index) => (
                    <div key={index}>
                        {editIndex === index ? (
                            <input
                                type="text"
                                value={editText}
                                onChange={(e) => setEditText(e.target.value)}
                                onBlur={() => handleSave(index)}
                                onKeyDown={(e) => handleKeyDown(e, index)}
                                maxLength={5}
                                className="w-full h-10 bg-white text-black text-center text-sm rounded-md border-2 border-purple-500 outline-none"
                                autoFocus
                            />
                        ) : (
                            <button
                                onClick={() => {
                                    if (button.text && isInteracting) {
                                        onInteract(button.text);
                                    }
                                }}
                                onDoubleClick={() => handleEdit(index)}
                                title="双击编辑"
                                className={`w-full h-10 text-sm rounded-md transition-colors whitespace-nowrap overflow-hidden text-ellipsis px-1 ${
                                    button.text && isInteracting
                                        ? 'bg-pink-300 text-white hover:bg-pink-400'
                                        : 'bg-gray-600 text-white cursor-pointer'
                                }`}
                                disabled={!isInteracting}
                            >
                                {button.text || '+'}
                            </button>
                        )}
                    </div>
                ))}
            </div>
            <div>
                {editIndex === 4 ? (
                     <input
                        type="text"
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        onBlur={() => handleSave(4)}
                        onKeyDown={(e) => handleKeyDown(e, 4)}
                        maxLength={10}
                        className="w-full h-10 bg-white text-black text-center text-sm rounded-md border-2 border-purple-500 outline-none"
                        autoFocus
                    />
                ) : (
                    <button
                        onClick={() => {
                            if (buttons[4].text && isInteracting) {
                                onInteract(buttons[4].text);
                            }
                        }}
                        onDoubleClick={() => handleEdit(4)}
                        title="双击编辑"
                        className={`w-full h-10 text-sm rounded-md transition-colors whitespace-nowrap overflow-hidden text-ellipsis px-1 ${
                            buttons[4].text && isInteracting
                                ? 'bg-pink-300 text-white hover:bg-pink-400'
                                : 'bg-gray-600 text-white cursor-pointer'
                        }`}
                        disabled={!isInteracting}
                    >
                        {buttons[4].text || '+'}
                    </button>
                )}
            </div>
        </div>
    );
};

export default QuickInteractPanel;
