import React, { useState, useEffect } from 'react';
import { collection, onSnapshot, addDoc, query, orderBy } from 'firebase/firestore';
import { db } from '../firebase';
import { Company } from '../types';
import { Plus, Building2, ArrowRight, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';

export default function Dashboard() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newCompanyName, setNewCompanyName] = useState('');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [openingDate, setOpeningDate] = useState(new Date().toISOString().split('T')[0]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(collection(db, 'companies'), orderBy('name'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const companyData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Company[];
      setCompanies(companyData);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const handleAddCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCompanyName.trim()) return;

    try {
      const balance = parseFloat(openingBalance) || 0;
      await addDoc(collection(db, 'companies'), {
        name: newCompanyName,
        balance: balance,
        openingBalance: balance,
        openingDate: new Date(openingDate).toISOString(),
        currency: 'SSP'
      });
      setNewCompanyName('');
      setOpeningBalance('0');
      setShowAddModal(false);
    } catch (error) {
      console.error("Error adding company:", error);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Companies Overview</h1>
          <p className="text-neutral-500">Manage financial records for all independent entities.</p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-xl font-semibold transition-all shadow-lg hover:shadow-indigo-200"
        >
          <Plus size={20} />
          Add Company
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {companies.map((company) => (
          <motion.div
            key={company.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white rounded-2xl p-6 border border-neutral-200 shadow-sm hover:shadow-md transition-all group"
          >
            <div className="flex items-start justify-between mb-4">
              <div className="w-12 h-12 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600">
                <Building2 size={24} />
              </div>
              <div className="text-right">
                <p className="text-xs font-medium text-neutral-400 uppercase tracking-wider">Balance</p>
                <p className="text-xl font-bold text-neutral-900">{company.balance.toLocaleString()} SSP</p>
              </div>
            </div>
            <h3 className="text-lg font-bold text-neutral-900 mb-6">{company.name}</h3>
            <Link
              to={`/company/${company.id}`}
              className="flex items-center justify-center gap-2 w-full py-2.5 bg-neutral-50 hover:bg-indigo-600 hover:text-white text-neutral-600 rounded-xl font-semibold transition-all group-hover:bg-indigo-50 group-hover:text-indigo-600"
            >
              View Details
              <ArrowRight size={18} />
            </Link>
          </motion.div>
        ))}

        {companies.length === 0 && (
          <div className="col-span-full py-20 text-center bg-white rounded-2xl border-2 border-dashed border-neutral-200">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-neutral-50 text-neutral-400 mb-4">
              <Building2 size={32} />
            </div>
            <h3 className="text-lg font-semibold text-neutral-900">No companies yet</h3>
            <p className="text-neutral-500 mb-6">Start by adding your first business entity.</p>
            <button
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-2 text-indigo-600 font-semibold hover:underline"
            >
              <Plus size={20} />
              Add Company
            </button>
          </div>
        )}
      </div>

      {/* Add Company Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white rounded-2xl w-full max-w-md p-8 shadow-2xl"
          >
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-bold text-neutral-900">Add New Company</h3>
              <button onClick={() => setShowAddModal(false)} className="text-neutral-400 hover:text-neutral-900">
                <X size={24} />
              </button>
            </div>
            <form onSubmit={handleAddCompany} className="space-y-6">
              <div>
                <label className="block text-sm font-semibold text-neutral-700 mb-2">Company Name</label>
                <input
                  type="text"
                  value={newCompanyName}
                  onChange={(e) => setNewCompanyName(e.target.value)}
                  placeholder="e.g. Printing Company"
                  className="w-full px-4 py-3 rounded-xl border border-neutral-200 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-neutral-700 mb-2">Opening Balance (SSP)</label>
                  <input
                    type="number"
                    value={openingBalance}
                    onChange={(e) => setOpeningBalance(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-neutral-200 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-neutral-700 mb-2">Opening Date</label>
                  <input
                    type="date"
                    value={openingDate}
                    onChange={(e) => setOpeningDate(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-neutral-200 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all"
                    required
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 rounded-xl shadow-lg hover:shadow-indigo-200 transition-all"
              >
                Create Company
              </button>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
}

function X({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18"></line>
      <line x1="6" y1="6" x2="18" y2="18"></line>
    </svg>
  );
}
