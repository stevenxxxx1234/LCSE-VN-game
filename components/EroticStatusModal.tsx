import React from 'react';
import { EroticStatusCard } from '../types';

interface Props {
    card: EroticStatusCard | null;
    age?: number;
    gender?: string;
    onClose: () => void;
}

const line = (label: string, value?: string | number) => (
    <p><span className="text-pink-300">{label}：</span>{value !== undefined && value !== '' ? value : '（待更新）'}</p>
);

const EroticStatusModal: React.FC<Props> = ({ card, age, gender, onClose }) => {
    if (!card) return null;
    const b = card.bodyDetails || ({} as EroticStatusCard['bodyDetails']);
    const s = card.stats || ({} as EroticStatusCard['stats']);

    return (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
            <div
                className="bg-gray-900 border border-pink-700/50 rounded-lg shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 animate-fade-in"
                onClick={e => e.stopPropagation()}
            >
                <div className="flex justify-between items-center mb-4 border-b border-pink-900/50 pb-2">
                    <h2 className="text-xl font-bold text-pink-300">性爱状态卡</h2>
                    <button onClick={onClose} className="text-gray-400 hover:text-white text-2xl leading-none">&times;</button>
                </div>
                <div className="space-y-2 text-sm text-gray-200 leading-relaxed">
                    {line('姓名', card.characterName)}
                    {line('性别', gender || '女')}
                    {line('年龄', age != null ? `${age}岁` : undefined)}
                    {line('身份', card.identity)}
                    {line('外貌', card.appearance)}
                    {line('着装及装扮', card.attire)}
                    {line('性格', card.personality)}
                    {line('性癖', card.fetishes)}
                    {line('当前情绪及状态', card.currentMood)}
                    {line('当前内心想法', card.currentThought)}

                    <div className="pt-2 border-t border-gray-700 space-y-1">
                        <h3 className="text-pink-300 font-semibold mb-1">情欲状态</h3>
                        <p><span className="text-pink-300">性欲值变化（0-100）：</span>{Math.max(0, Math.min(100, Math.round(card.desireValue || 0)))}</p>
                        {line('口唇', b.lips)}
                        {line('双乳', b.breasts)}
                        {line('小穴', b.vagina)}
                        {line('欲臀', b.hips)}
                        {line('臀穴', b.anus)}
                        {line('欲腿和美脚', b.legs)}
                        {line('姿势', b.pose)}
                    </div>

                    <div className="pt-2 border-t border-gray-700 space-y-1">
                        <h3 className="text-pink-300 font-semibold mb-1">性爱统计</h3>
                        <p>与主角总高潮次数统计：{s.totalOrgasmsWithProtagonist || 0}</p>
                        <p>当前场景高潮次数统计：{s.sceneOrgasms || 0}</p>
                        <p>被你内射总次数统计：{s.totalCreampies || 0}</p>
                        <p>当前场景被你内射次数统计：{s.sceneCreampies || 0}</p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default EroticStatusModal;
