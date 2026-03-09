import React, { useState, useEffect } from 'react';
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore';
import { db } from '../firebase';
import { Company, Transaction, LoanBalance } from '../types';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  PieChart, 
  Pie, 
  Cell,
  LineChart,
  Line
} from 'recharts';
import { Download, FileText, TrendingUp, TrendingDown, Building2, HandCoins } from 'lucide-react';
import { format, startOfMonth, endOfMonth, isWithinInterval } from 'date-fns';

const COLORS = ['#4f46e5', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

export default function Reports() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loans, setLoans] = useState<LoanBalance[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubCompanies = onSnapshot(collection(db, 'companies'), (snapshot) => {
      setCompanies(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Company[]);
    });

    const unsubTransactions = onSnapshot(query(collection(db, 'transactions'), orderBy('date', 'desc')), (snapshot) => {
      setTransactions(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Transaction[]);
      setLoading(false);
    });

    const unsubLoans = onSnapshot(collection(db, 'loan_balances'), (snapshot) => {
      setLoans(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as LoanBalance[]);
    });

    return () => {
      unsubCompanies();
      unsubTransactions();
      unsubLoans();
    };
  }, []);

  const getChartData = () => {
    const companyBalances = companies.map(c => ({
      name: c.name,
      balance: c.balance
    }));

    const typeDistribution = [
      { name: 'Income', value: transactions.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0) },
      { name: 'Expense', value: transactions.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0) },
      { name: 'Transfers', value: transactions.filter(t => t.type.includes('transfer')).reduce((s, t) => s + t.amount, 0) },
      { name: 'Loans', value: transactions.filter(t => t.type.includes('loan')).reduce((s, t) => s + t.amount, 0) },
    ].filter(d => d.value > 0);

    return { companyBalances, typeDistribution };
  };

  const handleExportReport = async () => {
    try {
      const response = await fetch('/api/generate-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companies,
          transactions,
          loans,
          title: 'Consolidated Group Financial Report'
        })
      });

      if (!response.ok) throw new Error('Failed to generate report');

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Group-Report-${format(new Date(), 'yyyy-MM-dd')}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Export failed:", error);
      alert("Failed to export report. Please try again.");
    }
  };

  const { companyBalances, typeDistribution } = getChartData();

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-10 pb-20">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Financial Intelligence</h1>
          <p className="text-neutral-500">Consolidated reports and inter-company analytics.</p>
        </div>
        <button 
          onClick={handleExportReport}
          className="flex items-center gap-2 bg-white border border-neutral-200 hover:bg-neutral-50 text-neutral-700 px-4 py-2.5 rounded-xl font-semibold transition-all shadow-sm"
        >
          <Download size={20} />
          Export Owner Report
        </button>
      </div>

      {/* Top Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-indigo-600 rounded-3xl p-8 text-white shadow-xl shadow-indigo-100 relative overflow-hidden">
          <div className="relative z-10">
            <p className="text-indigo-100 text-sm font-medium mb-1">Total Group Liquidity</p>
            <h3 className="text-4xl font-bold">{companies.reduce((s, c) => s + c.balance, 0).toLocaleString()} <span className="text-lg font-normal opacity-70">SSP</span></h3>
          </div>
          <div className="absolute -right-4 -bottom-4 opacity-10">
            <TrendingUp size={160} />
          </div>
        </div>
        <div className="bg-white rounded-3xl p-8 border border-neutral-200 shadow-sm flex flex-col justify-between">
          <div>
            <p className="text-neutral-500 text-sm font-medium mb-1">Active Inter-Company Loans</p>
            <h3 className="text-3xl font-bold text-neutral-900">{loans.filter(l => l.outstandingAmount > 0).length}</h3>
          </div>
          <div className="flex items-center gap-2 text-amber-600 text-sm font-bold mt-4">
            <HandCoins size={18} />
            {loans.reduce((s, l) => s + l.outstandingAmount, 0).toLocaleString()} SSP Outstanding
          </div>
        </div>
        <div className="bg-white rounded-3xl p-8 border border-neutral-200 shadow-sm flex flex-col justify-between">
          <div>
            <p className="text-neutral-500 text-sm font-medium mb-1">Total Transactions</p>
            <h3 className="text-3xl font-bold text-neutral-900">{transactions.length}</h3>
          </div>
          <div className="flex items-center gap-2 text-indigo-600 text-sm font-bold mt-4">
            <FileText size={18} />
            Last 30 Days Activity
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-white rounded-3xl p-8 border border-neutral-200 shadow-sm">
          <h3 className="text-lg font-bold text-neutral-900 mb-8">Company Balance Distribution</h3>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={companyBalances}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#94a3b8' }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#94a3b8' }} />
                <Tooltip 
                  contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                  cursor={{ fill: '#f8fafc' }}
                />
                <Bar dataKey="balance" fill="#4f46e5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-3xl p-8 border border-neutral-200 shadow-sm">
          <h3 className="text-lg font-bold text-neutral-900 mb-8">Transaction Type Mix</h3>
          <div className="h-[300px] flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={typeDistribution}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {typeDistribution.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="space-y-2">
              {typeDistribution.map((d, i) => (
                <div key={d.name} className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }}></div>
                  <span className="text-xs font-semibold text-neutral-600">{d.name}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Inter-Company Loans Table */}
      <div className="bg-white rounded-3xl border border-neutral-200 shadow-sm overflow-hidden">
        <div className="p-8 border-b border-neutral-100">
          <h3 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
            <HandCoins size={20} className="text-neutral-400" />
            Inter-Company Loan Balances
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-neutral-50/50">
                <th className="px-8 py-4 text-xs font-bold text-neutral-400 uppercase tracking-wider">Lender</th>
                <th className="px-8 py-4 text-xs font-bold text-neutral-400 uppercase tracking-wider">Borrower</th>
                <th className="px-8 py-4 text-xs font-bold text-neutral-400 uppercase tracking-wider">Outstanding Amount</th>
                <th className="px-8 py-4 text-xs font-bold text-neutral-400 uppercase tracking-wider text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {loans.filter(l => l.outstandingAmount > 0).map((loan) => (
                <tr key={loan.id} className="hover:bg-neutral-50/50 transition-colors">
                  <td className="px-8 py-6">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-indigo-50 rounded-lg flex items-center justify-center text-indigo-600">
                        <Building2 size={16} />
                      </div>
                      <span className="font-bold text-neutral-900">{companies.find(c => c.id === loan.lenderId)?.name}</span>
                    </div>
                  </td>
                  <td className="px-8 py-6">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-amber-50 rounded-lg flex items-center justify-center text-amber-600">
                        <Building2 size={16} />
                      </div>
                      <span className="font-bold text-neutral-900">{companies.find(c => c.id === loan.borrowerId)?.name}</span>
                    </div>
                  </td>
                  <td className="px-8 py-6">
                    <span className="text-lg font-bold text-neutral-900">{loan.outstandingAmount.toLocaleString()} SSP</span>
                  </td>
                  <td className="px-8 py-6 text-right">
                    <span className="inline-flex items-center px-3 py-1 rounded-full bg-amber-100 text-amber-700 text-xs font-bold uppercase tracking-wider">
                      Active Loan
                    </span>
                  </td>
                </tr>
              ))}
              {loans.filter(l => l.outstandingAmount > 0).length === 0 && (
                <tr>
                  <td colSpan={4} className="px-8 py-12 text-center text-neutral-400">
                    No outstanding inter-company loans.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
