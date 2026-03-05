
import React from 'react';
import SecurityLock from './SecurityLock';

const DataManagementLock: React.FC<{ onUnlockSuccess: (password: string) => void }> = ({ onUnlockSuccess }) => {
    return (
        <SecurityLock
            title="إدارة البيانات مقفلة"
            storageKey="dataManagementPassword"
            onUnlockSuccess={onUnlockSuccess}
        />
    );
};

export default DataManagementLock;
