import React, { useState, useEffect, useCallback, useRef } from 'react';
import { SoundSettings } from './types';
import { Modal } from './App'; // Assuming Modal is exported from App.tsx or a separate UI file

// Utility to convert base64 to Blob
const base64ToBlob = (base64: string, mimeType: string) => {
    const byteCharacters = atob(base64);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    return new Blob([byteArray], { type: mimeType });
};

interface SoundSettingsPageProps {
    soundSettings: SoundSettings;
    setSoundSettings: React.Dispatch<React.SetStateAction<SoundSettings>>;
    setToastMessage: (message: string) => void;
}

const SoundSettingsPage: React.FC<SoundSettingsPageProps> = ({ soundSettings, setSoundSettings, setToastMessage }) => {
    const audioRef = useRef<HTMLAudioElement>(null);
    const [currentObjectUrl, setCurrentObjectUrl] = useState<string | null>(null);
    const prevObjectUrl = useRef<string | null>(null); // To revoke old URLs

    // Effect to manage the Object URL based on base64Audio
    useEffect(() => {
        if (prevObjectUrl.current && prevObjectUrl.current !== currentObjectUrl) {
            URL.revokeObjectURL(prevObjectUrl.current);
        }
        prevObjectUrl.current = currentObjectUrl;

        if (soundSettings.base64Audio && soundSettings.mimeType) {
            const audioBlob = base64ToBlob(soundSettings.base64Audio, soundSettings.mimeType);
            const url = URL.createObjectURL(audioBlob);
            setCurrentObjectUrl(url);
        } else {
            setCurrentObjectUrl(null);
        }

        return () => {
            if (prevObjectUrl.current) {
                URL.revokeObjectURL(prevObjectUrl.current);
                prevObjectUrl.current = null;
            }
        };
    }, [soundSettings.base64Audio, soundSettings.mimeType, currentObjectUrl]);

    // Effect for audio element controls (volume, mute)
    useEffect(() => {
        const audio = audioRef.current;
        if (audio) {
            audio.volume = soundSettings.volume;
            audio.muted = soundSettings.isMuted;
        }
    }, [soundSettings.volume, soundSettings.isMuted]);

    const handleVolumeChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
        const newVolume = Number(event.target.value);
        setSoundSettings(prev => ({ ...prev, volume: newVolume }));
    }, [setSoundSettings]);

    const handlePlayPause = useCallback(() => {
        const audio = audioRef.current;
        if (audio && currentObjectUrl) {
            if (!audio.paused || audio.ended) { // If playing or ended, pause
                audio.pause();
            } else { // If paused, play
                audio.play().catch(error => {
                    console.error("Error playing audio:", error);
                    setToastMessage("الرجاء التفاعل مع الصفحة لتشغيل الصوت.");
                });
            }
        }
    }, [currentObjectUrl, setToastMessage]);

    const handleMuteUnmute = useCallback(() => {
        setSoundSettings(prev => ({ ...prev, isMuted: !prev.isMuted }));
    }, [setSoundSettings]);

    const handleSoundFileChange = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (file) {
            // Limit to 1MB to prevent LocalStorage quota issues
            if (file.size > 1 * 1024 * 1024) {
                setToastMessage("حجم الملف كبير جداً. الحد الأقصى هو 1 ميجابايت.");
                event.target.value = '';
                return;
            }
            const reader = new FileReader();
            reader.onload = (e) => {
                const base64 = (e.target?.result as string).split(',')[1]; // Get base64 part
                setSoundSettings(prev => ({
                    ...prev,
                    base64Audio: base64,
                    fileName: file.name,
                    mimeType: file.type, // Store MIME type
                }));
                setToastMessage(`تم تحميل الملف الصوتي: ${file.name}`);
            };
            reader.readAsDataURL(file);
        }
    }, [setSoundSettings, setToastMessage]);

    return (
        <div className="space-y-10">
            <h1 className="text-3xl font-bold mb-6 text-cyan-400">إعدادات الصوت</h1>

            <div className="bg-slate-800 rounded-lg shadow-lg p-6 space-y-6">
                <h2 className="text-2xl font-bold text-cyan-300 mb-4">إعدادات الصوت</h2>
                <div className="space-y-4">
                    <label className="block text-xl font-semibold text-slate-300">اختيار ملف صوتي:</label>
                    <input
                        type="file"
                        accept="audio/*"
                        onChange={handleSoundFileChange}
                        className="block w-full text-sm text-slate-400
                                    file:mr-4 file:py-2 file:px-4
                                    file:rounded-md file:border-0
                                    file:text-sm file:font-semibold
                                    file:bg-cyan-500 file:text-white
                                    hover:file:bg-cyan-600"
                    />
                    {soundSettings.fileName && (
                        <p className="text-slate-400 text-sm mt-2">الملف المحدد: <span className="font-bold text-white">{soundSettings.fileName}</span></p>
                    )}
                </div>

                <div className="border-t border-slate-700 pt-6 space-y-4">
                    <h3 className="text-xl font-semibold text-slate-300">التحكم في الصوت:</h3>

                    <audio ref={audioRef} src={currentObjectUrl || undefined} preload="auto" />

                    <div className="flex items-center gap-4">
                        <button
                            onClick={handlePlayPause}
                            disabled={!currentObjectUrl}
                            className={`p-3 rounded-full ${!audioRef.current?.paused && !audioRef.current?.ended ? 'bg-red-600 hover:bg-red-700' : 'bg-green-600 hover:bg-green-700'} text-white transition-colors disabled:bg-slate-600 disabled:cursor-not-allowed`}
                            aria-label={!audioRef.current?.paused && !audioRef.current?.ended ? 'إيقاف الصوت مؤقتاً' : 'تشغيل الصوت'}
                        >
                            {!audioRef.current?.paused && !audioRef.current?.ended ? (
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" viewBox="0 0 20 20" fill="currentColor">
                                    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zM7 8a1 1 0 012 0v4a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v4a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
                                </svg>
                            ) : (
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" viewBox="0 0 20 20" fill="currentColor">
                                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" />
                                </svg>
                            )}
                        </button>

                        <div className="flex-grow flex items-center gap-2">
                            <span className="text-slate-400 w-12 text-center" aria-live="polite" aria-atomic="true">{Math.round(soundSettings.volume * 100)}%</span>
                            <input
                                type="range"
                                min="0"
                                max="1"
                                step="0.01"
                                value={soundSettings.volume}
                                onChange={handleVolumeChange}
                                disabled={!currentObjectUrl}
                                className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer range-lg
                                        [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-cyan-500 [&::-webkit-slider-thumb]:appearance-none
                                        [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-cyan-500 [&::-moz-range-thumb]:appearance-none"
                                aria-label="التحكم في مستوى الصوت"
                                aria-valuemin={0}
                                aria-valuemax={100}
                                aria-valuenow={Math.round(soundSettings.volume * 100)}
                                aria-valuetext={`${Math.round(soundSettings.volume * 100)}%`}
                            />
                        </div>

                        <button
                            onClick={handleMuteUnmute}
                            disabled={!currentObjectUrl}
                            className={`p-3 rounded-full ${soundSettings.isMuted ? 'bg-amber-600 hover:bg-amber-700' : 'bg-blue-600 hover:bg-blue-700'} text-white transition-colors disabled:bg-slate-600 disabled:cursor-not-allowed`}
                            aria-label={soundSettings.isMuted ? 'إلغاء كتم الصوت' : 'كتم الصوت'}
                        >
                            {soundSettings.isMuted ? (
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" viewBox="0 0 20 20" fill="currentColor">
                                    <path fillRule="evenodd" d="M9.383 3.076A1 1 0 0110 4v12a1 1 0 01-1.707.707L4.414 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.414l3.889-3.889a1 1 0 011.08-.035zM12.293 7.293a1 1 0 011.414 0L15 8.586l1.293-1.293a1 1 0 111.414 1.414L16.414 10l1.293 1.293a1 1 0 01-1.414 1.414L15 11.414l-1.293 1.293a1 1 0 01-1.414-1.414L13.586 10l-1.293-1.293a1 1 0 010-1.414z" clipRule="evenodd" />
                                </svg>
                            ) : (
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" viewBox="0 0 20 20" fill="currentColor">
                                    <path d="M10 2a6 6 0 00-6 6v3.586l-.707.707A1 1 0 012 13v1a1 1 0 01-1 1h5.586l1.707 1.707C9.243 18.783 10 18.432 10 17V2z" />
                                    <path d="M13 3a1 1 0 011 1v2.828l.707.707A1 1 0 0116 7v1a1 1 0 01-1 1h-.586l-1.707 1.707C11.243 12.783 10.59 13 10 13V3a1 1 0 011-1h2z" />
                                </svg>
                            )}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default SoundSettingsPage;