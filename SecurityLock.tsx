import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { generateSignature } from './cryptoUtils';

// --- Crypto Helpers (Synced with App.tsx) ---
const getInternalKey = () => atob('U0FMRVMtU1lTVEVNLVNFQ1VSRS1LRVktVjEtMjAyNC1GVUxMLUFFUw==');
const LEGACY_ENCRYPTION_KEY = getInternalKey();

const MAGIC_ENC_PREFIX = 'ENC:';
const MAGIC_HSH_PREFIX = 'HSH:';

const arrayBufferToBase64 = (buffer: ArrayBuffer): string => {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    bytes.forEach((byte) => binary += String.fromCharCode(byte));
    return window.btoa(binary);
};

const base64ToArrayBuffer = (base64: string): ArrayBuffer => {
    const binary_string = window.atob(base64);
    const len = binary_string.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binary_string.charCodeAt(i);
    }
    return bytes.buffer;
};

const getCryptoKey = async (password: string, salt: Uint8Array) => {
    const enc = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
        'raw',
        enc.encode(password),
        { name: 'PBKDF2' },
        false,
        ['deriveKey']
    );
    return crypto.subtle.deriveKey(
        {
            name: 'PBKDF2',
            salt: salt as any,
            iterations: 100000,
            hash: 'SHA-256',
        },
        keyMaterial,
        { name: 'AES-GCM', length: 256 },
        true,
        ['encrypt', 'decrypt']
    );
};

const hashData = async (data: string): Promise<string> => {
    const encoder = new TextEncoder();
    const pepper = "SALES-SYSTEM-PEPPER-V1-2024"; // Additional secret layer
    const dataBuffer = encoder.encode(data + pepper);
    const hashBuffer = await crypto.subtle.digest('SHA-256', dataBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hash = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    return hash;
};

const getInternalCryptoKey = async () => {
    const rawKey = getInternalKey();
    const enc = new TextEncoder();
    // Use SHA-256 to ensure the key is exactly 256 bits (32 bytes)
    const keyMaterial = await crypto.subtle.digest('SHA-256', enc.encode(rawKey));
    return crypto.subtle.importKey(
        'raw',
        keyMaterial,
        { name: 'AES-GCM' },
        false,
        ['encrypt', 'decrypt']
    );
};

export const encryptData = async (data: string): Promise<string> => {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await getInternalCryptoKey();
    const encryptedContent = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv: iv },
        key,
        new TextEncoder().encode(data)
    );

    const combined = new Uint8Array(iv.length + encryptedContent.byteLength);
    combined.set(iv, 0);
    combined.set(new Uint8Array(encryptedContent), iv.length);

    return MAGIC_ENC_PREFIX + 'V2:' + arrayBufferToBase64(combined.buffer);
};

export const decryptData = async (encryptedDataStr: string, fallbackPassword?: string): Promise<string> => {
    try {
        if (encryptedDataStr.startsWith(MAGIC_ENC_PREFIX + 'V2:')) {
            const dataBase64 = encryptedDataStr.slice((MAGIC_ENC_PREFIX + 'V2:').length);
            const data = base64ToArrayBuffer(dataBase64);
            const iv = data.slice(0, 12);
            const ciphertext = data.slice(12);

            const key = await getInternalCryptoKey();
            const decryptedContent = await crypto.subtle.decrypt(
                { name: 'AES-GCM', iv: new Uint8Array(iv) },
                key,
                ciphertext
            );
            return new TextDecoder().decode(decryptedContent);
        }

        // Try decrypting with old password-based logic and LEGACY_KEY if V2 fails or is absent
        throw new Error('Fallback to V1 decryption');
    } catch (e) {
        // Fallback for old data
        let salt: ArrayBuffer;
        let iv: ArrayBuffer;
        let ciphertext: ArrayBuffer;

        if (encryptedDataStr.startsWith(MAGIC_ENC_PREFIX)) {
            const data = base64ToArrayBuffer(encryptedDataStr.slice(MAGIC_ENC_PREFIX.length));
            salt = data.slice(0, 16);
            iv = data.slice(16, 28);
            ciphertext = data.slice(28);
        } else {
            // Support for old JSON format if necessary
            const parsed = JSON.parse(encryptedDataStr);
            salt = base64ToArrayBuffer(parsed.salt);
            iv = base64ToArrayBuffer(parsed.iv);
            ciphertext = base64ToArrayBuffer(parsed.ciphertext);
        }

        // Try with provided fallback password first, then LEGACY_ENCRYPTION_KEY if it fails
        try {
            if (fallbackPassword) {
                const key = await getCryptoKey(fallbackPassword, new Uint8Array(salt));
                const decryptedContent = await crypto.subtle.decrypt(
                    { name: 'AES-GCM', iv: new Uint8Array(iv) },
                    key,
                    ciphertext
                );
                return new TextDecoder().decode(decryptedContent);
            } else {
                throw new Error('No fallback password provided');
            }
        } catch (innerError) {
            const key = await getCryptoKey(LEGACY_ENCRYPTION_KEY, new Uint8Array(salt));
            const decryptedContent = await crypto.subtle.decrypt(
                { name: 'AES-GCM', iv: new Uint8Array(iv) },
                key,
                ciphertext
            );
            return new TextDecoder().decode(decryptedContent);
        }
    }
};

const availableColors = [
    { id: 'red', name: 'أحمر', bg: 'bg-red-500' },
    { id: 'blue', name: 'أزرق', bg: 'bg-blue-500' },
    { id: 'green', name: 'أخضر', bg: 'bg-green-500' },
    { id: 'yellow', name: 'أصفر', bg: 'bg-yellow-400' },
    { id: 'purple', name: 'بنفسجي', bg: 'bg-purple-500' },
    { id: 'orange', name: 'برتقالي', bg: 'bg-orange-500' },
    { id: 'pink', name: 'وردي', bg: 'bg-pink-500' },
    { id: 'teal', name: 'تركواز', bg: 'bg-teal-500' },
];

