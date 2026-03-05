
export const MAGIC_ENC_PREFIX = 'ENC:';

export const arrayBufferToBase64 = (buffer: ArrayBuffer): string => {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    bytes.forEach((byte) => binary += String.fromCharCode(byte));
    return window.btoa(binary);
};

export const base64ToArrayBuffer = (base64: string): ArrayBuffer => {
    const binary_string = window.atob(base64);
    const len = binary_string.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binary_string.charCodeAt(i);
    }
    return bytes.buffer;
};

export const getCryptoKey = async (password: string, salt: Uint8Array) => {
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

export const hashString = async (str: string) => {
    const encoder = new TextEncoder();
    const data = encoder.encode(str);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
};

export const generateSignature = async (data: any, masterKey: string) => {
    const encoder = new TextEncoder();
    // Exclude the signature itself from the signing process
    const { integritySignature, ...signingData } = data;

    // Deterministic stringification: sort object keys recursively
    const sortObject = (obj: any): any => {
        if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) return obj;
        return Object.keys(obj).sort().reduce((acc: any, key) => {
            acc[key] = sortObject(obj[key]);
            return acc;
        }, {});
    };

    const sortedData = sortObject(signingData);
    const dataString = JSON.stringify(sortedData);
    const keyBuffer = encoder.encode(masterKey);
    const dataBuffer = encoder.encode(dataString);

    const combinedBuffer = new Uint8Array(keyBuffer.length + dataBuffer.length);
    combinedBuffer.set(keyBuffer);
    combinedBuffer.set(dataBuffer, keyBuffer.length);

    const hashBuffer = await crypto.subtle.digest('SHA-256', combinedBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
};

export const getInternalCryptoKey = async () => {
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

export const getInternalKey = () => atob('U0FMRVMtU1lTVEVNLVNFQ1VSRS1LRVktVjEtMjAyNC1GVUxMLUFFUw==');
/** @deprecated Hardcoded key. Use only for legacy data migration. */
export const LEGACY_ENCRYPTION_KEY = getInternalKey();

