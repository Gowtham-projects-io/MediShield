import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeftRight, ShieldCheck, ShieldAlert, Loader2 } from 'lucide-react';
import { DEMO_ACCOUNTS, useAuth } from '../context/AuthContext';
import { api } from '../services/api';

export default function RoleSwitcherBanner() {
  const { user, switchDemoRole } = useAuth();
  const navigate = useNavigate();
  const [switchingRole, setSwitchingRole] = useState('');
  const [probeResult, setProbeResult] = useState(null);

  const handleSwitch = async (roleKey) => {
    setSwitchingRole(roleKey);
    setProbeResult(null);
    try {
      await switchDemoRole(roleKey, (targetPath) => navigate(targetPath));
    } catch (err) {
      setProbeResult({
        type: 'error',
        message: err.message || 'Demo login failed. Ensure seed_data.py has been executed.',
      });
    } finally {
      setSwitchingRole('');
    }
  };

  const handleTestRestrictedEndpoint = async () => {
    setProbeResult(null);
    try {
      const res = await api.probeRestrictedAccess();
      if (!res.allowed) {
        setProbeResult({
          type: 'denied',
          target: res.testedEndpoint,
          message: res.detail,
        });
      } else {
        setProbeResult({
          type: 'success',
          target: res.testedEndpoint,
          message: 'Unexpectedly permitted — review RBAC policy.',
        });
      }
    } catch (err) {
      setProbeResult({
        type: 'denied',
        message: err.message,
      });
    }
  };

  return (
    <div className="mb-6 rounded-2xl border border-teal-200 bg-gradient-to-r from-emerald-50/80 via-white to-teal-50/80 p-4 shadow-xs">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white">
            <ArrowLeftRight className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-slate-900">
                RBAC Live Role-Switching Demo
              </span>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                Real Firebase Auth Token Switch
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Switch between seeded demo accounts to verify server-side token claims, UI dashboards, and Firestore rules.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {Object.values(DEMO_ACCOUNTS).map((acct) => {
            const isCurrent = user?.role === acct.role;
            return (
              <button
                key={acct.role}
                type="button"
                disabled={Boolean(switchingRole)}
                onClick={() => handleSwitch(acct.role)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  isCurrent
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'border border-slate-200 bg-white text-slate-700 hover:border-teal-300 hover:bg-teal-50'
                }`}
              >
                {switchingRole === acct.role && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {acct.label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={handleTestRestrictedEndpoint}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
            title="Calls a restricted FastAPI endpoint to prove server-side 403 enforcement"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            Test Restricted API
          </button>
        </div>
      </div>

      {probeResult && (
        <div
          className={`mt-3 flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-xs font-medium ${
            probeResult.type === 'denied'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-amber-200 bg-amber-50 text-amber-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {probeResult.type === 'denied' ? (
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
            )}
            <span>
              <strong>
                {probeResult.type === 'denied' ? 'RBAC Blocked as Expected' : 'RBAC Notice'}
              </strong>
              {probeResult.target ? ` (${probeResult.target})` : ''}: {probeResult.message}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setProbeResult(null)}
            className="shrink-0 font-semibold underline opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
