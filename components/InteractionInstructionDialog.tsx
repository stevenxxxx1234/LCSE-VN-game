import React, { useEffect, useRef, useState } from 'react';
import { composeShortcutInstruction } from '../domain/interactionInstruction';

type Accent = 'pink' | 'indigo';

interface InteractionInstructionDialogProps {
    isOpen: boolean;
    modeLabel: '情爱交互模式' | '剧情互动模式';
    actionLabel: string;
    basePrompt: string;
    accent: Accent;
    onCancel: () => void;
    onConfirm: (combinedPrompt: string) => void | boolean | Promise<void | boolean>;
}

const InteractionInstructionDialog: React.FC<InteractionInstructionDialogProps> = ({
    isOpen, modeLabel, actionLabel, basePrompt, accent, onCancel, onConfirm,
}) => {
    const [supplementalInstruction, setSupplementalInstruction] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const submittingRef = useRef(false);
    const [errorMessage, setErrorMessage] = useState('');

    useEffect(() => {
        if (isOpen) {
            setSupplementalInstruction('');
            submittingRef.current = false;
            setSubmitting(false);
            setErrorMessage('');
        }
    }, [isOpen, actionLabel, basePrompt]);

    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !submitting) onCancel();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isOpen, submitting, onCancel]);

    if (!isOpen) return null;

    const accentButton = accent === 'pink'
        ? 'bg-pink-600 hover:bg-pink-500 focus:ring-pink-400'
        : 'bg-indigo-600 hover:bg-indigo-500 focus:ring-indigo-400';
    const accentBorder = accent === 'pink' ? 'border-pink-500/70' : 'border-indigo-500/70';

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (submittingRef.current) return;
        let combinedPrompt: string;
        try {
            combinedPrompt = composeShortcutInstruction(basePrompt, supplementalInstruction);
        } catch (error) {
            setErrorMessage(error instanceof Error ? error.message : '行动指令无效，请检查后重试。');
            return;
        }
        submittingRef.current = true;
        setSubmitting(true);
        setErrorMessage('');
        try {
            const accepted = await onConfirm(combinedPrompt);
            if (accepted === false) {
                setErrorMessage('行动未被系统接受，请检查目标和条件后重试。');
                return;
            }
            submittingRef.current = false;
            onCancel();
        } catch (error) {
            setErrorMessage(error instanceof Error ? error.message : '行动提交失败，请重试。');
        } finally {
            if (submittingRef.current) {
                submittingRef.current = false;
                setSubmitting(false);
            }
        }
    };

    return (
        <div
            className="fixed inset-0 z-[90] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
            role="presentation"
            onMouseDown={(event) => { if (event.target === event.currentTarget && !submitting) onCancel(); }}
        >
            <form
                role="dialog"
                aria-modal="true"
                aria-labelledby="interaction-instruction-title"
                className={`w-full max-w-lg rounded-xl border ${accentBorder} bg-gray-900 text-gray-100 shadow-2xl p-5 flex flex-col gap-4`}
                onSubmit={handleSubmit}
                onMouseDown={event => event.stopPropagation()}
            >
                <div className="flex items-start justify-between gap-3">
                    <div>
                        <p className="text-xs text-gray-400">{modeLabel}</p>
                        <h3 id="interaction-instruction-title" className="text-lg font-bold mt-1">{actionLabel} · 补充行动指令</h3>
                    </div>
                    <button type="button" onClick={onCancel} disabled={submitting} className="text-gray-400 hover:text-white text-2xl leading-none disabled:opacity-40" aria-label="关闭">×</button>
                </div>

                <div className="rounded-lg bg-gray-800 border border-gray-700 p-3">
                    <p className="text-xs text-gray-400 mb-1">快捷键基础行动</p>
                    <p className="text-sm text-gray-100 whitespace-pre-wrap">{basePrompt}</p>
                </div>

                <label className="flex flex-col gap-2">
                    <span className="text-sm font-medium">补充你的具体要求（可选）</span>
                    <textarea
                        autoFocus
                        rows={4}
                        maxLength={2000}
                        value={supplementalInstruction}
                        onChange={event => { setSupplementalInstruction(event.target.value); setErrorMessage(''); }}
                        placeholder={modeLabel === '情爱交互模式'
                            ? '例如：去哪里、如何安排约会、希望进行哪些活动，以及其他具体要求……'
                            : '例如：采取什么行动、目标是什么、如何送礼、战斗策略或其他补充要求……'}
                        className={`w-full resize-y min-h-28 rounded-lg bg-gray-800 border border-gray-600 p-3 text-sm text-white outline-none focus:ring-2 focus:ring-offset-0 ${accent === 'pink' ? 'focus:ring-pink-500' : 'focus:ring-indigo-500'}`}
                        disabled={submitting}
                    />
                    <span className="text-xs text-gray-500 text-right">{supplementalInstruction.length}/2000</span>
                </label>

                <p className="text-xs text-gray-400">
                    点击确认后才会提交行动。关闭此窗口不会生成文本、推进剧情或改变游戏时间。
                </p>
                {errorMessage && (
                    <p role="alert" className="text-sm text-red-300">{errorMessage}</p>
                )}

                <div className="flex justify-end gap-2 pt-1">
                    <button type="button" onClick={onCancel} disabled={submitting} className="px-4 py-2 rounded-lg bg-gray-700 hover:bg-gray-600 text-sm disabled:opacity-50">取消</button>
                    <button type="submit" disabled={submitting} className={`px-4 py-2 rounded-lg text-white text-sm font-semibold focus:outline-none focus:ring-2 ${accentButton} disabled:opacity-50`}>
                        {submitting ? '提交中…' : '确认并开始'}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default InteractionInstructionDialog;
