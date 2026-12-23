
import React, { useState, useEffect, useRef } from 'react';

interface EditableNameButtonProps {
    initialName: string;
    // FIX: Update onSave to accept a Promise, allowing async validation/saving.
    onSave: (newName: string) => boolean | Promise<boolean>; // Returns true on success, false on failure
    gender?: string;
}

const EditableNameButton: React.FC<EditableNameButtonProps> = ({ initialName, onSave, gender }) => {
    const [isEditing, setIsEditing] = useState(false);
    const [name, setName] = useState(initialName);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        setName(initialName);
    }, [initialName]);

    useEffect(() => {
        if (isEditing) {
            inputRef.current?.focus();
            inputRef.current?.select();
        }
    }, [isEditing]);

    // FIX: Make handleSave async to await the result of the onSave function.
    const handleSave = async () => {
        const trimmedName = name.trim();
        if (!trimmedName) {
             setName(initialName);
             setIsEditing(false);
             return;
        }
        
        if (trimmedName === initialName) {
            setIsEditing(false);
            return;
        }

        const success = await onSave(trimmedName);
        if (success) {
            setIsEditing(false);
        } else {
            // Parent component will show an error message. The input remains open and focused.
            inputRef.current?.focus();
            inputRef.current?.select();
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
            handleSave();
        } else if (e.key === 'Escape') {
            setName(initialName);
            setIsEditing(false);
        }
    };
    
    const getGenderStyles = () => {
        if (typeof gender !== 'string' || !gender.trim()) {
            // Default style for items or characters without a specified gender
            return 'bg-white text-black hover:bg-gray-200';
        }
    
        const lowerCaseGender = gender.trim().toLowerCase();
    
        if (lowerCaseGender.includes('女') || lowerCaseGender === 'female') {
            // Use a more vibrant pink that contrasts well with white text
            return 'bg-pink-500 text-white hover:bg-pink-600';
        }
        if (lowerCaseGender.includes('男') || lowerCaseGender === 'male') {
            // Use a clear, light sky blue that stands out from white
            return 'bg-sky-400 text-black hover:bg-sky-500';
        }
        
        return 'bg-white text-black hover:bg-gray-200';
    };

    if (isEditing) {
        return (
            <input
                ref={inputRef}
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onBlur={handleSave}
                onKeyDown={handleKeyDown}
                className="bg-white text-black px-2 py-1 rounded border-2 border-indigo-500 shadow-lg outline-none"
                style={{
                    fontSize: 'inherit',
                    fontFamily: 'inherit',
                    fontWeight: 'inherit',
                    lineHeight: 'inherit',
                    textAlign: 'inherit',
                    width: '100%',
                    minWidth: '100px'
                }}
                onClick={(e) => e.stopPropagation()} // Prevent clicks from bubbling up
            />
        );
    }

    return (
        <button
            onClick={(e) => {
                e.stopPropagation();
                setIsEditing(true);
            }}
            className={`px-3 py-1 rounded transition-colors shadow ${getGenderStyles()}`}
            style={{
                fontSize: 'inherit',
                fontFamily: 'inherit',
                fontWeight: 'inherit',
                lineHeight: 'inherit',
                textAlign: 'inherit',
                width: '100%'
            }}
        >
            {initialName}
        </button>
    );
};

export default EditableNameButton;
