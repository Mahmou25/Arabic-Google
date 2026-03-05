
import React from 'react';
import SecurityLock from './SecurityLock';

const TreasuryLock: React.FC<{ onUnlockSuccess: (password: string) => void }> = ({ onUnlockSuccess }) => {
    return (
        <SecurityLock
            title="الخزنة مقفلة"
            storageKey="treasuryPassword"
            onUnlockSuccess={onUnlockSuccess}
        />
    );
};

export default TreasuryLock;
