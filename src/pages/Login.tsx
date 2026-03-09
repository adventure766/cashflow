import React from 'react';
import { signIn } from '../firebase';
import { LogIn } from 'lucide-react';

export default function Login() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-neutral-50 p-4">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-xl p-8 border border-neutral-100">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-indigo-100 text-indigo-600 mb-4">
            <LogIn size={32} />
          </div>
          <h1 className="text-3xl font-bold text-neutral-900">CashFlow Pro</h1>
          <p className="text-neutral-500 mt-2">Multi-Company Financial Management</p>
        </div>
        
        <button
          onClick={() => signIn()}
          className="w-full flex items-center justify-center gap-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-3 px-6 rounded-xl transition-all duration-200 shadow-lg hover:shadow-indigo-200"
        >
          <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="Google" className="w-5 h-5" />
          Sign in with Google
        </button>
        
        <div className="mt-8 text-center text-xs text-neutral-400">
          <p>&copy; 2026 CashFlow Multi-Company Pro. All rights reserved.</p>
        </div>
      </div>
    </div>
  );
}
