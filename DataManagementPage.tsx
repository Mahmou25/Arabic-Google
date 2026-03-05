import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Product, Expense, Invoice, DebtLogEntry, ManualTransaction, SoundSettings, CartonsToOrderState, AutoDownloadBackupConfig } from './types';
import { Modal } from './App';
import {
    MAGIC_ENC_PREFIX,
    LEGACY_ENCRYPTION_KEY,
    encryptData,
    decryptData,
    hashString,
    generateSignature
} from './cryptoUtils';

const EyeIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
    </svg>
);

const EyeSlashIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
    </svg>
);


const prepareBackupData = async (data: any, appSecurityKey: string) => {
    const backupData = {
        ...data,
        appSecurityKey: await hashString(appSecurityKey),
        timestamp: new Date().toISOString(),
        version: '1.1'
    };

    // Use appSecurityKey for signature if available, otherwise fallback
    backupData.integritySignature = await generateSignature(backupData, appSecurityKey || LEGACY_ENCRYPTION_KEY);
    return backupData;
};


interface DataManagementPageProps {
    products: Product[];
    expenses: Expense[];
    invoices: Invoice[];
    debtLog: DebtLogEntry[];
    manualTransactions: ManualTransaction[];
    soundSettings: SoundSettings;
    cartonsToOrder: CartonsToOrderState;
    autoDownloadBackupConfig: AutoDownloadBackupConfig;
    appSecurityKey: string;
    setAppSecurityKey: (key: string) => void;
    setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
    setExpenses: React.Dispatch<React.SetStateAction<Expense[]>>;
    setInvoices: React.Dispatch<React.SetStateAction<Invoice[]>>;
    setDebtLog: React.Dispatch<React.SetStateAction<DebtLogEntry[]>>;
    setManualTransactions: React.Dispatch<React.SetStateAction<ManualTransaction[]>>;
    setSoundSettings: React.Dispatch<React.SetStateAction<SoundSettings>>;
    setCartonsToOrder: React.Dispatch<React.SetStateAction<CartonsToOrderState>>;
    setAutoDownloadBackupConfig: React.Dispatch<React.SetStateAction<AutoDownloadBackupConfig>>;
    setToastMessage: (message: string) => void;
    securityAccessCounter?: number;
    incrementSecurityCounter?: (page: 'inventory' | 'treasury' | 'dataManagement', isManual?: boolean) => void;
    resetSecurityCounters?: () => void;
}

