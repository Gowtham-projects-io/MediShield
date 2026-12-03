import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, Mail, Shield, Stethoscope, UserCheck, Users, AlertCircle, Loader2 } from 'lucide-react';
import { DEMO_ACCOUNTS, useAuth } from '../context/AuthContext';

const ROLE_ICONS = {
  admin: Shield,
  doctor: Stethoscope,
  nurse: UserCheck,
  patient: Users,
};

export default function LoginPage() {
  const { login, switchDemoRole } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
      navigate(`/${user.role}`);
    } catch (err) {
      setError(err.message || 'Authentication failed. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (roleKey) => {
    setError('');
    setDemoLoading(roleKey);
    try {
      const user = await switchDemoRole(roleKey);
      navigate(`/${user.role}`);
    } catch (err) {
      setError(
        err.message ||
          'Demo sign-in failed. Ensure Firebase Emulator or Cloud project is running and seeded.'
      );
    } finally {
      setDemoLoading('');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-teal-50 px-4 py-10">
      <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-2 lg:items-center">
        {/* Left: Brand & RBAC Overview */}
        <div className="space-y-6">
          <div className="inline-flex items-center gap-2.5 rounded-full border border-emerald-200 bg-white px-4 py-1.5 text-xs font-semibold text-emerald-800 shadow-2xs">
            <Shield className="h-4 w-4 text-teal-600" />
            Firebase Auth + Firestore Rules + FastAPI Admin SDK
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            MediShield Healthcare <span className="text-teal-600">RBAC Platform</span>
          </h1>

          <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
            Secure, role-based access control protecting electronic medical records, clinical vitals,
            prescriptions, and audit trails across Admin, Doctor, Nurse, and Patient portals.
          </p>

          {/* Demo Accounts Quick-Login */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Fictional Demo Accounts (1-Click Firebase Sign-In)
              </h2>
              <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-700">
                4 Roles
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Each button authenticates with Firebase Auth and verifies custom role claims on FastAPI.
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {Object.values(DEMO_ACCOUNTS).map((acct) => {
                const Icon = ROLE_ICONS[acct.role];
                return (
                  <button
                    key={acct.role}
                    type="button"
                    disabled={Boolean(demoLoading) || submitting}
                    onClick={() => handleDemoLogin(acct.role)}
                    className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-left transition hover:border-teal-400 hover:bg-emerald-50/60"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-600 text-white">
                      {demoLoading === acct.role ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Icon className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold uppercase tracking-wide text-teal-700">
                        {acct.label}
                      </div>
                      <div className="truncate text-sm font-semibold text-slate-900">{acct.name}</div>
                      <div className="truncate text-[11px] text-slate-500">{acct.email}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Login Form */}
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900">Sign in to your portal</h2>
          <p className="mt-1 text-sm text-slate-500">
            Enter your MediShield credentials to receive a verified session token.
          </p>

          {error && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-700">
                Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="doctor@medishield.demo"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-700">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || Boolean(demoLoading)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:from-emerald-700 hover:to-teal-700 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Sign In
            </button>
          </form>

          <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
            New patient?{' '}
            <Link to="/register" className="font-semibold text-teal-700 hover:underline">
              Create a patient account
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