const arabicNumbersMap: { [key: string]: string } = {
    'واحد': '1', 'اثنان': '2', 'تنين': '2', 'ثلاثة': '3', 'تلاتة': '3', 'اربعة': '4', 'أربعة': '4',
    'خمسة': '5', 'ستة': '6', 'سبعة': '7', 'ثمانية': '8', 'تمانية': '8', 'تسعة': '9', 'صفر': '0',
    'one': '1', 'two': '2', 'three': '3', 'four': '4', 'five': '5', 'six': '6', 'seven': '7', 'eight': '8', 'nine': '9', 'zero': '0'
};

const formatTime = (seconds: number): string => {
    if (seconds <= 0) return "0ث";
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;

    const parts = [];
    if (h > 0) parts.push(`${h}س`);
    if (m > 0) parts.push(`${m}د`);
    if (s > 0 || parts.length === 0) parts.push(`${s}ث`);

    return parts.join(' و');
};

interface SecurityLockProps {
    title: string;
    storageKey: string;
    onUnlockSuccess: (password: string) => void;
}

const SecurityLock: React.FC<SecurityLockProps> = ({ title, storageKey, onUnlockSuccess }) => {
    type View = 'login' | 'verifyCurrent' | 'setNew';

    const [password, setPassword] = useState<{ numbers: string; colors: string[] } | null>(null);
    const [passwordHash, setPasswordHash] = useState<string | null>(null);
    const [view, setView] = useState<View | 'verifyOTP'>('login');
    const [isInitialSetup, setIsInitialSetup] = useState<boolean>(false);

    // 2FA State
    const [twoFactorSettings, setTwoFactorSettings] = useState<{
        enabled: boolean;
        email: string;
        serviceID: string;
        templateID: string;
        publicKey: string;
        integritySignature?: string;
    }>({
        enabled: false,
        email: '',
        serviceID: '',
        templateID: '',
        publicKey: ''
    });
    const [otpMetadata, setOtpMetadata] = useState<{
        encryptedOtp: string;
        salt: string;
        timestamp: number;
        method: 'sha256' | 'aes';
        iv?: string; // Only for AES
    } | null>(null);
    const [otpInput, setOtpInput] = useState('');
    const [otpSentAt, setOtpSentAt] = useState<number | null>(null);
    const [isSendingOTP, setIsSendingOTP] = useState(false);
    const [otpFailedAttempts, setOtpFailedAttempts] = useState(0);
    const [otpLockoutUntil, setOtpLockoutUntil] = useState<number | null>(null);
    const [secondsOtpRemaining, setSecondsOtpRemaining] = useState(0);
    const [otpResendCooldownUntil, setOtpResendCooldownUntil] = useState<number | null>(null);
    const [secondsOtpResendRemaining, setSecondsOtpResendRemaining] = useState(0);

    const [numberInput, setNumberInput] = useState('');
    const [selectedColors, setSelectedColors] = useState<string[]>([]);

    const [newNumberInput, setNewNumberInput] = useState('');
    const [newSelectedColors, setNewSelectedColors] = useState<string[]>([]);

    const [confirmNumberInput, setConfirmNumberInput] = useState('');
    const [confirmSelectedColors, setConfirmSelectedColors] = useState<string[]>([]);

    const [error, setError] = useState('');
    const [shake, setShake] = useState(false);
    const [isListening, setIsListening] = useState(false);
    const [showVoiceWarning, setShowVoiceWarning] = useState(false);

    const [failedAttempts, setFailedAttempts] = useState(0);
    const [lockoutUntil, setLockoutUntil] = useState<number | null>(null);
    const [secondsRemaining, setSecondsRemaining] = useState(0);

    // --- Global Access Limit (25 times per 24h) ---
    const [accessCount, setAccessCount] = useState(0);
    const [firstAccessTime, setFirstAccessTime] = useState<number | null>(null);
    const [isAccessLimitReached, setIsAccessLimitReached] = useState(false);
    const [accessLockoutSeconds, setAccessLockoutSeconds] = useState(0);

    const checkAccessLimit = useCallback(() => {
        const stored = localStorage.getItem('globalPageAccessData');
        if (stored) {
            const { count, firstTime } = JSON.parse(stored);
            const now = Date.now();
            const dayInMs = 24 * 60 * 60 * 1000;

            if (now - firstTime > dayInMs) {
                // Period expired, reset
                localStorage.removeItem('globalPageAccessData');
                setAccessCount(0);
                setFirstAccessTime(null);
                setIsAccessLimitReached(false);
            } else {
                setAccessCount(count);
                setFirstAccessTime(firstTime);
                if (count >= 25) {
                    setIsAccessLimitReached(true);
                    setAccessLockoutSeconds(Math.ceil((firstTime + dayInMs - now) / 1000));
                } else {
                    setIsAccessLimitReached(false);
                }
            }
        }
    }, []);

    const incrementAccessCount = useCallback(() => {
        const now = Date.now();
        const stored = localStorage.getItem('globalPageAccessData');
        let newData;

        if (stored) {
            const { count, firstTime } = JSON.parse(stored);
            newData = { count: count + 1, firstTime };
        } else {
            newData = { count: 1, firstTime: now };
        }

        localStorage.setItem('globalPageAccessData', JSON.stringify(newData));
        checkAccessLimit();
    }, [checkAccessLimit]);

    useEffect(() => {
        checkAccessLimit();
        const interval = setInterval(checkAccessLimit, 10000); // Check every 10s
        return () => clearInterval(interval);
    }, [checkAccessLimit]);

    useEffect(() => {
        if (isAccessLimitReached && firstAccessTime) {
            const timer = setInterval(() => {
                const now = Date.now();
                const dayInMs = 24 * 60 * 60 * 1000;
                const remaining = Math.ceil((firstAccessTime + dayInMs - now) / 1000);
                if (remaining <= 0) {
                    checkAccessLimit();
                    clearInterval(timer);
                } else {
                    setAccessLockoutSeconds(remaining);
                }
            }, 1000);
            return () => clearInterval(timer);
        }
    }, [isAccessLimitReached, firstAccessTime, checkAccessLimit]);
    // ----------------------------------------------

    const navigate = useNavigate();
    const activeInputRef = useRef<HTMLInputElement>(null);

    // Decrypt on mount
    useEffect(() => {
        const boot = async () => {
            const raw = localStorage.getItem(storageKey);
            if (!raw) {
                setView('setNew');
                setIsInitialSetup(true);
                return;
            }
            try {
                // Load 2FA settings
                const loadSettings = async () => {
                    const twoFactorRaw = localStorage.getItem('twoFactorSettings');
                    if (twoFactorRaw) {
                        try {
                            const parsed = JSON.parse(twoFactorRaw);
                            let appKey = localStorage.getItem('appSecurityKey');

                            // Standardized Fallback Key
                            const DEFAULT_SECURITY_KEY = 'SALES-SYSTEM-SECURE-KEY-V1-2024';

                            // Decrypt appKey if it's encrypted
                            if (appKey) {
                                try {
                                    if (appKey.startsWith(MAGIC_ENC_PREFIX)) {
                                        appKey = await decryptData(appKey);
                                        appKey = JSON.parse(appKey);
                                    }
                                } catch (e) {
                                    console.error("Failed to decrypt appSecurityKey, using default fallback.", e);
                                    appKey = DEFAULT_SECURITY_KEY;
                                }
                            } else {
                                appKey = DEFAULT_SECURITY_KEY;
                            }

                            if (parsed.integritySignature) {
                                const expectedSignature = await generateSignature(parsed, appKey as string);
                                if (expectedSignature === parsed.integritySignature) {
                                    setTwoFactorSettings(parsed);
                                } else {
                                    console.error("2FA Settings Tampering Detected! Security policy enforces mandatory 2FA.");
                                    setError("تنبيه أمني: تم اكتشاف تلاعب في إعدادات الأمان. حرصاً على سلامة بياناتك، يظل التحقق بخطوتين قيد التشغيل.");
                                    // MANDATORY ENFORCEMENT: Load the settings anyway to prevent bypassing 2FA!
                                    setTwoFactorSettings(parsed);
                                }
                            } else {
                                // Migration or non-signed (still vulnerable but loadable for now)
                                setTwoFactorSettings(parsed);
                            }
                        } catch (e) {
                            console.error("Failed to parse twoFactorSettings", e);
                        }
                    }
                };
                await loadSettings();

                if (raw.startsWith(MAGIC_HSH_PREFIX)) {
                    setPasswordHash(raw.slice(MAGIC_HSH_PREFIX.length));
                } else if (raw.startsWith(MAGIC_ENC_PREFIX)) {
                    const decrypted = await decryptData(raw);
                    setPassword(JSON.parse(decrypted));
                } else if (raw.startsWith('{')) {
                    const parsed = JSON.parse(raw);
                    if (parsed && typeof parsed === 'object') {
                        if (parsed.isHashed) {
                            setPasswordHash(parsed.hash);
                        } else if (parsed.isEncrypted) {
                            const decrypted = await decryptData(raw);
                            setPassword(JSON.parse(decrypted));
                        } else {
                            // Very old plain text
                            setPassword(parsed);
                        }
                    }
                } else {
                    // Possible old hash format without prefix if it was just a raw hex string
                    setPasswordHash(raw);
                }
            } catch (e) {
                setPassword(null);
                setPasswordHash(null);
                setView('setNew');
                setIsInitialSetup(true);
            }
        };
        boot();
    }, [storageKey]);

    const handleClear = useCallback(() => {
        setNumberInput('');
        setSelectedColors([]);
        setNewNumberInput('');
        setNewSelectedColors([]);
        setConfirmNumberInput('');
        setConfirmSelectedColors([]);
        setError('');
        activeInputRef.current?.focus();
    }, []);

    const triggerShake = () => {
        setShake(true);
        setTimeout(() => setShake(false), 820);
    };

    // Block DevTools shortcuts and right-click
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (
                e.key === 'F12' ||
                (e.ctrlKey && e.shiftKey && (e.key === 'I' || e.key === 'J' || e.key === 'C')) ||
                (e.ctrlKey && e.key === 'U') ||
                (e.ctrlKey && e.key === 's')
            ) {
                e.preventDefault();
                setError('تم تعطيل أدوات المطور لأسباب أمنية.');
            }
        };

        const handleContextMenu = (e: MouseEvent) => {
            e.preventDefault();
        };

        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('contextmenu', handleContextMenu);

        // Simple DevTools Detection (Performance based)
        // Global Self-Destruct & Reload Logic (DevTools Detection)
        const detect = () => {
            const start = performance.now();
            debugger;
            const end = performance.now();
            if (end - start > 100) {
                localStorage.clear();
                sessionStorage.clear();
                window.location.reload();
                return;
            }

            const threshold = 160;
            if (window.outerWidth - window.innerWidth > threshold || window.outerHeight - window.innerHeight > threshold) {
                localStorage.clear();
                sessionStorage.clear();
                window.location.reload();
            }
        };

        const check = setInterval(detect, 500);
        window.addEventListener('resize', detect);

        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('contextmenu', handleContextMenu);
            window.removeEventListener('resize', detect);
            clearInterval(check);
        };
    }, [handleClear]);

    // Check for existing lockout on mount
    useEffect(() => {
        const lockout = localStorage.getItem('securityLockout');
        if (lockout) {
            const expiry = parseInt(lockout);
            if (expiry > Date.now()) {
                setLockoutUntil(expiry);
                setSecondsRemaining(Math.ceil((expiry - Date.now()) / 1000));
            } else {
                localStorage.removeItem('securityLockout');
            }
        }

        const otpLockout = localStorage.getItem('otpSecurityLockout');
        if (otpLockout) {
            const expiry = parseInt(otpLockout);
            if (expiry > Date.now()) {
                setOtpLockoutUntil(expiry);
                setSecondsOtpRemaining(Math.ceil((expiry - Date.now()) / 1000));
            } else {
                localStorage.removeItem('otpSecurityLockout');
            }
        }

        // Persistent attempt counters
        const savedFailed = localStorage.getItem('securityFailedAttempts');
        if (savedFailed) setFailedAttempts(parseInt(savedFailed));

        const savedOtpFailed = localStorage.getItem('otpFailedAttempts');
        if (savedOtpFailed) setOtpFailedAttempts(parseInt(savedOtpFailed));

        const otpResendCooldown = localStorage.getItem('otpResendCooldown');
        if (otpResendCooldown) {
            const expiry = parseInt(otpResendCooldown);
            if (expiry > Date.now()) {
                setOtpResendCooldownUntil(expiry);
                setSecondsOtpResendRemaining(Math.ceil((expiry - Date.now()) / 1000));
            } else {
                localStorage.removeItem('otpResendCooldown');
            }
        }
    }, []);

    // Lockout timer logic
    useEffect(() => {
        if (lockoutUntil) {
            const timer = setInterval(() => {
                const remaining = Math.ceil((lockoutUntil - Date.now()) / 1000);
                if (remaining <= 0) {
                    setLockoutUntil(null);
                    setSecondsRemaining(0);
                    setFailedAttempts(0);
                    localStorage.removeItem('securityLockout');
                    clearInterval(timer);
                } else {
                    setSecondsRemaining(remaining);
                }
            }, 1000);
            return () => clearInterval(timer);
        }
    }, [lockoutUntil]);

    // OTP Lockout timer logic
    useEffect(() => {
        if (otpLockoutUntil) {
            const timer = setInterval(() => {
                const remaining = Math.ceil((otpLockoutUntil - Date.now()) / 1000);
                if (remaining <= 0) {
                    setOtpLockoutUntil(null);
                    setSecondsOtpRemaining(0);
                    setOtpFailedAttempts(0);
                    localStorage.removeItem('otpSecurityLockout');
                    clearInterval(timer);
                } else {
                    setSecondsOtpRemaining(remaining);
                }
            }, 1000);
            return () => clearInterval(timer);
        }
    }, [otpLockoutUntil]);

    // OTP Resend Cooldown timer logic
    useEffect(() => {
        if (otpResendCooldownUntil) {
            const timer = setInterval(() => {
                const remaining = Math.ceil((otpResendCooldownUntil - Date.now()) / 1000);
                if (remaining <= 0) {
                    setOtpResendCooldownUntil(null);
                    setSecondsOtpResendRemaining(0);
                    localStorage.removeItem('otpResendCooldown');
                    clearInterval(timer);
                } else {
                    setSecondsOtpResendRemaining(remaining);
                }
            }, 1000);
            return () => clearInterval(timer);
        }
    }, [otpResendCooldownUntil]);

    useEffect(() => {
        if (!(view === 'setNew' && isInitialSetup)) {
            activeInputRef.current?.focus();
        }
    }, [view, isInitialSetup]);

    const startVoiceRecognition = (setNumInput: (val: string) => void) => {
        const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        if (!SpeechRecognition) {
            alert("متصفحك لا يدعم التعرف على الصوت.");
            return;
        }

        const recognition = new SpeechRecognition();
        recognition.lang = 'ar-SA';
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;

        recognition.onstart = () => setIsListening(true);
        recognition.onend = () => setIsListening(false);

        recognition.onresult = (event: any) => {
            const transcript = event.results[0][0].transcript.toLowerCase();
            const words = transcript.split(/\s+/);
            let resultDigits = "";

            for (const word of words) {
                if (arabicNumbersMap[word]) {
                    resultDigits += arabicNumbersMap[word];
                } else if (!isNaN(parseInt(word))) {
                    resultDigits += word;
                }
            }

            const cleanDigits = resultDigits.replace(/[^0-9]/g, '').slice(0, 4);
            if (cleanDigits) {
                setNumInput(cleanDigits);
                setError('');
            } else {
                setError('لم نتمكن من التعرف على الأرقام. حاول مرة أخرى.');
            }
        };

        recognition.onerror = () => {
            setIsListening(false);
            setError('خطأ في الاتصال بالميكروفون.');
        };

        recognition.start();
    };

    const handleUnlock = async () => {
        if (lockoutUntil || isAccessLimitReached) return;
        if (!password && !passwordHash) return;

        let isMatch = false;
        const currentInput = JSON.stringify({ numbers: numberInput, colors: selectedColors });

        if (passwordHash) {
            const incomingHash = await hashData(currentInput);
            isMatch = incomingHash === passwordHash;
        } else if (password) {
            isMatch = numberInput === password.numbers && JSON.stringify(selectedColors) === JSON.stringify(password.colors);
            // Migration: Convert to hash on next success
            if (isMatch) {
                const cleanHash = await hashData(currentInput);
                const storedValue = MAGIC_HSH_PREFIX + cleanHash;
                const hashedData = { isHashed: true, hash: cleanHash }; // Keep internal state clean
                window.localStorage.setItem(storageKey, JSON.stringify(hashedData));
                setPasswordHash(cleanHash);
                setPassword(null);
            }
        }

        if (isMatch) {
            setFailedAttempts(0);
            localStorage.removeItem('securityLockout');
            localStorage.removeItem('securityFailedAttempts');

            if (twoFactorSettings.enabled && twoFactorSettings.email && twoFactorSettings.serviceID) {
                await handleSendOTP();
                setView('verifyOTP');
            } else {
                incrementAccessCount(); // Trigger access limit increment
                onUnlockSuccess(currentInput);
            }
        } else {
            const newFailedCount = failedAttempts + 1;
            setFailedAttempts(newFailedCount);
            localStorage.setItem('securityFailedAttempts', newFailedCount.toString());

            if (newFailedCount >= 3) {
                const lockTime = Date.now() + 24 * 60 * 60 * 1000; // 24 hours
                setLockoutUntil(lockTime);
                setSecondsRemaining(24 * 60 * 60);
                localStorage.setItem('securityLockout', lockTime.toString());
                setError('تم حظر المحاولات لمدة 24 ساعة بسبب تكرار الخطأ.');
            } else {
                setError(`الرمز غير صحيح. بقيت ${3 - newFailedCount} محاولات.`);
            }

            triggerShake();
            setTimeout(handleClear, 820);
        }
    };

    const handleVerify = async () => {
        if (lockoutUntil) return;
        if (!password && !passwordHash) return;

        let isMatch = false;
        if (passwordHash) {
            const incomingHash = await hashData(JSON.stringify({ numbers: numberInput, colors: selectedColors }));
            isMatch = incomingHash === passwordHash;
        } else if (password) {
            isMatch = numberInput === password.numbers && JSON.stringify(selectedColors) === JSON.stringify(password.colors);
        }

        if (isMatch) {
            setFailedAttempts(0);
            localStorage.removeItem('securityLockout');
            localStorage.removeItem('securityFailedAttempts');
            setView('setNew');
            handleClear();
        } else {
            const newFailedCount = failedAttempts + 1;
            setFailedAttempts(newFailedCount);
            localStorage.setItem('securityFailedAttempts', newFailedCount.toString());

            if (newFailedCount >= 3) {
                const lockTime = Date.now() + 24 * 60 * 60 * 1000; // 24 hours
                setLockoutUntil(lockTime);
                setSecondsRemaining(24 * 60 * 60);
                localStorage.setItem('securityLockout', lockTime.toString());
                setError('تم حظر المحاولات لمدة 24 ساعة بسبب تكرار الخطأ.');
            } else {
                setError(`الرمز الحالي غير صحيح. بقيت ${3 - newFailedCount} محاولات.`);
            }

            triggerShake();
            setTimeout(handleClear, 820);
        }
    };

    const handleSaveNewPassword = () => {
        if (!newNumberInput.trim() && newSelectedColors.length === 0) {
            setError('الرجاء إدخال رمز (نص أو ألوان).');
            triggerShake();
            return;
        }
        if (newNumberInput !== confirmNumberInput || JSON.stringify(newSelectedColors) !== JSON.stringify(confirmSelectedColors)) {
            setError('الرمزان غير متطابقين.');
            triggerShake();
            return;
        }

        const save = async () => {
            try {
                const newPass = { numbers: newNumberInput, colors: newSelectedColors };
                const cleanHash = await hashData(JSON.stringify(newPass));

                // Store as an object that App.tsx transparency layer understands
                const dataToStore = {
                    isHashed: true,
                    hash: cleanHash
                };

                window.localStorage.setItem(storageKey, JSON.stringify(dataToStore));
                setPasswordHash(cleanHash);
                setPassword(null);

                if (isInitialSetup) {
                    onUnlockSuccess(JSON.stringify(newPass));
                } else {
                    setView('login');
                }
                setIsInitialSetup(false);
                handleClear();
            } catch (e) {
                setError('فشل في حفظ البيانات المشفرة.');
            }
        };
        save();
    };

    const deriveEphemeralKey = async (salt: string, timestamp: number) => {
        const appKey = localStorage.getItem('appSecurityKey') || 'SALES-SYSTEM-SECURE-KEY-V1-2024';
        const baseKey = ("SALES-SYSTEM-FALLBACK-SECRET-2024" + appKey).trim();
        const encoder = new TextEncoder();
        const material = encoder.encode(baseKey + salt + timestamp);
        const hashBuffer = await crypto.subtle.digest('SHA-256', material);
        return hashBuffer;
    };

    const handleSendOTP = async () => {
        if (!twoFactorSettings.email || !twoFactorSettings.serviceID || !twoFactorSettings.templateID || !twoFactorSettings.publicKey) {
            setError('بيانات الإعدادات ناقصة (البريد أو الخدمة). يرجى التحقق من إعدادات 2FA في صفحة إدارة البيانات.');
            return;
        }

        if (otpResendCooldownUntil && Date.now() < otpResendCooldownUntil) {
            return;
        }


        // Use CSPRNG for OTP generation
        const array = new Uint32Array(1);
        crypto.getRandomValues(array);
        const rawOtp = (100000 + (array[0] % 900000)).toString();

        const salt = arrayBufferToBase64(crypto.getRandomValues(new Uint8Array(16)).buffer);
        const timestamp = Date.now();
        const method = Math.random() > 0.5 ? 'sha256' : 'aes';
        const keyBuffer = await deriveEphemeralKey(salt, timestamp);

        let encryptedOtp = '';
        let ivStr = '';

        if (method === 'sha256') {
            const encoder = new TextEncoder();
            const combined = new Uint8Array(keyBuffer.byteLength + encoder.encode(rawOtp).byteLength);
            combined.set(new Uint8Array(keyBuffer), 0);
            combined.set(encoder.encode(rawOtp), keyBuffer.byteLength);
            const digest = await crypto.subtle.digest('SHA-256', combined);
            encryptedOtp = arrayBufferToBase64(digest);
        } else {
            const iv = crypto.getRandomValues(new Uint8Array(12));
            ivStr = arrayBufferToBase64(iv.buffer);
            const key = await crypto.subtle.importKey('raw', keyBuffer, 'AES-GCM', false, ['encrypt']);
            const encrypted = await crypto.subtle.encrypt(
                { name: 'AES-GCM', iv },
                key,
                new TextEncoder().encode(rawOtp)
            );
            encryptedOtp = arrayBufferToBase64(encrypted);
        }

        setOtpMetadata({
            encryptedOtp,
            salt,
            timestamp,
            method,
            iv: ivStr
        });

        setOtpFailedAttempts(0); // Reset attempts when a new OTP is sent
        setOtpSentAt(timestamp);
        setIsSendingOTP(true);
        setError('');

        try {
            const data = {
                service_id: twoFactorSettings.serviceID.trim(),
                template_id: twoFactorSettings.templateID.trim(),
                user_id: twoFactorSettings.publicKey.trim(),
                template_params: {
                    to_email: twoFactorSettings.email.trim(),
                    email: twoFactorSettings.email.trim(),
                    user_email: twoFactorSettings.email.trim(),
                    otp_code: rawOtp,
                    otp: rawOtp,
                    code: rawOtp,
                    app_name: "برنامج إدارة المبيعات",
                    company_name: "برنامج إدارة المبيعات",
                    user_name: "عميلنا العزيز"
                }
            };

            const response = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });

            if (!response.ok) {
                throw new Error(await response.text());
            }

            // Memory Cleanup: The rawOtp variable will go out of scope here.
            // We've already encrypted it and stored the metadata.
        } catch (err: any) {
            console.error("Failed to send OTP:", err);
            const detailedError = err.message || 'Unknown error';
            setError(`فشل إرسال رمز التحقق: ${detailedError}. يرجى التحقق من إعدادات 2FA في صفحة إدارة البيانات.`);
            setOtpMetadata(null); // Cleanup on failure
        } finally {
            setIsSendingOTP(false);
            const cooldownTime = Date.now() + 3 * 60 * 1000; // 3 minutes
            setOtpResendCooldownUntil(cooldownTime);
            setSecondsOtpResendRemaining(180);
            localStorage.setItem('otpResendCooldown', cooldownTime.toString());
        }
    };

    const handleVerifyOTP = async () => {
        if (!otpMetadata) return;
        if (otpLockoutUntil) return;

        // OTP expiry (10 minutes)
        if (otpSentAt && Date.now() - otpSentAt > 10 * 60 * 1000) {
            setError('انتهت صلاحية الرمز. يرجى طلب رمز جديد.');
            triggerShake();
            setOtpMetadata(null);
            return;
        }

        try {
            const keyBuffer = await deriveEphemeralKey(otpMetadata.salt, otpMetadata.timestamp);
            let isMatch = false;

            if (otpMetadata.method === 'sha256') {
                const encoder = new TextEncoder();
                const combined = new Uint8Array(keyBuffer.byteLength + encoder.encode(otpInput).byteLength);
                combined.set(new Uint8Array(keyBuffer), 0);
                combined.set(encoder.encode(otpInput), keyBuffer.byteLength);
                const digest = await crypto.subtle.digest('SHA-256', combined);
                isMatch = arrayBufferToBase64(digest) === otpMetadata.encryptedOtp;
            } else if (otpMetadata.method === 'aes' && otpMetadata.iv) {
                const key = await crypto.subtle.importKey('raw', keyBuffer, 'AES-GCM', false, ['decrypt']);
                try {
                    const decrypted = await crypto.subtle.decrypt(
                        { name: 'AES-GCM', iv: new Uint8Array(base64ToArrayBuffer(otpMetadata.iv)) },
                        key,
                        base64ToArrayBuffer(otpMetadata.encryptedOtp)
                    );
                    const decryptedOtp = new TextDecoder().decode(decrypted);
                    isMatch = decryptedOtp === otpInput;
                } catch (e) {
                    isMatch = false;
                }
            }

            if (isMatch) {
                // Memory Cleanup: Clear metadata immediately
                setOtpMetadata(null);
                setOtpFailedAttempts(0);
                localStorage.removeItem('otpSecurityLockout');
                localStorage.removeItem('otpFailedAttempts');
                incrementAccessCount(); // Trigger access limit increment
                const passwordStr = JSON.stringify({ numbers: numberInput, colors: selectedColors });
                onUnlockSuccess(passwordStr);
            } else {
                const newFailedCount = otpFailedAttempts + 1;
                setOtpFailedAttempts(newFailedCount);
                localStorage.setItem('otpFailedAttempts', newFailedCount.toString());

                if (newFailedCount >= 3) {
                    const lockTime = Date.now() + 24 * 60 * 60 * 1000; // 24 hours
                    setOtpLockoutUntil(lockTime);
                    setSecondsOtpRemaining(24 * 60 * 60);
                    localStorage.setItem('otpSecurityLockout', lockTime.toString());
                    setError('تم حظر المحاولات لمدة 24 ساعة بسبب تكرار الخطأ.');
                    setOtpMetadata(null); // Clear secret metadata on lockout
                } else {
                    setError(`رمز التحقق غير صحيح. بقيت ${3 - newFailedCount} محاولات.`);
                }

                triggerShake();
                setOtpInput('');
            }
        } catch (err) {
            console.error("OTP verification error:", err);
            setError('حدث خطأ أثناء فحص الرمز.');
            setOtpMetadata(null);
        }
    };

    const renderInputSection = (title: string, num: string, setNum: (v: string) => void, cols: string[], setCols: React.Dispatch<React.SetStateAction<string[]>>) => (
        <div className="space-y-4">
            <h3 className="text-lg font-semibold text-slate-300">{title}</h3>
            <div className="flex gap-2">
                <input
                    ref={activeInputRef}
                    type="password"
                    value={num}
                    autoComplete="new-password"
                    inputMode="numeric"
                    disabled={lockoutUntil !== null}
                    onChange={(e) => setNum(e.target.value.replace(/[^0-9]/g, ''))}
                    className="flex-grow p-3 bg-slate-700 border border-slate-600 rounded-lg text-2xl font-mono text-center tracking-widest focus:ring-2 focus:ring-cyan-500 outline-none disabled:opacity-50"
                    placeholder="ادخل الأرقام..."
                />
                <button
                    onClick={() => {
                        setShowVoiceWarning(true);
                        startVoiceRecognition(setNum);
                    }}
                    disabled={lockoutUntil !== null}
                    className={`p-3 rounded-lg transition-all ${isListening ? 'bg-red-500 animate-pulse' : 'bg-slate-700 hover:bg-slate-600'} text-white disabled:opacity-50`}
                    title="قل الرمز صوتياً"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-20a3 3 0 013 3v5a3 3 0 01-3 3 3 3 0 01-3-3V6a3 3 0 013-3z" />
                    </svg>
                </button>
            </div>
            {showVoiceWarning && (
                <p className="text-[10px] text-slate-500 mt-1 leading-tight">
                    تنبيه: يتم معالجة الصوت عبر خوادم خارجية (Google/Apple). لا تستخدم هذه الميزة إذا كنت في بيئة عالية الحساسية.
                </p>
            )}
            <div className="grid grid-cols-4 gap-2">
                {availableColors.map(c => (
                    <button
                        key={c.id}
                        disabled={lockoutUntil !== null}
                        onClick={() => setCols([...cols, c.id])}
                        className={`h-12 rounded-lg ${c.bg} transition-all hover:scale-105 disabled:opacity-20`}
                    />
                ))}
            </div>
            {cols.length > 0 && lockoutUntil === null && (
                <button onClick={() => setCols([])} className="w-full text-sm text-slate-400 hover:text-white underline">مسح الألوان</button>
            )}
        </div>
    );

    const renderDisplay = (num: string, cols: string[]) => (
        <div className="bg-slate-900/50 p-4 rounded-xl mb-6 flex flex-col items-center gap-3">
            <div className="flex flex-wrap justify-center gap-2 max-w-full">
                {num.split('').map((_, i) => (
                    <div key={i} className="w-8 h-8 bg-slate-700 rounded flex items-center justify-center text-xl font-bold text-cyan-400">
                        •
                    </div>
                ))}
                {num.length === 0 && <div className="text-slate-600 italic text-sm">لا يوجد نص</div>}
            </div>
            <div className="flex flex-wrap justify-center gap-2 max-w-full">
                {cols.map((colorId, i) => (
                    <div key={i} className={`w-8 h-2 rounded ${availableColors.find(c => c.id === colorId)?.bg || 'bg-slate-700'}`} />
                ))}
                {cols.length === 0 && <div className="text-slate-600 italic text-sm">لا توجد ألوان</div>}
            </div>
        </div>
    );

    return (
        <div className={`flex justify-center items-center h-full ${shake ? 'animate-shake' : ''}`}>
            <div className="bg-slate-800 p-8 rounded-2xl border border-slate-700 w-full max-w-md shadow-2xl">
                <h1 className="text-2xl font-bold text-cyan-400 mb-6 text-center">{view === 'setNew' ? 'إعداد رمز جديد' : title}</h1>

                {view === 'login' && (
                    <div className="space-y-6">
                        {renderDisplay(numberInput, selectedColors)}
                        {error && <p className="text-red-400 text-sm text-center">{error}</p>}
                        {renderInputSection("أدخل الرمز الحالي", numberInput, setNumberInput, selectedColors, setSelectedColors)}
                        <div className="flex flex-col items-center mt-6">
                            <button
                                onClick={handleUnlock}
                                disabled={(!numberInput && selectedColors.length === 0) || lockoutUntil !== null || isAccessLimitReached}
                                className={`w-full py-4 rounded-xl font-bold text-lg transition-all transform active:scale-95 shadow-lg ${lockoutUntil !== null || isAccessLimitReached
                                    ? 'bg-slate-700 text-slate-500 cursor-not-allowed'
                                    : 'bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white'
                                    }`}
                            >
                                {lockoutUntil !== null
                                    ? `برجاء الانتظار (${formatTime(secondsRemaining)})`
                                    : isAccessLimitReached
                                        ? `تم الوصول للحد اليومي (${Math.floor(accessLockoutSeconds / 3600)}س ${Math.floor((accessLockoutSeconds % 3600) / 60)}د)`
                                        : 'فتح'}
                            </button>
                            <p className="mt-3 text-[11px] text-slate-500 font-medium text-center">
                                {isAccessLimitReached
                                    ? <span className="text-red-400">لقد استنفدت جميع محاولات الدخول المتاحة لهذا اليوم.</span>
                                    : <>متبقي لك <span className="text-cyan-400">{Math.max(0, 25 - accessCount)}</span> محاولات دخول لهذا اليوم</>
                                }
                            </p>
                        </div>
                        <div className="flex gap-2">
                            <button onClick={() => navigate(-1)} className="flex-1 bg-slate-700 py-2 rounded-lg text-white">رجوع</button>
                            <button onClick={() => { setView('verifyCurrent'); handleClear(); }} disabled={lockoutUntil !== null} className="flex-1 bg-amber-600/20 text-amber-400 py-2 rounded-lg text-sm disabled:opacity-20">تغيير الرمز</button>
                        </div>
                    </div>
                )}

                {view === 'verifyCurrent' && (
                    <div className="space-y-6">
                        <p className="text-slate-400 text-center text-sm">أدخل الرمز الحالي أولاً لتتمكن من تغييره</p>
                        {renderDisplay(numberInput, selectedColors)}
                        {renderInputSection("تأكيد الرمز الحالي", numberInput, setNumberInput, selectedColors, setSelectedColors)}
                        <div className="flex flex-col items-center mt-6">
                            <button
                                onClick={handleVerify}
                                disabled={(!numberInput && selectedColors.length === 0) || lockoutUntil !== null || isAccessLimitReached}
                                className={`w-full py-4 rounded-xl font-bold text-lg transition-all transform active:scale-95 shadow-lg ${lockoutUntil !== null || isAccessLimitReached
                                    ? 'bg-slate-700 text-slate-500 cursor-not-allowed'
                                    : 'bg-amber-600 hover:bg-amber-700 text-white'
                                    }`}
                            >
                                {lockoutUntil !== null
                                    ? `برجاء الانتظار (${formatTime(secondsRemaining)})`
                                    : isAccessLimitReached
                                        ? `تم الحد اليومي (${Math.floor(accessLockoutSeconds / 3600)}س ${Math.floor((accessLockoutSeconds % 3600) / 60)}د)`
                                        : 'تحقق'}
                            </button>
                            <p className="mt-3 text-[11px] text-slate-500 font-medium text-center">
                                {isAccessLimitReached
                                    ? <span className="text-red-400">لقد استنفدت جميع محاولات الدخول المتاحة لهذا اليوم.</span>
                                    : <>متبقي لك <span className="text-cyan-400">{Math.max(0, 25 - accessCount)}</span> محاولات دخول لهذا اليوم</>
                                }
                            </p>
                            <button onClick={() => setView('login')} className="mt-4 text-slate-400 hover:text-white underline underline-offset-4">إلغاء</button>
                        </div>
                    </div>
                )}

                {view === 'setNew' && (
                    <div className="space-y-8">
                        {isInitialSetup && (
                            <div className="bg-amber-500/10 border border-amber-500/20 p-4 rounded-xl text-amber-200 text-sm text-center leading-relaxed">
                                <p className="font-bold mb-1 ml-1 text-amber-400 flex items-center justify-center gap-1">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
                                    تنبيه البدء من جديد
                                </p>
                                <p>إذا كنت ترى هذه الشاشة فجأة، فهذا يعني أنه تم مسح بيانات المتصفح. هذا التطبيق يخزن البيانات محلياً فقط؛ لذا فإن البدء برمز جديد يعني البدء بقاعدة بيانات فارغة.</p>
                            </div>
                        )}
                        <div className="space-y-4">
                            {renderDisplay(newNumberInput, newSelectedColors)}
                            {renderInputSection("الرمز الجديد", newNumberInput, setNewNumberInput, newSelectedColors, setNewSelectedColors)}
                        </div>
                        <div className="border-t border-slate-700 pt-6 space-y-4">
                            {renderDisplay(confirmNumberInput, confirmSelectedColors)}
                            {renderInputSection("تأكيد الرمز الجديد", confirmNumberInput, setConfirmNumberInput, confirmSelectedColors, setConfirmSelectedColors)}
                        </div>
                        <button onClick={handleSaveNewPassword} className="w-full bg-green-600 py-3 rounded-xl font-bold text-white hover:bg-green-700">حفظ</button>
                    </div>
                )}

                {view === 'verifyOTP' && (
                    <div className="space-y-6">
                        <div className="text-center">
                            <p className="text-slate-300 mb-2">تم إرسال رمز تحقق مكون من 6 أرقام إلى:</p>
                            <p className="text-cyan-400 font-bold mb-4">{twoFactorSettings.email}</p>
                        </div>

                        {error && <p className="text-red-400 text-sm text-center font-bold bg-red-400/10 p-2 rounded-md border border-red-400/20">{error}</p>}

                        <div className="flex justify-center gap-2">
                            <input
                                autoFocus
                                type="text"
                                maxLength={6}
                                value={otpInput}
                                autoComplete="one-time-code"
                                onChange={(e) => setOtpInput(e.target.value.replace(/[^0-9]/g, ''))}
                                onKeyDown={(e) => e.key === 'Enter' && handleVerifyOTP()}
                                className="w-full p-4 bg-slate-700 border border-slate-600 rounded-xl text-4xl font-mono text-center tracking-[0.5em] focus:ring-2 focus:ring-cyan-500 outline-none"
                                placeholder="000000"
                            />
                        </div>

                        <button
                            onClick={handleVerifyOTP}
                            disabled={otpInput.length !== 6 || isSendingOTP || otpLockoutUntil !== null || isAccessLimitReached}
                            className="w-full py-4 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl font-bold text-lg transition-all transform active:scale-95 disabled:bg-slate-700 disabled:text-slate-500"
                        >
                            {otpLockoutUntil !== null
                                ? `برجاء الانتظار (${formatTime(secondsOtpRemaining)})`
                                : isAccessLimitReached
                                    ? `تم الوصول للحد اليومي (${Math.floor(accessLockoutSeconds / 3600)}س ${Math.floor((accessLockoutSeconds % 3600) / 60)}د)`
                                    : 'تحقق من الرمز'}
                        </button>

                        <div className="flex gap-2">
                            <button
                                onClick={handleSendOTP}
                                disabled={isSendingOTP || otpResendCooldownUntil !== null}
                                className="flex-1 py-2 bg-slate-700 hover:bg-slate-600 text-slate-300 rounded-lg text-sm transition-colors disabled:opacity-50"
                            >
                                {isSendingOTP ? 'جاري الإرسال...' : otpResendCooldownUntil !== null ? `إعادة الإرسال بعد ${formatTime(secondsOtpResendRemaining)}` : 'إعادة إرسال الرمز'}
                            </button>
                            <button
                                onClick={() => { setView('login'); setOtpInput(''); setError(''); setOtpMetadata(null); }}
                                className="flex-1 py-2 bg-red-900/40 hover:bg-red-900/60 text-red-300 rounded-lg text-sm transition-colors"
                            >
                                إلغاء
                            </button>
                        </div>
                    </div>
                )}
            </div>
            <style>{`
                @keyframes shake { 10%, 90% { transform: translate3d(-1px, 0, 0); } 20%, 80% { transform: translate3d(2px, 0, 0); } 30%, 50%, 70% { transform: translate3d(-4px, 0, 0); } 40%, 60% { transform: translate3d(4px, 0, 0); } }
                .animate-shake { animation: shake 0.8s both; }
            `}</style>
        </div>
    );
};

export default SecurityLock;
