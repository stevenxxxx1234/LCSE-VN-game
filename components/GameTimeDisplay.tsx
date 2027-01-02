
import React from 'react';
import { useGameStore } from '../stores/useGameStore';

const GameTimeDisplay: React.FC = () => {
    const { gameTimeInHours, startYear } = useGameStore(state => ({
        gameTimeInHours: state.gameTimeInHours,
        startYear: state.startYear
    }));

    const formatGameTime = (totalHours: number, baseYear: number) => {
        if (totalHours < 0) return '时间之初';
        
        const hoursInDay = 24;
        const daysInMonth = 30; // Simplified calendar
        const monthsInYear = 12;
        const daysInYear = daysInMonth * monthsInYear;

        const year = baseYear + Math.floor(totalHours / (daysInYear * hoursInDay));
        const hoursRemainingAfterYear = totalHours % (daysInYear * hoursInDay);

        const month = Math.floor(hoursRemainingAfterYear / (daysInMonth * hoursInDay)) + 1;
        const hoursRemainingAfterMonth = hoursRemainingAfterYear % (daysInMonth * hoursInDay);

        const day = Math.floor(hoursRemainingAfterMonth / hoursInDay) + 1;
        const hour = hoursRemainingAfterMonth % hoursInDay;

        return `第 ${year} 年 ${month} 月 ${day} 日 ${hour} 时`;
    };

    const formatGameDuration = (totalHours: number) => {
        if (totalHours < 0) return '0年 0月 0日';
        
        const hoursInDay = 24;
        const daysInMonth = 30;
        const monthsInYear = 12;
        const daysInYear = daysInMonth * monthsInYear;

        const years = Math.floor(totalHours / (daysInYear * hoursInDay));
        const hoursRemainingAfterYear = totalHours % (daysInYear * hoursInDay);
        
        const months = Math.floor(hoursRemainingAfterYear / (daysInMonth * hoursInDay));
        const hoursRemainingAfterMonth = hoursRemainingAfterYear % (daysInMonth * hoursInDay);
        
        const days = Math.floor(hoursRemainingAfterMonth / hoursInDay);

        return `${years}年 ${months}月 ${days}日`;
    };

    return (
        <div className="fixed top-4 right-4 z-30 pointer-events-none select-none bg-gray-900 bg-opacity-70 backdrop-blur-sm text-white px-4 py-2 rounded-lg shadow-lg text-sm text-right">
            <p className="font-semibold" title="游戏世界时间">{formatGameTime(gameTimeInHours, startYear)}</p>
            <p className="text-xs text-gray-400" title="游戏内已流逝时间">游戏已进行: {formatGameDuration(gameTimeInHours)}</p>
        </div>
    );
};

export default GameTimeDisplay;