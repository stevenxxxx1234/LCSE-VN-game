import '../domain/mediaModelExtensions';
import React, { useEffect, useRef, useState } from 'react';
import { VideoFile, AudioFile, ImageFile } from '../types';
import EditableNameButton from './EditableNameButton';
import { useInteractionStore } from '../stores/useInteractionStore';

const MediaPreview: React.FC<{ file: Blob; kind: 'video' | 'image'; className: string }> = ({ file, kind, className }) => {
    const [url, setUrl] = useState<string | null>(null);
    useEffect(() => {
        const objectUrl = URL.createObjectURL(file);
        setUrl(objectUrl);
        return () => URL.revokeObjectURL(objectUrl);
    }, [file]);
    return kind === 'video'
        ? <video src={url || undefined} className={className} muted preload="metadata" />
        : <img src={url || undefined} className={className} alt="媒体库图片" />;
};

interface EroticCollectionModalProps {
    videos: VideoFile[];
    audios: AudioFile[];
    images: ImageFile[];
    onClose: () => void;
}

const EroticCollectionModal: React.FC<EroticCollectionModalProps> = ({ 
    videos, audios, images, onClose
}) => {
    const {
        uploadVideos,
        deleteVideos,
        updateVideoName,
        uploadImages,
        deleteImages,
        updateImageName,
        deleteAudios,
        updateAudioName,
    } = useInteractionStore();

    const videoInputRef = useRef<HTMLInputElement>(null);
    const imageInputRef = useRef<HTMLInputElement>(null);
    const [activeTab, setActiveTab] = useState<'videos' | 'audios' | 'images'>('videos');
    const [isManaging, setIsManaging] = useState(false);
    const [selectedVideoIds, setSelectedVideoIds] = useState<Set<number>>(new Set());
    const [selectedAudioIds, setSelectedAudioIds] = useState<Set<number>>(new Set());
    const [selectedImageIds, setSelectedImageIds] = useState<Set<number>>(new Set());

    const handleUploadClick = () => {
        if (activeTab === 'videos') {
            videoInputRef.current?.click();
        } else if (activeTab === 'images') {
            imageInputRef.current?.click();
        }
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files) {
            if (activeTab === 'videos') {
                uploadVideos(e.target.files);
            } else if (activeTab === 'images') {
                uploadImages(e.target.files);
            }
        }
        e.target.value = ''; 
    };

    const toggleManageMode = () => {
        setIsManaging(!isManaging);
        setSelectedVideoIds(new Set());
        setSelectedAudioIds(new Set());
        setSelectedImageIds(new Set());
    };

    const handleSelectVideo = (id: number) => {
        const newSelection = new Set(selectedVideoIds);
        if (newSelection.has(id)) {
            newSelection.delete(id);
        } else {
            newSelection.add(id);
        }
        setSelectedVideoIds(newSelection);
    };

    const handleSelectImage = (id: number) => {
        const newSelection = new Set(selectedImageIds);
        if (newSelection.has(id)) {
            newSelection.delete(id);
        } else {
            newSelection.add(id);
        }
        setSelectedImageIds(newSelection);
    };
    
    const handleSelectAudio = (id: number) => {
        const newSelection = new Set(selectedAudioIds);
        if (newSelection.has(id)) {
            newSelection.delete(id);
        } else {
            newSelection.add(id);
        }
        setSelectedAudioIds(newSelection);
    };

    const handleDeleteSelected = () => {
        if (activeTab === 'videos' && selectedVideoIds.size > 0) {
            deleteVideos(Array.from(selectedVideoIds));
        } else if (activeTab === 'audios' && selectedAudioIds.size > 0) {
            deleteAudios(Array.from(selectedAudioIds));
        } else if (activeTab === 'images' && selectedImageIds.size > 0) {
            deleteImages(Array.from(selectedImageIds));
        }
        toggleManageMode();
    };
    
    const playAudio = (audio: AudioFile) => {
        const audioUrl = URL.createObjectURL(audio.audioBlob);
        const audioPlayer = new Audio(audioUrl);
        audioPlayer.play();
        audioPlayer.onended = () => {
            URL.revokeObjectURL(audioUrl);
        };
    };
    
    const isDeleteDisabled = () => {
        switch(activeTab) {
            case 'videos': return selectedVideoIds.size === 0;
            case 'audios': return selectedAudioIds.size === 0;
            case 'images': return selectedImageIds.size === 0;
            default: return true;
        }
    }

    const renderHeader = () => (
         <div className="flex justify-between items-center p-4 border-b border-gray-700 flex-shrink-0">
            <div className="flex items-center gap-2">
                <button onClick={() => setActiveTab('videos')} className={`px-4 py-2 text-lg rounded-md transition-colors ${activeTab === 'videos' ? 'bg-indigo-600 text-white' : 'text-gray-400 hover:bg-gray-700'}`}>
                    情爱集
                </button>
                 <button onClick={() => setActiveTab('images')} className={`px-4 py-2 text-lg rounded-md transition-colors ${activeTab === 'images' ? 'bg-indigo-600 text-white' : 'text-gray-400 hover:bg-gray-700'}`}>
                    欲图
                </button>
                <button onClick={() => setActiveTab('audios')} className={`px-4 py-2 text-lg rounded-md transition-colors ${activeTab === 'audios' ? 'bg-indigo-600 text-white' : 'text-gray-400 hover:bg-gray-700'}`}>
                    情声
                </button>
            </div>
            <div className="flex items-center gap-4">
                <input type="file" multiple accept="video/*" ref={videoInputRef} onChange={handleFileChange} className="hidden" />
                <input type="file" multiple accept="image/*" ref={imageInputRef} onChange={handleFileChange} className="hidden" />
                 {isManaging ? (
                    <>
                        <button onClick={handleDeleteSelected} disabled={isDeleteDisabled()} className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors font-semibold">
                           删除所选
                        </button>
                        <button onClick={toggleManageMode} className="bg-gray-600 text-white px-4 py-2 rounded-lg hover:bg-gray-500 transition-colors font-semibold">
                            取消
                        </button>
                    </>
                ) : (
                    <>
                        {(activeTab === 'videos' || activeTab === 'images') && (
                             <button onClick={handleUploadClick} className="bg-pink-400 text-white px-4 py-2 rounded-lg hover:bg-pink-500 transition-colors font-semibold">
                                {activeTab === 'videos' ? '上传视频' : '上传图片'}
                            </button>
                        )}
                        <button onClick={toggleManageMode} className="bg-gray-600 text-white px-4 py-2 rounded-lg hover:bg-gray-500 transition-colors font-semibold">
                            管理
                        </button>
                    </>
                )}
                <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors">
                    <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
            </div>
        </div>
    );
    
    const renderVideoTab = () => (
        <div className="flex-grow p-6 overflow-y-auto">
            {videos.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                    {videos.map(video => (
                        <div key={video.id} className="group text-left">
                             <div className="relative aspect-video bg-black rounded-lg overflow-hidden cursor-pointer" onClick={() => isManaging && handleSelectVideo(video.id)}>
                                <MediaPreview file={video.file} kind="video" className="w-full h-full object-cover" />
                                {isManaging && (
                                    <div className={`absolute inset-0 flex items-center justify-center transition-colors ${selectedVideoIds.has(video.id) ? 'bg-black/70' : 'bg-black/20 group-hover:bg-black/40'}`}>
                                        <div className={`w-8 h-8 rounded-full border-2 border-white flex items-center justify-center ${selectedVideoIds.has(video.id) ? 'bg-pink-500' : 'bg-transparent'}`}>
                                            {selectedVideoIds.has(video.id) && '✓'}
                                        </div>
                                    </div>
                                )}
                            </div>
                            <div className="mt-2 text-sm">
                               <EditableNameButton
                                  initialName={video.name}
                                  onSave={(newName) => { updateVideoName(video.id, newName); return true; }}
                               />
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <div className="flex flex-col items-center justify-center h-full text-gray-500">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-16 w-16 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                    <p className="text-lg">情爱集是空的</p>
                    <p className="text-sm">点击右上角的“上传视频”来添加内容。</p>
                </div>
            )}
        </div>
    );

    const renderImageTab = () => (
        <div className="flex-grow p-6 overflow-y-auto">
            {images.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                    {images.map(image => (
                        <div key={image.id} className="group text-left">
                             <div className="relative aspect-[4/3] bg-black rounded-lg overflow-hidden cursor-pointer" onClick={() => isManaging && handleSelectImage(image.id)}>
                                <MediaPreview file={image.file} kind="image" className="w-full h-full object-cover" />
                                {isManaging && (
                                    <div className={`absolute inset-0 flex items-center justify-center transition-colors ${selectedImageIds.has(image.id) ? 'bg-black/70' : 'bg-black/20 group-hover:bg-black/40'}`}>
                                        <div className={`w-8 h-8 rounded-full border-2 border-white flex items-center justify-center ${selectedImageIds.has(image.id) ? 'bg-pink-500' : 'bg-transparent'}`}>
                                            {selectedImageIds.has(image.id) && '✓'}
                                        </div>
                                    </div>
                                )}
                            </div>
                            <div className="mt-2 text-sm">
                               <EditableNameButton
                                  initialName={image.name}
                                  onSave={(newName) => { updateImageName(image.id, newName); return true; }}
                               />
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <div className="flex flex-col items-center justify-center h-full text-gray-500">
                     <svg xmlns="http://www.w3.org/2000/svg" className="h-16 w-16 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    <p className="text-lg">欲图集是空的</p>
                    <p className="text-sm">点击右上角的“上传图片”来添加情爱交互背景。</p>
                </div>
            )}
        </div>
    );


    const renderAudioTab = () => (
        <div className="flex-grow p-6 overflow-y-auto">
             {audios.length > 0 ? (
                 <ul className="space-y-3">
                    {audios.map(audio => (
                        <li key={audio.id} className={`flex items-center gap-4 p-2 rounded-md transition-colors ${isManaging && selectedAudioIds.has(audio.id) ? 'bg-indigo-900/50' : 'bg-gray-900/50'}`} onClick={() => isManaging && handleSelectAudio(audio.id)}>
                             {isManaging && (
                                <div className="w-6 h-6 rounded-md border-2 border-white flex items-center justify-center flex-shrink-0 cursor-pointer">
                                    {selectedAudioIds.has(audio.id) && <div className="w-4 h-4 bg-pink-500 rounded-sm" />}
                                </div>
                            )}
                            <button onClick={(e) => { e.stopPropagation(); playAudio(audio); }} className="text-indigo-400 hover:text-indigo-300 transition-colors p-1 flex-shrink-0">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" viewBox="0 0 20 20" fill="currentColor">
                                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" />
                                </svg>
                            </button>
                            <div className="flex-grow text-sm">
                               <EditableNameButton
                                  initialName={audio.name}
                                  onSave={(newName) => { updateAudioName(audio.id, newName); return true; }}
                               />
                            </div>
                        </li>
                    ))}
                 </ul>
            ) : (
                <div className="flex flex-col items-center justify-center h-full text-gray-500">
                     <svg xmlns="http://www.w3.org/2000/svg" className="h-16 w-16 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                    </svg>
                    <p className="text-lg">情声集是空的</p>
                    <p className="text-sm">在情爱互动中点击语音旁的“收藏”按钮来添加。</p>
                </div>
            )}
        </div>
    );
    
    const renderContent = () => {
        switch(activeTab) {
            case 'videos': return renderVideoTab();
            case 'audios': return renderAudioTab();
            case 'images': return renderImageTab();
            default: return null;
        }
    }

    return (
        <div className="fixed inset-0 bg-black bg-opacity-70 z-50 flex items-center justify-center animate-fade-in" onClick={onClose}>
            <div className="bg-gray-800 rounded-lg shadow-2xl w-full max-w-4xl h-[90vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
                {renderHeader()}
                {renderContent()}
            </div>
        </div>
    );
};

export default EroticCollectionModal;