const DataManagementPage: React.FC<DataManagementPageProps> = ({
    products, expenses, invoices, debtLog, manualTransactions,
    soundSettings, cartonsToOrder, autoDownloadBackupConfig,
    appSecurityKey, setAppSecurityKey,
    setProducts, setExpenses, setInvoices, setDebtLog, setManualTransactions,
    setSoundSettings, setCartonsToOrder, setAutoDownloadBackupConfig,
    setToastMessage,
    securityAccessCounter,
    incrementSecurityCounter,
    resetSecurityCounters
}) => {
    const navigate = useNavigate();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [exportPassword, setExportPassword] = useState('');
    const [decryptionModalState, setDecryptionModalState] = useState<{ isOpen: boolean; fileContent: string | null }>({ isOpen: false, fileContent: null });
    const decryptionPasswordRef = useRef<HTMLInputElement>(null);
    const [autoDownloadPassword, setAutoDownloadPassword] = useState(autoDownloadBackupConfig.encryptionPassword || '');
    const [showSecurityKey, setShowSecurityKey] = useState(false);

    // Local buffer for appSecurityKey to prevent race conditions during typing
    const [localSecurityKey, setLocalSecurityKey] = useState(appSecurityKey);

    useEffect(() => {
        if (incrementSecurityCounter) {
            incrementSecurityCounter('dataManagement', false); // isManual = false (access)
        }
    }, [incrementSecurityCounter]);

    // Sync local state if the parent state changes (e.g., from another tab)
    useEffect(() => {
        setLocalSecurityKey(appSecurityKey);
    }, [appSecurityKey]);

    // 2FA Settings State
    const [twoFactorSettings, setTwoFactorSettings] = useState<{
        enabled: boolean;
        email: string;
        serviceID: string;
        templateID: string;
        publicKey: string;
    }>({
        enabled: false,
        email: '',
        serviceID: '',
        templateID: '',
        publicKey: ''
    });

    useEffect(() => {
        const raw = localStorage.getItem('twoFactorSettings');
        if (raw) {
            try {
                setTwoFactorSettings(JSON.parse(raw));
            } catch (e) {
                console.error("Failed to parse twoFactorSettings", e);
            }
        }
    }, []);

    const handleSaveTwoFactorSettings = async () => {
        const trimmedSettings = {
            ...twoFactorSettings,
            email: twoFactorSettings.email.trim(),
            serviceID: twoFactorSettings.serviceID.trim(),
            templateID: twoFactorSettings.templateID.trim(),
            publicKey: twoFactorSettings.publicKey.trim()
        };

        // Standardized Fallback Key (Synced with SecurityLock)
        const effectiveSecurityKey = appSecurityKey?.trim() || 'SALES-SYSTEM-SECURE-KEY-V1-2024';

        const signature = await generateSignature(trimmedSettings, effectiveSecurityKey);
        const signedSettings = { ...trimmedSettings, integritySignature: signature };
        setTwoFactorSettings(trimmedSettings);
        localStorage.setItem('twoFactorSettings', JSON.stringify(signedSettings));
        if (incrementSecurityCounter) incrementSecurityCounter('dataManagement', true);
        setToastMessage("تم حفظ إعدادات التحقق بخطوتين (2FA) بنجاح.");
    };

    const handleTestTwoFactorEmail = async () => {
        if (!twoFactorSettings.email || !twoFactorSettings.serviceID || !twoFactorSettings.templateID || !twoFactorSettings.publicKey) {
            setToastMessage("يرجى إكمال جميع الحقول وحفظها قبل الاختبار.");
            return;
        }

        setToastMessage("جاري إرسال بريد اختبار...");
        try {
            const data = {
                service_id: twoFactorSettings.serviceID.trim(),
                template_id: twoFactorSettings.templateID.trim(),
                user_id: twoFactorSettings.publicKey.trim(),
                template_params: {
                    to_email: twoFactorSettings.email.trim(), // Primary
                    email: twoFactorSettings.email.trim(),    // Fallback
                    user_email: twoFactorSettings.email.trim(),
                    otp_code: '123456',
                    otp: '123456',
                    code: '123456',
                    app_name: "برنامج المبيعات (اختبار)",
                    company_name: "برنامج المبيعات (اختبار)",
                    user_name: "تجربة"
                }
            };

            const response = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });

            const result = await response.text();
            if (response.ok) {
                setToastMessage("تم إرسال بريد الاختبار بنجاح! تفقد بريدك.");
            } else {
                setToastMessage(`فشل الاختبار: ${result}`);
            }
        } catch (err: any) {
            setToastMessage(`خطأ في الاتصال: ${err.message}`);
        }
    };

    useEffect(() => {
        setAutoDownloadPassword(autoDownloadBackupConfig.encryptionPassword || '');
    }, [autoDownloadBackupConfig.encryptionPassword]);

    // Function to trigger an immediate auto-download backup
    const triggerImmediateAutoDownload = useCallback(async () => {
        if (!autoDownloadBackupConfig.isEnabled) {
            setToastMessage("النسخ الاحتياطي التلقائي للتنزيل غير مفعل.");
            return;
        }
        if (!autoDownloadBackupConfig.encryptionPassword) {
            setToastMessage("يرجى تعيين كلمة مرور للنسخ الاحتياطي التلقائي قبل التنزيل.");
            return;
        }

        const now = new Date();
        try {
            const dataToBackup = {
                products, expenses, invoices, debtLog, manualTransactions,
                soundSettings, cartonsToOrder, autoDownloadBackupConfig
            };

            const backupData = await prepareBackupData(dataToBackup, appSecurityKey);
            let jsonString = JSON.stringify(backupData, null, 2);
            jsonString = await encryptData(jsonString);

            const blob = new Blob([jsonString], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            const date = now.toISOString().split('T')[0];
            link.download = `auto-backup-${date}-encrypted.json`;
            link.click();
            URL.revokeObjectURL(url);

            setAutoDownloadBackupConfig(prev => ({ ...prev, lastDownloadTimestamp: now.toISOString() }));
            setToastMessage(`تم تنزيل نسخة احتياطية مشفرة بنجاح (${date}).`);
        } catch (error) {
            setToastMessage("فشل تشفير النسخة الاحتياطية. لن يتم تنزيلها.");
            console.error("Auto-backup failed:", error);
        }
    }, [autoDownloadBackupConfig, products, expenses, invoices, debtLog, manualTransactions, soundSettings, cartonsToOrder, appSecurityKey, setAutoDownloadBackupConfig, setToastMessage]);


    const handleExport = async () => {
        try {
            const dataToBackup = {
                products, expenses, invoices, debtLog, manualTransactions,
                soundSettings, cartonsToOrder, autoDownloadBackupConfig
            };

            const backupData = await prepareBackupData(dataToBackup, appSecurityKey);
            let jsonString = JSON.stringify(backupData, null, 2);

            if (exportPassword) {
                jsonString = await encryptData(jsonString);
                setToastMessage("يتم تشفير البيانات وتصديرها...");
            }

            const blob = new Blob([jsonString], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            const date = new Date().toISOString().split('T')[0];
            link.download = `backup-${date}${exportPassword ? '-encrypted' : ''}.json`;
            link.click();
            URL.revokeObjectURL(url);

            setToastMessage(exportPassword ? "تم تصدير البيانات المشفرة بنجاح." : "تم تصدير البيانات بنجاح.");
            if (incrementSecurityCounter) incrementSecurityCounter('dataManagement', true);
            setExportPassword('');
        } catch (error) {
            setToastMessage("فشل تصدير البيانات.");
            console.error("Export failed:", error);
        }
    };

    const handleImportClick = () => {
        fileInputRef.current?.click();
    };

    const processImportData = async (data: any) => {
        if (!data.products || !Array.isArray(data.products)) {
            throw new Error("ملف البيانات غير صالح أو لا يحتوي على قسم المنتجات.");
        }

        const currentKeyHash = await hashString(appSecurityKey);
        // Master Security Key Validation (Strict Mandatory Check using Hashed key)
        if (!data.appSecurityKey || data.appSecurityKey !== currentKeyHash) {
            throw new Error("مفتاح الأمان في ملف النسخة الاحتياطية مفقود أو لا يتطابق مع مفتاح الأمان الحالي للبرنامج. لا يمكن الاستيراد.");
        }

        // Integrity Signature Verification
        // Try with current appSecurityKey first, fallback to legacy for older backups
        const signatureWithAppKey = await generateSignature(data, appSecurityKey);
        const signatureWithLegacyKey = await generateSignature(data, LEGACY_ENCRYPTION_KEY);

        if (data.integritySignature !== signatureWithAppKey && data.integritySignature !== signatureWithLegacyKey) {
            throw new Error("فشل التحقق من سلامة البيانات (Integrity Signature). يبدو أن الملف قد تم تعديله يدوياً أو أنه تالف.");
        }

        setProducts(data.products);
        setExpenses(data.expenses && Array.isArray(data.expenses) ? data.expenses : []);
        setInvoices(data.invoices && Array.isArray(data.invoices) ? data.invoices : []);
        setDebtLog(data.debtLog && Array.isArray(data.debtLog) ? data.debtLog : []);
        setManualTransactions(data.manualTransactions && Array.isArray(data.manualTransactions) ? data.manualTransactions : []);

        // Passwords are no longer imported from backups to maintain current security settings.

        if (data.soundSettings) {
            setSoundSettings(data.soundSettings);
        }
        if (data.cartonsToOrder) {
            setCartonsToOrder(data.cartonsToOrder);
        }
        if (data.autoDownloadBackupConfig) {
            // Decrypt the backup password if it exists
            const decryptedBackupConfig = { ...data.autoDownloadBackupConfig };
            if (decryptedBackupConfig.encryptionPassword && typeof decryptedBackupConfig.encryptionPassword === 'string' && (decryptedBackupConfig.encryptionPassword.startsWith(MAGIC_ENC_PREFIX) || decryptedBackupConfig.encryptionPassword.startsWith('{'))) {
                try {
                    decryptedBackupConfig.encryptionPassword = await decryptData(decryptedBackupConfig.encryptionPassword);
                } catch (e) {
                    console.error("Failed to decrypt backup password", e);
                    decryptedBackupConfig.encryptionPassword = undefined;
                }
            }
            setAutoDownloadBackupConfig(decryptedBackupConfig);
        }

        if (resetSecurityCounters) resetSecurityCounters();
        if (incrementSecurityCounter) incrementSecurityCounter('dataManagement', true);
        setToastMessage("تم استيراد البيانات بنجاح!");

        // Redirect to sales page
        navigate('/');
    };


    const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const text = e.target?.result;
                if (typeof text !== 'string') throw new Error("File content is not readable");

                // Check for new encryption format (ENC: prefix)
                if (text.trim().startsWith(MAGIC_ENC_PREFIX)) {
                    setDecryptionModalState({ isOpen: true, fileContent: text.trim() });
                    return;
                }

                // Attempt to parse as JSON
                let data;
                try {
                    data = JSON.parse(text);
                } catch (e) {
                    throw new Error("الملف غير صالح أو ليس بتنسيق JSON.");
                }

                // Check for old JSON encryption format
                if (data.ciphertext) {
                    setDecryptionModalState({ isOpen: true, fileContent: text });
                } else {
                    await processImportData(data);
                }

            } catch (error) {
                console.error("Failed to import data:", error);
                const errorMessage = error instanceof Error ? error.message : "حدث خطأ أثناء استيراد الملف.";
                setToastMessage(`فشل الاستيراد: ${errorMessage}`);
            }
        };
        reader.readAsText(file);
        event.target.value = '';
    };

    const handleDecryptAndImport = async (e: React.FormEvent) => {
        e.preventDefault();
        const password = decryptionPasswordRef.current?.value;
        if (!password || !decryptionModalState.fileContent) return;

        try {
            const decryptedJson = await decryptData(decryptionModalState.fileContent, password);
            const data = JSON.parse(decryptedJson);
            await processImportData(data);
            setDecryptionModalState({ isOpen: false, fileContent: null });
        } catch (error) {
            console.error("Decryption failed:", error);
            setToastMessage("فشل فك التشفير. قد تكون كلمة المرور غير صحيحة.");
        }
    };

    const handleToggleAutoDownloadBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
        setAutoDownloadBackupConfig(prev => ({ ...prev, isEnabled: e.target.checked }));
        setToastMessage(e.target.checked ? "تم تفعيل النسخ الاحتياطي التلقائي للتنزيل." : "تم إيقاف النسخ الاحتياطي التلقائي للتنزيل.");
    };

    const handleSaveAutoDownloadConfig = () => {
        setAutoDownloadBackupConfig(prev => ({ ...prev, encryptionPassword: autoDownloadPassword.trim() || undefined }));
        if (incrementSecurityCounter) incrementSecurityCounter('dataManagement', true);
        setToastMessage("تم حفظ إعدادات النسخ الاحتياطي التلقائي للتنزيل.");
    };

    const getNextDownloadTime = () => {
        if (!autoDownloadBackupConfig.isEnabled || !autoDownloadBackupConfig.lastDownloadTimestamp) return null;
        const lastDownloadDate = new Date(autoDownloadBackupConfig.lastDownloadTimestamp);
        const nextDownloadDate = new Date(lastDownloadDate.getTime() + 2 * 60 * 60 * 1000); // 2 hours
        return nextDownloadDate.toLocaleString('ar-EG');
    };


    return (
        <div className="space-y-10">
            <div className="flex items-center gap-4">
                <h1 className="text-3xl font-bold text-cyan-400">إدارة البيانات والنسخ الاحتياطي</h1>
                {securityAccessCounter !== undefined && (
                    <div className="bg-red-900/40 border border-red-500/50 px-3 py-1 rounded-full flex items-center gap-2" title="عدد مرات الوصول والتعديل">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-red-400" viewBox="0 0 20 20" fill="currentColor">
                            <path fillRule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 006 0z" clipRule="evenodd" />
                        </svg>
                        <span className="text-xs font-bold text-red-200">الوصول الأمني: {securityAccessCounter}</span>
                    </div>
                )}
            </div>

            {/* Master Security Key Section */}
            <div className="bg-red-900/20 border border-red-500/50 rounded-lg p-6 space-y-4">
                <div className="flex items-center gap-3 text-red-400">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                    </svg>
                    <h2 className="text-2xl font-bold">مفتاح الأمان الرئيسي (Master Security Key)</h2>
                </div>
                <p className="text-slate-300 text-sm">
                    هذا المفتاح هو "البصمة" الخاصة بنسختك من البرنامج. لن يتم استيراد أي نسخة احتياطية إلا إذا كان المفتاح الموجود داخل الملف يتطابق مع المفتاح المكتوب هنا.
                    <span className="text-red-400 font-bold block mt-1">هام: احتفظ بهذا المفتاح في مكان آمن، ستحتاجه لاستعادة بياناتك على أي جهاز جديد.</span>
                </p>
                <div className="flex flex-col sm:flex-row gap-4">
                    <div className="relative flex-grow">
                        <input
                            type={showSecurityKey ? "text" : "password"}
                            placeholder="أدخل مفتاح الأمان الرئيسي هنا (مثلاً: MY-STORE-2024)"
                            value={localSecurityKey}
                            onChange={(e) => setLocalSecurityKey(e.target.value)}
                            onBlur={() => {
                                setAppSecurityKey(localSecurityKey);
                                if (incrementSecurityCounter) incrementSecurityCounter('dataManagement', true);
                            }}
                            className="w-full p-3 bg-slate-900 border border-red-500/30 rounded-md text-red-400 font-mono focus:ring-2 focus:ring-red-500 focus:outline-none pl-12"
                        />
                        <button
                            type="button"
                            onClick={() => setShowSecurityKey(!showSecurityKey)}
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors"
                            title={showSecurityKey ? "إخفاء المفتاح" : "إظهار المفتاح"}
                        >
                            {showSecurityKey ? <EyeSlashIcon /> : <EyeIcon />}
                        </button>
                    </div>
                </div>
            </div>

            <div className="bg-slate-800 rounded-lg shadow-lg p-6 space-y-6">
                <h2 className="text-2xl font-bold text-cyan-300 mb-4">الملف والنسخ الاحتياطي</h2>
                <div>
                    <h3 className="text-xl font-semibold mb-2">تصدير البيانات (يدوي)</h3>
                    <p className="text-slate-400 mb-4">
                        احفظ نسخة احتياطية شاملة من بيانات البرنامج بالكامل. يمكنك اختيارياً حماية النسخة بكلمة مرور لتشفيرها.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-4">
                        <input
                            type="password"
                            placeholder="كلمة مرور التشفير (اختياري)"
                            value={exportPassword}
                            onChange={(e) => setExportPassword(e.target.value)}
                            className="flex-grow p-2 bg-slate-700 border border-slate-600 rounded-md focus:ring-2 focus:ring-cyan-500 focus:outline-none"
                        />
                        <button onClick={handleExport} className="bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-4 rounded-md transition-colors whitespace-nowrap">
                            تصدير البيانات
                        </button>
                    </div>
                </div>
                <div className="border-t border-slate-700"></div>
                <div>
                    <h3 className="text-xl font-semibold mb-2">استيراد البيانات (يدوي)</h3>
                    <p className="text-slate-400 mb-4">
                        استرجع بياناتك من ملف نسخ احتياطي. سيؤدي هذا إلى استبدال جميع البيانات الحالية. إذا كان الملف مشفراً، سيتم سؤالك عن كلمة المرور.
                    </p>
                    <button onClick={handleImportClick} className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-md transition-colors">
                        استيراد البيانات
                    </button>
                    <input type="file" accept=".json" ref={fileInputRef} onChange={handleFileChange} className="hidden" />
                </div>

                <div className="border-t-2 border-cyan-700/50 pt-6"></div>

                <div>
                    <h3 className="text-xl font-semibold mb-2">النسخ الاحتياطي التلقائي لجهاز الكمبيوتر</h3>
                    <p className="text-slate-400 mb-4 text-sm bg-slate-700/50 p-3 rounded-md">
                        عند تفعيل هذه الميزة، سيقوم التطبيق بتنزيل نسخة احتياطية مشفرة تلقائياً إلى جهاز الكمبيوتر الخاص بك كل ساعتين.
                    </p>
                    <div className="space-y-4 mt-6">
                        <div className="flex items-center">
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input type="checkbox" checked={autoDownloadBackupConfig.isEnabled} onChange={handleToggleAutoDownloadBackup} className="sr-only peer" />
                                <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-cyan-800 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cyan-600"></div>
                                <span className="mr-3 text-sm font-medium text-slate-300">تفعيل النسخ الاحتياطي التلقائي للتنزيل (كل ساعتين)</span>
                            </label>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-4 items-center">
                            <input
                                type="password"
                                placeholder="كلمة مرور التشفير الثابتة"
                                value={autoDownloadPassword}
                                onChange={(e) => setAutoDownloadPassword(e.target.value)}
                                className="flex-grow w-full p-2 bg-slate-700 border border-slate-600 rounded-md focus:ring-2 focus:ring-cyan-500 focus:outline-none"
                            />
                            <button onClick={handleSaveAutoDownloadConfig} className="w-full sm:w-auto bg-slate-600 hover:bg-slate-500 text-white font-bold py-2 px-4 rounded-md transition-colors">حفظ الإعدادات</button>
                        </div>
                        <div className="bg-slate-900/50 p-4 rounded-lg text-sm space-y-2">
                            <p><strong>الحالة:</strong> {autoDownloadBackupConfig.isEnabled ? <span className="text-green-400">مفعل</span> : <span className="text-red-400">معطل</span>}</p>
                            <p><strong>آخر تنزيل تلقائي:</strong> {autoDownloadBackupConfig.lastDownloadTimestamp ? new Date(autoDownloadBackupConfig.lastDownloadTimestamp).toLocaleString('ar-EG') : 'لم يتم بعد'}</p>
                            <p><strong>التنزيل القادم مجدول في:</strong> {getNextDownloadTime() || 'N/A'}</p>
                        </div>
                        <button onClick={triggerImmediateAutoDownload} disabled={!autoDownloadBackupConfig.isEnabled || !autoDownloadBackupConfig.encryptionPassword} className="w-full sm:w-auto bg-amber-600 hover:bg-amber-700 text-white font-bold py-2 px-4 rounded-md transition-colors disabled:bg-slate-600 disabled:cursor-not-allowed">
                            اختبار التنزيل الآن
                        </button>
                    </div>
                </div>
            </div>

            {/* 2FA Security Settings Section */}
            <div className="bg-slate-800 rounded-lg shadow-lg p-6 space-y-6 border border-cyan-500/20">
                <div className="flex items-center gap-3 text-cyan-400">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                    </svg>
                    <h2 className="text-2xl font-bold">إعدادات التحقق بخطوتين (2FA) عبر البريد</h2>
                </div>

                <p className="text-slate-400 text-sm">
                    عند تفعيل هذه الميزة، سيُطلب منك إدخال رمز مكون من 6 أرقام يتم إرساله إلى بريدك الإلكتروني بعد إدخال الرمز الرئيسي الصحيح.
                    <br />
                    <span className="text-amber-400">ملاحظة: تحتاج إلى حساب في <strong>EmailJS</strong> لإرسال الأكواد.</span>
                </p>

                <div className="space-y-4">
                    <div className="flex items-center">
                        <label className="relative inline-flex items-center cursor-pointer">
                            <input
                                type="checkbox"
                                checked={twoFactorSettings.enabled}
                                onChange={(e) => setTwoFactorSettings(prev => ({ ...prev, enabled: e.target.checked }))}
                                className="sr-only peer"
                            />
                            <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-cyan-800 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cyan-600"></div>
                            <span className="mr-3 text-sm font-bold text-slate-300">تفعيل حماية 2FA</span>
                        </label>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-slate-400 mb-1">البريد الإلكتروني للتحقق (Google)</label>
                            <input
                                type="email"
                                placeholder="example@gmail.com"
                                value={twoFactorSettings.email}
                                onChange={(e) => setTwoFactorSettings(prev => ({ ...prev, email: e.target.value }))}
                                className="w-full p-2 bg-slate-700 border border-slate-600 rounded-md focus:ring-2 focus:ring-cyan-500 focus:outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-400 mb-1">EmailJS Public Key</label>
                            <input
                                type="text"
                                placeholder="Public Key"
                                value={twoFactorSettings.publicKey}
                                onChange={(e) => setTwoFactorSettings(prev => ({ ...prev, publicKey: e.target.value }))}
                                className="w-full p-2 bg-slate-700 border border-slate-600 rounded-md focus:ring-2 focus:ring-cyan-500 focus:outline-none text-sm font-mono"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-400 mb-1">EmailJS Service ID</label>
                            <input
                                type="text"
                                placeholder="Service ID"
                                value={twoFactorSettings.serviceID}
                                onChange={(e) => setTwoFactorSettings(prev => ({ ...prev, serviceID: e.target.value }))}
                                className="w-full p-2 bg-slate-700 border border-slate-600 rounded-md focus:ring-2 focus:ring-cyan-500 focus:outline-none text-sm font-mono"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-400 mb-1">EmailJS Template ID</label>
                            <input
                                type="text"
                                placeholder="Template ID"
                                value={twoFactorSettings.templateID}
                                onChange={(e) => setTwoFactorSettings(prev => ({ ...prev, templateID: e.target.value }))}
                                className="w-full p-2 bg-slate-700 border border-slate-600 rounded-md focus:ring-2 focus:ring-cyan-500 focus:outline-none text-sm font-mono"
                            />
                        </div>
                    </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-4">
                    <button
                        onClick={handleSaveTwoFactorSettings}
                        className="flex-1 bg-cyan-600 hover:bg-cyan-700 text-white font-bold py-3 px-4 rounded-md transition-all shadow-lg active:scale-95"
                    >
                        حفظ إعدادات 2FA
                    </button>
                    <button
                        onClick={handleTestTwoFactorEmail}
                        className="flex-1 bg-slate-700 hover:bg-slate-600 text-slate-300 font-bold py-3 px-4 rounded-md transition-all border border-slate-600 active:scale-95"
                    >
                        إرسال بريد تجريبي (Test)
                    </button>
                </div>

                <Modal isOpen={decryptionModalState.isOpen} onClose={() => setDecryptionModalState({ isOpen: false, fileContent: null })} title="مطلوب فك تشفير الملف">
                    <form onSubmit={handleDecryptAndImport} className="space-y-4">
                        <p className="text-slate-300">هذا الملف محمي بكلمة مرور. يرجى إدخالها لفك التشفير والاستيراد.</p>
                        <input
                            ref={decryptionPasswordRef}
                            type="password"
                            placeholder="كلمة مرور فك التشفير"
                            required
                            autoFocus
                            className="w-full p-2 bg-slate-700 border border-slate-600 rounded-md focus:ring-2 focus:ring-cyan-500 focus:outline-none"
                        />
                        <button type="submit" className="w-full bg-cyan-600 hover:bg-cyan-700 text-white font-bold py-2 px-4 rounded-md transition-colors">
                            فك التشفير والاستيراد
                        </button>
                    </form>
                </Modal>
            </div>
        </div>
    );
};

export default DataManagementPage;
