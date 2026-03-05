
export interface Product {
  id: string;
  name: string;
  barcode?: string;
  category: string;
  price: number;
  costPrice?: number;
  quantity: number;
  minQuantity?: number;
  trackingMethod?: 'quantity' | 'value' | 'weight' | 'none';
  pricePerCarton?: number;
  boxesPerCarton?: number;
  piecesPerBox?: number;
  boxesPerProduct?: number;
  boxSalePrice?: number;
  extraBarcodes?: string[];
  valuePricingRules?: { deductAmount: number; sellPrice: number; barcode?: string }[];
  productionDate?: string; // ISO date string (YYYY-MM-DD)
  expiryDuration?: string;
  expiryDate?: string; // Calculated ISO date string (YYYY-MM-DD)
}

export interface Expense {
  id: string;
  description: string;
  amount: number;
  date: string;
}

export interface InvoiceItem {
  productId: string;
  productName: string;
  quantity: number;
  price: number; // price per unit at the time of sale
  costPrice?: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  date: string;
  items: InvoiceItem[];
  totalAmount: number;
  totalProfit?: number;
  paidAmount: number;
  customerName: string;
  status: 'paid' | 'debt';
  receivedBy?: string;
}

export interface DebtLogEntry {
  id: string;
  timestamp: string;
  action: 'create' | 'pay' | 'delete' | 'edit_customer' | 'apply_payment' | 'edit_amount' | 'return';
  details: string;
  invoiceNumber?: string;
  customerName: string;
  amount?: number;
  receivedBy?: string; // Added receivedBy field
  isTransferredToTreasury?: boolean; // New: tracking if payment reached treasury
}

export interface ManualTransaction {
  id: string;
  date: string;
  type: 'deposit' | 'withdrawal' | 'cash_return_info';
  description: string;
  amount: number;
}

export interface SoundSettings {
  base64Audio: string | null;
  fileName: string | null;
  mimeType: string | null; // Added mimeType
  volume: number;
  isMuted: boolean;
}

export interface CartonsToOrderState {
  [productId: string]: number | '';
}

export interface AutoDownloadBackupConfig {
  isEnabled: boolean;
  encryptionPassword?: string; // Optional if no password is set
  lastDownloadTimestamp: string | null;
}
