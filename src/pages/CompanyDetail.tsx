import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  collection, 
  doc, 
  onSnapshot, 
  query, 
  where, 
  orderBy, 
  addDoc, 
  updateDoc, 
  deleteDoc,
  increment, 
  runTransaction,
  getDoc,
  limit
} from 'firebase/firestore';
import { db, auth } from '../firebase';
import { Company, Transaction, Category, TransactionType, LoanBalance } from '../types';
import { 
  ArrowUpRight, 
  ArrowDownLeft, 
  ArrowLeftRight, 
  HandCoins, 
  History, 
  Plus, 
  Download, 
  Trash2, 
  Filter,
  TrendingUp,
  TrendingDown,
  ArrowLeft,
  FileText,
  Upload,
  Wallet,
  Building2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  AreaChart,
  Area
} from 'recharts';
import { format } from 'date-fns';
import TransactionModal from '../components/TransactionModal';

export default function CompanyDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [company, setCompany] = useState<Company | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  useEffect(() => {
    if (!id) return;
    const q = query(collection(db, 'audit_logs'), where('companyId', '==', id), orderBy('timestamp', 'desc'), limit(50));
    const unsub = onSnapshot(q, (snapshot) => {
      setAuditLogs(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });
    return () => unsub();
  }, [id]);

  const logAction = async (action: string, details: any) => {
    const user = auth.currentUser;
    await addDoc(collection(db, 'audit_logs'), {
      companyId: id,
      action,
      details,
      userId: user?.uid,
      userName: user?.displayName,
      timestamp: new Date().toISOString()
    });
  };
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [activeTab, setActiveTab] = useState<'transactions' | 'categories' | 'audit'>('transactions');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryType, setNewCategoryType] = useState<'income' | 'expense'>('expense');

  useEffect(() => {
    if (!id) return;

    // Fetch current company
    const unsubCompany = onSnapshot(doc(db, 'companies', id), (doc) => {
      if (doc.exists()) {
        setCompany({ id: doc.id, ...doc.data() } as Company);
      } else {
        navigate('/');
      }
    });

    // Fetch transactions
    const qTransactions = query(
      collection(db, 'transactions'),
      where('companyId', '==', id),
      orderBy('date', 'desc')
    );
    const unsubTransactions = onSnapshot(qTransactions, (snapshot) => {
      setTransactions(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Transaction[]);
      setLoading(false);
    });

    // Fetch categories for this company
    const qCategories = query(collection(db, 'categories'), where('companyId', '==', id));
    const unsubCategories = onSnapshot(qCategories, (snapshot) => {
      setCategories(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Category[]);
    });

    // Fetch all companies for transfers/loans
    const unsubAllCompanies = onSnapshot(collection(db, 'companies'), (snapshot) => {
      setCompanies(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Company[]);
    });

    return () => {
      unsubCompany();
      unsubTransactions();
      unsubCategories();
      unsubAllCompanies();
    };
  }, [id, navigate]);

  const handleDownloadReceipt = async (transaction: Transaction) => {
    try {
      const relatedCompany = transaction.relatedCompanyId 
        ? companies.find(c => c.id === transaction.relatedCompanyId) 
        : null;
      
      const response = await fetch('/api/generate-receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transaction,
          company,
          relatedCompany
        })
      });

      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `receipt-${transaction.id}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
    } catch (error) {
      console.error("Error downloading receipt:", error);
    }
  };

  const getSummary = () => {
    const income = transactions.filter(t => t.type === 'income' || t.type === 'transfer_in' || t.type === 'loan_in' || t.type === 'repayment_in')
      .reduce((sum, t) => sum + t.amount, 0);
    const expenses = transactions.filter(t => t.type === 'expense' || t.type === 'transfer_out' || t.type === 'loan_out' || t.type === 'repayment_out')
      .reduce((sum, t) => sum + t.amount, 0);
    
    const fundsGiven = transactions.filter(t => t.type === 'transfer_out' || t.type === 'loan_out')
      .reduce((sum, t) => sum + t.amount, 0);
    const fundsReceived = transactions.filter(t => t.type === 'transfer_in' || t.type === 'loan_in')
      .reduce((sum, t) => sum + t.amount, 0);

    return { income, expenses, fundsGiven, fundsReceived };
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim() || !id) return;
    try {
      await addDoc(collection(db, 'categories'), {
        companyId: id,
        name: newCategoryName,
        type: newCategoryType
      });
      setNewCategoryName('');
    } catch (error) {
      console.error("Error adding category:", error);
    }
  };

  const handleDeleteCategory = async (categoryId: string) => {
    if (!confirm("Are you sure you want to delete this category?")) return;
    try {
      await deleteDoc(doc(db, 'categories', categoryId));
    } catch (error) {
      console.error("Error deleting category:", error);
    }
  };

  const [filterType, setFilterType] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterDateStart, setFilterDateStart] = useState<string>('');
  const [filterDateEnd, setFilterDateEnd] = useState<string>('');
  const [showFilters, setShowFilters] = useState(false);

  const filteredTransactions = transactions.filter(t => {
    if (filterType !== 'all' && t.type !== filterType) return false;
    if (filterCategory !== 'all' && t.categoryId !== filterCategory) return false;
    if (filterDateStart && new Date(t.date) < new Date(filterDateStart)) return false;
    if (filterDateEnd && new Date(t.date) > new Date(filterDateEnd)) return false;
    return !t.isSoftDeleted;
  });

  const handleReverse = async (transaction: Transaction) => {
    if (!confirm("Are you sure you want to reverse this transaction? This will create a counter-transaction.")) return;
    try {
      await runTransaction(db, async (dbTransaction) => {
        const companyRef = doc(db, 'companies', transaction.companyId);
        const companySnap = await dbTransaction.get(companyRef);
        if (!companySnap.exists()) throw "Company not found";
        
        const currentBalance = companySnap.data().balance;
        let newBalance = currentBalance;
        
        // Inverse the amount
        if (['income', 'transfer_in', 'loan_in', 'repayment_in'].includes(transaction.type)) {
          newBalance -= transaction.amount;
        } else {
          newBalance += transaction.amount;
        }
        
        dbTransaction.update(companyRef, { balance: newBalance });
        
        const year = new Date().getFullYear();
        const randomNum = Math.floor(1000 + Math.random() * 9000);
        const receiptNumber = `RCP-${year}-${randomNum}`;

        const reversalRef = doc(collection(db, 'transactions'));
        dbTransaction.set(reversalRef, {
          ...transaction,
          id: reversalRef.id,
          type: transaction.type, // Keep same type but we'll mark it as reversal
          amount: transaction.amount,
          description: `REVERSAL OF: ${transaction.description}`,
          date: new Date().toISOString(),
          isReversed: true,
          reversalOfId: transaction.id,
          userId: auth.currentUser?.uid,
          userName: auth.currentUser?.displayName || 'System',
          previousBalance: currentBalance,
          newBalance: newBalance,
          receiptNumber
        });
        
        dbTransaction.update(doc(db, 'transactions', transaction.id), {
          isReversed: true
        });

        // Audit log
        const auditRef = doc(collection(db, 'audit_logs'));
        dbTransaction.set(auditRef, {
          action: 'reverse',
          entityType: 'Transaction',
          entityId: transaction.id,
          userId: auth.currentUser?.uid,
          timestamp: new Date().toISOString()
        });
      });
    } catch (error) {
      console.error("Reversal failed:", error);
    }
  };

  const handleSoftDelete = async (transactionId: string) => {
    if (!confirm("Are you sure you want to delete this transaction? It will be archived.")) return;
    try {
      await updateDoc(doc(db, 'transactions', transactionId), {
        isSoftDeleted: true
      });
      
      // Audit log
      await addDoc(collection(db, 'audit_logs'), {
        action: 'delete',
        entityType: 'Transaction',
        entityId: transactionId,
        userId: auth.currentUser?.uid,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error("Delete failed:", error);
    }
  };

  const getChartData = () => {
    if (!company) return [];
    
    // Sort transactions by date ascending
    const sorted = [...transactions]
      .filter(t => !t.isSoftDeleted)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    let currentBalance = company.openingBalance || 0;
    const data = [{
      date: company.openingDate ? format(new Date(company.openingDate), 'MMM dd') : 'Start',
      balance: currentBalance
    }];

    sorted.forEach(t => {
      if (['income', 'transfer_in', 'loan_in', 'repayment_in'].includes(t.type)) {
        currentBalance += t.amount;
      } else {
        currentBalance -= t.amount;
      }
      data.push({
        date: format(new Date(t.date), 'MMM dd'),
        balance: currentBalance
      });
    });

    return data;
  };

  const chartData = getChartData();
  const summary = getSummary();

  if (loading || !company) {
// ... (rest of the component)
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-20">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => navigate('/')}
            className="p-2 hover:bg-neutral-200 rounded-full transition-colors"
          >
            <ArrowLeft size={20} />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-neutral-900">{company.name}</h1>
            <p className="text-neutral-500">Financial Management & History</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowModal(true)}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-3 rounded-xl font-bold transition-all shadow-lg hover:shadow-indigo-200"
          >
            <Plus size={20} />
            New Transaction
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-6 border-b border-neutral-200">
        <button
          onClick={() => setActiveTab('transactions')}
          className={cn(
            "pb-4 text-sm font-bold uppercase tracking-wider transition-all border-b-2",
            activeTab === 'transactions' ? "border-indigo-600 text-indigo-600" : "border-transparent text-neutral-400 hover:text-neutral-600"
          )}
        >
          Transactions
        </button>
        <button
          onClick={() => setActiveTab('categories')}
          className={cn(
            "pb-4 text-sm font-bold uppercase tracking-wider transition-all border-b-2",
            activeTab === 'categories' ? "border-indigo-600 text-indigo-600" : "border-transparent text-neutral-400 hover:text-neutral-600"
          )}
        >
          Categories
        </button>
        <button
          onClick={() => setActiveTab('audit')}
          className={cn(
            "pb-4 text-sm font-bold uppercase tracking-wider transition-all border-b-2",
            activeTab === 'audit' ? "border-indigo-600 text-indigo-600" : "border-transparent text-neutral-400 hover:text-neutral-600"
          )}
        >
          Audit Log
        </button>
      </div>

      {activeTab === 'transactions' ? (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <Card 
              title="Cash Balance" 
              value={company.balance} 
              icon={<Wallet className="text-indigo-600" />} 
              color="bg-indigo-50" 
            />
            <Card 
              title="Total Income" 
              value={summary.income} 
              icon={<TrendingUp className="text-green-600" />} 
              color="bg-green-50" 
            />
            <Card 
              title="Total Expenses" 
              value={summary.expenses} 
              icon={<TrendingDown className="text-red-600" />} 
              color="bg-red-50" 
            />
            <Card 
              title="Inter-Company" 
              value={summary.fundsGiven - summary.fundsReceived} 
              icon={<ArrowLeftRight className="text-amber-600" />} 
              color="bg-amber-50" 
              subtitle="Net Flow"
            />
          </div>

          {/* Cashflow Chart */}
          <div className="bg-white rounded-2xl border border-neutral-200 shadow-sm p-6">
            <h3 className="text-lg font-bold text-neutral-900 mb-6 flex items-center gap-2">
              <TrendingUp size={20} className="text-indigo-600" />
              Cash Balance Over Time
            </h3>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="colorBalance" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.1}/>
                      <stop offset="95%" stopColor="#4f46e5" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                  <XAxis 
                    dataKey="date" 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{ fontSize: 10, fill: '#a3a3a3' }}
                    dy={10}
                  />
                  <YAxis 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{ fontSize: 10, fill: '#a3a3a3' }}
                    tickFormatter={(value) => `${(value / 1000).toFixed(0)}k`}
                  />
                  <Tooltip 
                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                    formatter={(value: any) => [`${value.toLocaleString()} SSP`, 'Balance']}
                  />
                  <Area 
                    type="monotone" 
                    dataKey="balance" 
                    stroke="#4f46e5" 
                    strokeWidth={3}
                    fillOpacity={1} 
                    fill="url(#colorBalance)" 
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Transaction History */}
          <div className="bg-white rounded-2xl border border-neutral-200 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-neutral-100 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
                  <History size={20} className="text-neutral-400" />
                  Transaction History
                </h3>
                <div className="flex items-center gap-2">
                  <button 
                    onClick={() => setShowFilters(!showFilters)}
                    className={cn(
                      "p-2 rounded-lg transition-all flex items-center gap-2 text-sm font-bold",
                      showFilters ? "bg-indigo-50 text-indigo-600" : "text-neutral-400 hover:text-neutral-900 hover:bg-neutral-50"
                    )}
                  >
                    <Filter size={20} />
                    {showFilters ? 'Hide Filters' : 'Filters'}
                  </button>
                </div>
              </div>

              {showFilters && (
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 p-4 bg-neutral-50 rounded-xl border border-neutral-100">
                  <div>
                    <label className="block text-[10px] font-bold text-neutral-400 uppercase tracking-widest mb-1">Type</label>
                    <select 
                      value={filterType}
                      onChange={(e) => setFilterType(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="all">All Types</option>
                      <option value="income">Income</option>
                      <option value="expense">Expense</option>
                      <option value="transfer_out">Transfer Out</option>
                      <option value="transfer_in">Transfer In</option>
                      <option value="loan_out">Loan Out</option>
                      <option value="loan_in">Loan In</option>
                      <option value="repayment_out">Repayment Out</option>
                      <option value="repayment_in">Repayment In</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-neutral-400 uppercase tracking-widest mb-1">Category</label>
                    <select 
                      value={filterCategory}
                      onChange={(e) => setFilterCategory(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="all">All Categories</option>
                      {categories.map(c => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-neutral-400 uppercase tracking-widest mb-1">Start Date</label>
                    <input 
                      type="date"
                      value={filterDateStart}
                      onChange={(e) => setFilterDateStart(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-neutral-400 uppercase tracking-widest mb-1">End Date</label>
                    <input 
                      type="date"
                      value={filterDateEnd}
                      onChange={(e) => setFilterDateEnd(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-neutral-50/50">
                    <th className="px-6 py-4 text-xs font-bold text-neutral-400 uppercase tracking-wider">Date</th>
                    <th className="px-6 py-4 text-xs font-bold text-neutral-400 uppercase tracking-wider">Type</th>
                    <th className="px-6 py-4 text-xs font-bold text-neutral-400 uppercase tracking-wider">Category / Details</th>
                    <th className="px-6 py-4 text-xs font-bold text-neutral-400 uppercase tracking-wider">Amount</th>
                    <th className="px-6 py-4 text-xs font-bold text-neutral-400 uppercase tracking-wider text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {filteredTransactions.map((t) => (
                    <tr key={t.id} className="hover:bg-neutral-50/50 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <p className="text-sm font-medium text-neutral-900">{format(new Date(t.date), 'MMM dd, yyyy')}</p>
                        <p className="text-xs text-neutral-400">{format(new Date(t.date), 'HH:mm')}</p>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <TypeBadge type={t.type} />
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-sm font-semibold text-neutral-900">{t.categoryName || 'General'}</p>
                        <p className="text-xs text-neutral-500 line-clamp-1">{t.description}</p>
                        {t.relatedCompanyId && (
                          <p className="text-[10px] text-indigo-500 font-bold uppercase mt-1">
                            {t.type.includes('out') ? 'To: ' : 'From: '}
                            {companies.find(c => c.id === t.relatedCompanyId)?.name}
                          </p>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <p className={cn(
                          "text-sm font-bold",
                          t.type.includes('in') || t.type === 'income' ? "text-green-600" : "text-red-600"
                        )}>
                          {t.type.includes('in') || t.type === 'income' ? '+' : '-'} {t.amount.toLocaleString()} SSP
                        </p>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button 
                            onClick={() => handleDownloadReceipt(t)}
                            className="p-2 text-neutral-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all"
                            title="Download Receipt"
                          >
                            <FileText size={18} />
                          </button>
                          {t.attachmentUrls && t.attachmentUrls.length > 0 && (
                            <div className="flex gap-1">
                              {t.attachmentUrls.map((url, i) => (
                                <a
                                  key={i}
                                  href={url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-2 text-neutral-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all"
                                  title={`View Attachment ${i + 1}`}
                                >
                                  <Upload size={18} />
                                </a>
                              ))}
                            </div>
                          )}
                          {!t.isReversed && (
                            <button 
                              onClick={() => handleReverse(t)}
                              className="p-2 text-neutral-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-all"
                              title="Reverse Transaction"
                            >
                              <History size={18} />
                            </button>
                          )}
                          <button 
                            onClick={() => handleSoftDelete(t.id)}
                            className="p-2 text-neutral-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                            title="Delete Transaction"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {transactions.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-6 py-12 text-center text-neutral-400">
                        No transactions recorded for this company.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : activeTab === 'audit' ? (
        <div className="bg-white rounded-2xl border border-neutral-200 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-neutral-100">
            <h3 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <History size={20} className="text-neutral-400" />
              Audit Trail
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-neutral-50/50">
                  <th className="px-6 py-4 text-xs font-bold text-neutral-400 uppercase tracking-wider">Timestamp</th>
                  <th className="px-6 py-4 text-xs font-bold text-neutral-400 uppercase tracking-wider">User</th>
                  <th className="px-6 py-4 text-xs font-bold text-neutral-400 uppercase tracking-wider">Action</th>
                  <th className="px-6 py-4 text-xs font-bold text-neutral-400 uppercase tracking-wider">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-neutral-50/50 transition-colors">
                    <td className="px-6 py-4 text-neutral-500">
                      {format(new Date(log.timestamp), 'MMM dd, HH:mm:ss')}
                    </td>
                    <td className="px-6 py-4">
                      <span className="font-bold text-neutral-900">{log.userName || 'System'}</span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-neutral-100 text-neutral-700 uppercase tracking-wider">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-neutral-600">
                      {typeof log.details === 'string' ? log.details : JSON.stringify(log.details)}
                    </td>
                  </tr>
                ))}
                {auditLogs.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-6 py-12 text-center text-neutral-400">
                      No audit logs found for this company.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-1">
            <div className="bg-white rounded-2xl p-6 border border-neutral-200 shadow-sm sticky top-24">
              <h3 className="text-lg font-bold text-neutral-900 mb-6">Add New Category</h3>
              <form onSubmit={handleAddCategory} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-neutral-400 uppercase tracking-widest mb-2">Category Name</label>
                  <input
                    type="text"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="e.g. Salaries"
                    className="w-full px-4 py-3 rounded-xl border border-neutral-200 focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-neutral-400 uppercase tracking-widest mb-2">Type</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setNewCategoryType('income')}
                      className={cn(
                        "py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all",
                        newCategoryType === 'income' ? "bg-green-100 text-green-700" : "bg-neutral-100 text-neutral-500"
                      )}
                    >
                      Income
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewCategoryType('expense')}
                      className={cn(
                        "py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all",
                        newCategoryType === 'expense' ? "bg-red-100 text-red-700" : "bg-neutral-100 text-neutral-500"
                      )}
                    >
                      Expense
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 rounded-xl shadow-lg transition-all"
                >
                  Create Category
                </button>
              </form>
            </div>
          </div>
          <div className="lg:col-span-2">
            <div className="bg-white rounded-2xl border border-neutral-200 shadow-sm overflow-hidden">
              <div className="p-6 border-b border-neutral-100">
                <h3 className="text-lg font-bold text-neutral-900">Manage Categories</h3>
              </div>
              <div className="divide-y divide-neutral-100">
                {categories.map((cat) => (
                  <div key={cat.id} className="flex items-center justify-between p-6 hover:bg-neutral-50 transition-colors">
                    <div>
                      <p className="font-bold text-neutral-900">{cat.name}</p>
                      <span className={cn(
                        "text-[10px] font-bold uppercase tracking-widest",
                        cat.type === 'income' ? "text-green-600" : "text-red-600"
                      )}>
                        {cat.type}
                      </span>
                    </div>
                    <button
                      onClick={() => handleDeleteCategory(cat.id)}
                      className="p-2 text-neutral-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                ))}
                {categories.length === 0 && (
                  <div className="p-12 text-center text-neutral-400">
                    No categories defined for this company.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <AnimatePresence>
        {showModal && (
          <TransactionModal
            isOpen={showModal}
            onClose={() => setShowModal(false)}
            company={company}
            companies={companies}
            categories={categories}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function Card({ title, value, icon, color, subtitle }: any) {
  return (
    <div className="bg-white rounded-2xl p-6 border border-neutral-200 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center", color)}>
          {icon}
        </div>
        {subtitle && <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest">{subtitle}</span>}
      </div>
      <p className="text-sm font-medium text-neutral-500 mb-1">{title}</p>
      <p className="text-2xl font-bold text-neutral-900">{value.toLocaleString()} <span className="text-sm font-medium text-neutral-400">SSP</span></p>
    </div>
  );
}

function TypeBadge({ type }: { type: TransactionType }) {
  const config: Record<TransactionType, { label: string, color: string, icon: any }> = {
    income: { label: 'Income', color: 'bg-green-100 text-green-700', icon: ArrowDownLeft },
    expense: { label: 'Expense', color: 'bg-red-100 text-red-700', icon: ArrowUpRight },
    transfer_out: { label: 'Transfer Out', color: 'bg-amber-100 text-amber-700', icon: ArrowLeftRight },
    transfer_in: { label: 'Transfer In', color: 'bg-blue-100 text-blue-700', icon: ArrowLeftRight },
    loan_out: { label: 'Loan Given', color: 'bg-purple-100 text-purple-700', icon: HandCoins },
    loan_in: { label: 'Loan Received', color: 'bg-indigo-100 text-indigo-700', icon: HandCoins },
    repayment_out: { label: 'Repayment Out', color: 'bg-rose-100 text-rose-700', icon: History },
    repayment_in: { label: 'Repayment In', color: 'bg-emerald-100 text-emerald-700', icon: History },
  };

  const { label, color, icon: Icon } = config[type];

  return (
    <span className={cn("inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider", color)}>
      <Icon size={12} />
      {label}
    </span>
  );
}

function cn(...inputs: any[]) {
  return twMerge(clsx(inputs));
}

import { twMerge } from 'tailwind-merge';
import { clsx } from 'clsx';
