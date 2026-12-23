import React, { useState, useEffect, useRef } from 'react';

interface EditableStatProps {
    label: string;
    value: string | number;
    onSave: (newValue: string) => void;
    className?: string;
    valueClassName?: string;
    options?: readonly string[];
}

const EditableStat: React.FC<EditableStatProps> = ({ label, value, onSave, className, valueClassName, options }) => {
    const [isEditing, setIsEditing] = useState(false);
    const [currentValue, setCurrentValue] = useState(String(value));
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        setCurrentValue(String(value));
    }, [value]);

    useEffect(() => {
        if (isEditing && !options) {
            inputRef.current?.focus();
            inputRef.current?.select();
        }
    }, [isEditing, options]);
    
    const handleSave = () => {
        setIsEditing(false);
        const trimmedValue = currentValue.trim();
        if (trimmedValue && trimmedValue !== String(value)) {
            onSave(trimmedValue);
        } else {
            setCurrentValue(String(value));
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
            handleSave();
        } else if (e.key === 'Escape') {
            setCurrentValue(String(value));
            setIsEditing(false);
        }
    };

    return (
        <div className={`flex gap-x-2 text-sm items-center ${className}`}>
            <dt className="font-medium text-gray-400 whitespace-nowrap">{label}</dt>
            <dd className="text-gray-200 flex-grow">
                {isEditing && !options ? (
                    <input
                        ref={inputRef}
                        type="text"
                        value={currentValue}
                        onChange={(e) => setCurrentValue(e.target.value)}
                        onBlur={handleSave}
                        onKeyDown={handleKeyDown}
                        className={`bg-white text-black px-2 py-1 rounded border-2 border-indigo-500 shadow-lg outline-none w-full ${valueClassName}`}
                    />
                ) : options && options.length > 0 ? (
                    <select
                        value={String(value)}
                        onChange={(e) => onSave(e.target.value)}
                        className={`w-full text-center px-3 py-1 rounded shadow transition-colors disabled:opacity-50 appearance-none text-sm ${valueClassName}`}
                        style={{ backgroundPosition: 'right 0.5rem center' }}
                    >
                        {options.map(option => (
                            <option key={option} value={option}>{option}</option>
                        ))}
                    </select>
                ) : (
                    <button
                        onClick={() => setIsEditing(true)}
                        className={`w-full text-center px-3 py-1 rounded shadow transition-colors disabled:opacity-50 ${valueClassName}`}
                    >
                        {value}
                    </button>
                )}
            </dd>
        </div>
    );
};

export default EditableStat;
