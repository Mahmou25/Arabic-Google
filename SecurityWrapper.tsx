import React, { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import SecurityLock from './SecurityLock';

interface SecurityWrapperProps {
    children: React.ReactNode;
}

const SecurityWrapper: React.FC<SecurityWrapperProps> = ({ children }) => {
    const location = useLocation();
    // Use a more complex state to make simple console bypasses harder
    const [accessCode, setAccessCode] = useState<string | null>(null);
    const sessionToken = useRef(Math.random().toString(36).substring(7));

    const protectedPaths = ['/inventory', '/inventory-count', '/low-stock', '/treasury', '/settings'];
    const isProtected = protectedPaths.some(path => location.pathname.startsWith(path));

    // Reset lock on every navigation change
    useEffect(() => {
        setAccessCode(null);
    }, [location.pathname]);

    const handleUnlock = () => {
        // Tie the "unlocked" state to our internal session token
        setAccessCode(sessionToken.current);
    };

    if (isProtected && accessCode !== sessionToken.current) {
        return (
            <div className="h-full w-full bg-slate-900">
                <SecurityLock
                    title="الرجاء إدخال رمز التحقق للمتابعة"
                    storageKey="appSecurityKey"
                    onUnlockSuccess={handleUnlock}
                />
            </div>
        );
    }

    return <>{children}</>;
};

export default SecurityWrapper;
