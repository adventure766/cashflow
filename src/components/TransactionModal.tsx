import React, { useState, useEffect } from 'react';
import { 
  collection, 
  addDoc, 
  runTransaction, 
  doc, 
  serverTimestamp,
  query,
  where,
  getDocs,
  onSnapshot,
  orderBy
} from 'firebase/firestore';
import { db, auth } from '../firebase';
import { Company, Category, TransactionType } from '../types';
import { supabase } from '../supabase';
import { X, ArrowUpRight, ArrowDownLeft, ArrowLeftRight, HandCoins, History, Upload, FileText, Plus } from 'lucide-react';
import { motion } from 'motion/react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: any[]) {
  return twMerge(clsx(inputs));
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  company: Company;
  companies: Company[];
  categories: Category[];
}

export default function TransactionModal({ isOpen, onClose, company, companies, categories }: Props) {
  const [type, setType] = useState<TransactionType>('income');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [relatedCompanyId, setRelatedCompanyId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const filteredCategories = categories.filter(c => {
    if (type === 'income') return c.type === 'income';
    if (type === 'expense') return c.type === 'expense';
    return false;
  });

  const [attachments, setAttachments] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setAttachments(prev => [...prev, ...Array.from(e.target.files!)]);
    }
  };

  const removeAttachment = (index: number) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const uploadFiles = async (transactionId: string) => {
    if (!supabase) {
      console.error("Supabase not configured");
      return [];
    }
    const urls: string[] = [];
    for (const file of attachments) {
      const fileExt = file.name.split('.').pop();
      const fileName = `${transactionId}/${Math.random()}.${fileExt}`;
      const { data, error } = await supabase.storage
        .from('transaction-attachments')
        .upload(fileName, file);
      
      if (error) {
        if (error.message === 'Bucket not found') {
          const setupMsg = "The Supabase storage bucket 'transaction-attachments' was not found.\n\n" +
                          "To fix this:\n" +
                          "1. Go to your Supabase Dashboard > Storage\n" +
                          "2. Create a NEW PUBLIC BUCKET named 'transaction-attachments'\n" +
                          "3. Try uploading again.";
          alert(setupMsg);
        } else if (error.message.includes('violates row-level security policy')) {
          const rlsMsg = "Supabase Row-Level Security (RLS) is blocking the upload.\n\n" +
                        "To fix this:\n" +
                        "1. Go to your Supabase Dashboard > Storage > Buckets\n" +
                        "2. Select 'transaction-attachments'\n" +
                        "3. Go to 'Policies'\n" +
                        "4. Add a policy for 'INSERT' (Upload) to allow 'Public' or 'Authenticated' users.\n" +
                        "Alternatively, disable RLS for this bucket (not recommended for production).";
          alert(rlsMsg);
        }
        console.error("Upload error:", error);
        continue;
      }
      
      const { data: { publicUrl } } = supabase.storage
        .from('transaction-attachments')
        .getPublicUrl(fileName);
      
      urls.push(publicUrl);
    }
    return urls;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || submitting) return;
    setSubmitting(true);

    const numAmount = parseFloat(amount);
    const user = auth.currentUser;

    const primaryTxRef = doc(collection(db, 'transactions'));
    let attachmentUrls: string[] = [];

    try {
      if (attachments.length > 0) {
        if (!supabase) {
          alert("Attachments cannot be uploaded because Supabase is not configured. Please set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in the settings.");
          setSubmitting(false);
          return;
        }
        setUploading(true);
        attachmentUrls = await uploadFiles(primaryTxRef.id);
      }

      await runTransaction(db, async (transaction) => {
        // --- 1. PRE-FETCH ALL NECESSARY READS ---
        const companyRef = doc(db, 'companies', company.id);
        const companySnap = await transaction.get(companyRef);
        if (!companySnap.exists()) throw "Company does not exist!";

        let relatedCompanySnap = null;
        let loanSnap = null;
        let relatedCompanyRef = null;
        let loanRef = null;

        if (relatedCompanyId) {
          relatedCompanyRef = doc(db, 'companies', relatedCompanyId);
          relatedCompanySnap = await transaction.get(relatedCompanyRef);
          if (!relatedCompanySnap.exists()) throw "Related company does not exist!";

          if (type === 'loan_out' || type === 'loan_in' || type === 'repayment_out' || type === 'repayment_in') {
            const lenderId = (type === 'loan_out' || type === 'repayment_in') ? company.id : relatedCompanyId;
            const borrowerId = (type === 'loan_out' || type === 'repayment_in') ? relatedCompanyId : company.id;
            const loanBalanceId = `${lenderId}_${borrowerId}`;
            loanRef = doc(db, 'loan_balances', loanBalanceId);
            loanSnap = await transaction.get(loanRef);
          }
        }

        // --- 2. PERFORM ALL CALCULATIONS ---
        const currentBalance = companySnap.data().balance;
        let newBalance = currentBalance;

        if (['income', 'transfer_in', 'loan_in', 'repayment_in'].includes(type)) {
          newBalance += numAmount;
        } else {
          newBalance -= numAmount;
        }

        const year = new Date().getFullYear();
        const randomNum = Math.floor(1000 + Math.random() * 9000);
        const receiptNumber = `RCP-${year}-${randomNum}`;

        const primaryTxData = {
          companyId: company.id,
          relatedCompanyId: relatedCompanyId || null,
          type,
          categoryId: categoryId || null,
          categoryName: categories.find(c => c.id === categoryId)?.name || null,
          amount: numAmount,
          description,
          attachmentUrls,
          date: new Date().toISOString(),
          userId: user?.uid,
          userName: user?.displayName,
          previousBalance: currentBalance,
          newBalance: newBalance,
          receiptNumber
        };

        // --- 3. EXECUTE ALL WRITES ---
        transaction.update(companyRef, { balance: newBalance });
        transaction.set(primaryTxRef, primaryTxData);

        if (relatedCompanyId && relatedCompanySnap && relatedCompanyRef) {
          const relatedCurrentBalance = relatedCompanySnap.data().balance;
          let relatedNewBalance = relatedCurrentBalance;

          let inverseType: TransactionType;
          switch (type) {
            case 'transfer_out': inverseType = 'transfer_in'; break;
            case 'transfer_in': inverseType = 'transfer_out'; break;
            case 'loan_out': inverseType = 'loan_in'; break;
            case 'loan_in': inverseType = 'loan_out'; break;
            case 'repayment_out': inverseType = 'repayment_in'; break;
            case 'repayment_in': inverseType = 'repayment_out'; break;
            default: throw "Invalid inter-company type";
          }

          if (['income', 'transfer_in', 'loan_in', 'repayment_in'].includes(inverseType)) {
            relatedNewBalance += numAmount;
          } else {
            relatedNewBalance -= numAmount;
          }

          transaction.update(relatedCompanyRef, { balance: relatedNewBalance });

          const linkedTxRef = doc(collection(db, 'transactions'));
          transaction.set(linkedTxRef, {
            ...primaryTxData,
            companyId: relatedCompanyId,
            relatedCompanyId: company.id,
            type: inverseType,
            linkedTransactionId: primaryTxRef.id
          });

          transaction.update(primaryTxRef, { linkedTransactionId: linkedTxRef.id });

          if (loanRef) {
            let currentLoanAmount = loanSnap && loanSnap.exists() ? loanSnap.data().outstandingAmount : 0;
            let newLoanAmount = currentLoanAmount;

            if (type === 'loan_out' || type === 'loan_in') {
              newLoanAmount += numAmount;
            } else {
              newLoanAmount -= numAmount;
            }

            const lenderId = (type === 'loan_out' || type === 'repayment_in') ? company.id : relatedCompanyId;
            const borrowerId = (type === 'loan_out' || type === 'repayment_in') ? relatedCompanyId : company.id;

            transaction.set(loanRef, {
              lenderId,
              borrowerId,
              outstandingAmount: newLoanAmount
            }, { merge: true });
          }
        }

        const auditRef = doc(collection(db, 'audit_logs'));
        transaction.set(auditRef, {
          action: 'create',
          entityType: 'Transaction',
          entityId: primaryTxRef.id,
          newValue: primaryTxData,
          userId: user?.uid,
          timestamp: new Date().toISOString()
        });
      });

      onClose();
    } catch (error) {
      console.error("Transaction failed: ", error);
      alert("Transaction failed. Please check balances and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const types: { id: TransactionType, label: string, icon: any, color: string }[] = [
    { id: 'income', label: 'Income', icon: ArrowDownLeft, color: 'text-green-600 bg-green-50' },
    { id: 'expense', label: 'Expense', icon: ArrowUpRight, color: 'text-red-600 bg-red-50' },
    { id: 'transfer_out', label: 'Transfer', icon: ArrowLeftRight, color: 'text-amber-600 bg-amber-50' },
    { id: 'loan_out', label: 'Loan', icon: HandCoins, color: 'text-purple-600 bg-purple-50' },
    { id: 'repayment_out', label: 'Repayment', icon: History, color: 'text-rose-600 bg-rose-50' },
  ];

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[70] flex items-center justify-center p-4">
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className="bg-white rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl"
      >
        <div className="p-6 border-b border-neutral-100 flex items-center justify-between bg-neutral-50/50">
          <div>
            <h3 className="text-xl font-bold text-neutral-900">New Transaction</h3>
            <p className="text-sm text-neutral-500">Recording for {company.name}</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-neutral-200 rounded-full transition-colors">
            <X size={24} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-8 space-y-8">
          {/* Type Selector */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {types.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setType(t.id)}
                className={cn(
                  "flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border-2 transition-all",
                  type === t.id 
                    ? "border-indigo-600 bg-indigo-50/50 shadow-sm" 
                    : "border-neutral-100 hover:border-neutral-200 bg-white"
                )}
              >
                <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center", t.color)}>
                  <t.icon size={20} />
                </div>
                <span className={cn("text-xs font-bold uppercase tracking-wider", type === t.id ? "text-indigo-600" : "text-neutral-500")}>
                  {t.label}
                </span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Amount */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Amount (SSP)</label>
              <div className="relative">
                <input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full pl-4 pr-12 py-4 rounded-2xl border border-neutral-200 focus:ring-2 focus:ring-indigo-500 outline-none text-2xl font-bold transition-all"
                  required
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 font-bold text-neutral-400">SSP</span>
              </div>
            </div>

            {/* Category or Related Company */}
            <div className="space-y-2">
              {['income', 'expense'].includes(type) ? (
                <>
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Category</label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full px-4 py-4 rounded-2xl border border-neutral-200 focus:ring-2 focus:ring-indigo-500 outline-none transition-all appearance-none bg-white font-semibold"
                  >
                    <option value="">Select Category</option>
                    {filteredCategories.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </>
              ) : (
                <>
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Related Company</label>
                  <select
                    value={relatedCompanyId}
                    onChange={(e) => setRelatedCompanyId(e.target.value)}
                    className="w-full px-4 py-4 rounded-2xl border border-neutral-200 focus:ring-2 focus:ring-indigo-500 outline-none transition-all appearance-none bg-white font-semibold"
                    required
                  >
                    <option value="">Select Company</option>
                    {companies.filter(c => c.id !== company.id).map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </>
              )}
            </div>
          </div>

          {/* Description */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What is this transaction for?"
              className="w-full px-4 py-4 rounded-2xl border border-neutral-200 focus:ring-2 focus:ring-indigo-500 outline-none transition-all min-h-[100px] resize-none font-medium"
              required
            />
          </div>

          {/* Attachments */}
          <div className="space-y-4">
            <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest flex items-center gap-2">
              <Upload size={14} />
              Attachments (Receipts, Invoices, etc.)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {attachments.map((file, index) => (
                <div key={index} className="relative group bg-neutral-50 rounded-xl p-3 border border-neutral-200 flex flex-col items-center justify-center text-center">
                  <FileText size={24} className="text-neutral-400 mb-2" />
                  <p className="text-[10px] font-medium text-neutral-600 truncate w-full px-2">{file.name}</p>
                  <button
                    type="button"
                    onClick={() => removeAttachment(index)}
                    className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 shadow-lg opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
              <label className="cursor-pointer bg-white border-2 border-dashed border-neutral-200 rounded-xl p-4 flex flex-col items-center justify-center text-neutral-400 hover:border-indigo-400 hover:text-indigo-500 transition-all">
                <Plus size={24} />
                <span className="text-[10px] font-bold uppercase mt-1">Add File</span>
                <input type="file" multiple onChange={handleFileChange} className="hidden" />
              </label>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || uploading}
            className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-neutral-300 text-white font-bold py-5 rounded-2xl shadow-xl hover:shadow-indigo-200 transition-all text-lg flex items-center justify-center gap-3"
          >
            {submitting || uploading ? (
              <div className="animate-spin rounded-full h-6 w-6 border-t-2 border-b-2 border-white"></div>
            ) : (
              <>Record Transaction</>
            )}
          </button>
        </form>
      </motion.div>
    </div>
  );
}
