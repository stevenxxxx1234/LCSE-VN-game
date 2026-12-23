import React from 'react';
import { PlayerAssets, Asset, StockAsset } from '../types';

interface AssetScreenProps {
    assets: PlayerAssets;
    onClose: () => void;
}

const Section: React.FC<{ title: string; children: React.ReactNode; }> = ({ title, children }) => (
    <div>
        <h3 className="text-lg font-semibold text-indigo-300 mb-2 border-b border-gray-700 pb-1">{title}</h3>
        {children}
    </div>
);

const AssetCard: React.FC<{ asset: Asset }> = ({ asset }) => (
    <div className="p-3 bg-gray-900/50 rounded-lg">
        <div className="flex justify-between items-start">
            <h4 className="font-semibold text-gray-200">{asset.name}</h4>
            <span className="text-xs bg-gray-700 px-2 py-1 rounded-full">{asset.tier}阶</span>
        </div>
        <p className="text-sm text-gray-400 mt-1">{asset.description}</p>
        <div className="flex justify-between items-end mt-2 pt-2 border-t border-gray-700/50">
            <div className="text-sm">
                <span className="text-gray-500">估值: </span>
                <span className="text-yellow-400 font-mono">{asset.value.toLocaleString()}</span>
            </div>
            <div className="text-sm">
                <span className="text-gray-500">年收益: </span>
                <span className="text-green-400 font-mono">{asset.annualIncome.toLocaleString()}</span>
            </div>
        </div>
    </div>
);

const StockCard: React.FC<{ stock: StockAsset }> = ({ stock }) => (
    <div className="p-3 bg-gray-900/50 rounded-lg">
        <h4 className="font-semibold text-gray-200">{stock.name}</h4>
        <p className="text-sm text-gray-400 mt-1">{stock.companyInfo}</p>
        <div className="flex justify-between items-end mt-2 pt-2 border-t border-gray-700/50">
            <div className="text-sm">
                <span className="text-gray-500">持股: </span>
                <span className="text-white font-mono">{stock.sharesOwned.toLocaleString()}</span>
            </div>
            <div className="text-sm">
                <span className="text-gray-500">总价值: </span>
                <span className="text-yellow-400 font-mono">{stock.totalValue.toLocaleString()}</span>
            </div>
        </div>
    </div>
);

const AssetScreen: React.FC<AssetScreenProps> = ({ assets, onClose }) => {
    return (
        <div className="fixed inset-0 bg-black bg-opacity-70 z-40 flex items-center justify-center animate-fade-in" onClick={onClose}>
            <div className="bg-gray-800 rounded-lg shadow-2xl w-full max-w-4xl h-[90vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
                <div className="flex justify-between items-center p-4 border-b border-gray-700">
                    <h2 className="text-2xl font-bold text-indigo-300">资产清单</h2>
                    <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors">
                        <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                </div>

                <div className="flex-grow p-6 overflow-y-auto space-y-6">
                    <Section title="流动资金">
                        <p className="text-3xl font-mono text-yellow-300">
                            {assets.currency?.toLocaleString() ?? 0}
                        </p>
                    </Section>

                    <Section title="不动产">
                        {assets.realEstate?.length > 0 ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {assets.realEstate.map(asset => <AssetCard key={asset.id} asset={asset} />)}
                            </div>
                        ) : <p className="text-gray-500">名下无任何不动产。</p>}
                    </Section>

                    <Section title="商业">
                        {assets.businesses?.length > 0 ? (
                             <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {assets.businesses.map(asset => <AssetCard key={asset.id} asset={asset} />)}
                            </div>
                        ) : <p className="text-gray-500">未投资或拥有任何商业实体。</p>}
                    </Section>
                    
                     <Section title="股权">
                        {assets.stocks?.length > 0 ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {assets.stocks.map(stock => <StockCard key={stock.id} stock={stock} />)}
                            </div>
                        ) : <p className="text-gray-500">未持有任何股权。</p>}
                    </Section>
                </div>
            </div>
        </div>
    );
};

export default AssetScreen;