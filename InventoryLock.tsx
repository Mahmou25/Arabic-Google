
import React from 'react';
import SecurityLock from './SecurityLock';

const InventoryLock: React.FC<{ onUnlockSuccess: (password: string) => void }> = ({ onUnlockSuccess }) => {
    return (
        <SecurityLock
            title="المخازن مقفلة"
            storageKey="inventoryPassword"
            onUnlockSuccess={onUnlockSuccess}
        />
    );
};

export default InventoryLock;
