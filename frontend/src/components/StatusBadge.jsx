import React from 'react';

const STATUS_STYLES = {
  Stable: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Completed: 'bg-teal-50 text-teal-700 border-teal-200',
  Scheduled: 'bg-sky-50 text-sky-700 border-sky-200',
  Recovering: 'bg-teal-50 text-teal-700 border-teal-200',
  Observation: 'bg-amber-50 text-amber-700 border-amber-200',
  Critical: 'bg-rose-50 text-rose-700 border-rose-200',
  Discontinued: 'bg-slate-100 text-slate-600 border-slate-200',
  Cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
  Discharged: 'bg-slate-100 text-slate-600 border-slate-200',
  allowed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  denied: 'bg-rose-50 text-rose-700 border-rose-200',
};

const DOT_STYLES = {
  Stable: 'bg-emerald-500',
  Active: 'bg-emerald-500',
  Completed: 'bg-teal-500',
  Scheduled: 'bg-sky-500',
  Recovering: 'bg-teal-500',
  Observation: 'bg-amber-500',
  Critical: 'bg-rose-500',
  allowed: 'bg-emerald-500',
  denied: 'bg-rose-500',
};

export default function StatusBadge({ status }) {
  const style = STATUS_STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  const dot = DOT_STYLES[status] || 'bg-slate-400';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${style}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {status}
    </span>
  );
}
