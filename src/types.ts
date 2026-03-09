export type TransactionType = 
  | 'income' 
  | 'expense' 
  | 'transfer_out' 
  | 'transfer_in' 
  | 'loan_out' 
  | 'loan_in' 
  | 'repayment_out' 
  | 'repayment_in';

export interface Company {
  id: string;
  name: string;
  balance: number;
  openingBalance: number;
  openingDate: string;
  currency: 'SSP';
}

export interface Category {
  id: string;
  companyId: string;
  name: string;
  type: 'income' | 'expense';
}

export interface Transaction {
  id: string;
  companyId: string;
  relatedCompanyId?: string;
  type: TransactionType;
  categoryId?: string;
  categoryName?: string;
  amount: number;
  description: string;
  date: string;
  userId: string;
  userName?: string;
  repaymentRefId?: string;
  linkedTransactionId?: string;
  isSoftDeleted?: boolean;
  isReversed?: boolean;
  reversalOfId?: string;
  attachmentUrls?: string[];
  previousBalance?: number;
  newBalance?: number;
  receiptNumber?: string;
}

export interface LoanBalance {
  id: string;
  lenderId: string;
  borrowerId: string;
  outstandingAmount: number;
}

export interface AuditLog {
  id: string;
  action: 'create' | 'update' | 'delete';
  entityType: string;
  entityId: string;
  oldValue?: any;
  newValue?: any;
  userId: string;
  timestamp: string;
}
