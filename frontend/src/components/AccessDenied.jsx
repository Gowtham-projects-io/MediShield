import React from 'react';
import { ShieldAlert, ArrowLeft, Lock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function AccessDenied({ attemptedResource = 'this resource', serverVerified = true }) {
  const navigate = useNavigate();
  const { user } = useAuth();

  const homePath = user ? `/${user.role}` : '/login';

  return (
    <div className="flex min-h-[70vh] items-center justify-center p-6">
      <div className="w-full max-w-lg rounded-2xl border border-rose-200 bg-white p-8 shadow-sm">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
          <ShieldAlert className="h-8 w-8" />
        </div>

        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-rose-700">
            <Lock className="h-3.5 w-3.5" />
            HTTP 403 • RBAC Policy Enforced
          </span>

          <h1 className="mt-4 text-xl font-bold text-slate-900">
            Access Denied: You do not have permission to access this resource.
          </h1>

          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            Your current verified role (
            <span className="font-semibold capitalize text-slate-900">
              {user?.role || 'Unauthenticated'}
            </span>
            ) is not authorized to access <span className="font-medium text-slate-800">{attemptedResource}</span>.
            {serverVerified &&
              ' This restriction is enforced server-side via Firebase ID Token verification and Cloud Firestore Security Rules, and this attempt has been logged to audit_logs.'}
          </p>
        </div>

        <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
          <div className="flex items-center justify-between">
            <span className="font-medium text-slate-700">Authenticated Identity:</span>
            <span>{user?.email || 'None'}</span>
          </div>
          <div className="mt-1.5 flex items-center justify-between">
            <span className="font-medium text-slate-700">Active Role Claim:</span>
            <span className="font-mono font-semibold text-teal-700">{user?.role || 'none'}</span>
          </div>
        </div>

        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={() => navigate(homePath)}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700"
          >
            <ArrowLeft className="h-4 w-4" />
            Return to Permitted Dashboard
          </button>
        </div>
      </div>
    </div>
  );
}
