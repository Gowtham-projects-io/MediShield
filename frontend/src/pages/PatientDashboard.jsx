import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Calendar, FileHeart, Lock, Pill, ShieldCheck } from 'lucide-react';
import Layout from '../components/Layout';
import StatusBadge from '../components/StatusBadge';
import { api } from '../services/api';

export default function PatientDashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'records';

  const [record, setRecord] = useState(null);
  const [prescriptions, setPrescriptions] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [patRes, rxRes, apptRes] = await Promise.all([
        api.listPatients(),
        api.listPrescriptions(),
        api.listAppointments(),
      ]);
      setRecord((patRes.patients || [])[0] || null);
      setPrescriptions(rxRes.prescriptions || []);
      setAppointments(apptRes.appointments || []);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <Layout
      title="My Personal Health Portal"
      subtitle="Read-only access strictly isolated to your own medical records, prescriptions, and appointments"
    >
      {error && (
        <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="mb-6 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900">
        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
        <span>
          <strong>Privacy Isolation Enforced:</strong> Your Firebase UID can only query documents
          where <span className="font-mono">userId == auth.uid</span>. Other patients&apos; records
          and clinical write endpoints are blocked by Firestore Security Rules and FastAPI.
        </span>
      </div>

      {/* Tabs */}
      <div className="mb-6 flex flex-wrap gap-2">
        {[
          { id: 'records', label: 'Personal Health & Records' },
          { id: 'prescriptions', label: `My Prescriptions (${prescriptions.length})` },
          { id: 'appointments', label: `My Appointments (${appointments.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSearchParams(tab.id === 'records' ? {} : { tab: tab.id })}
            className={`rounded-xl px-4 py-2 text-sm font-semibold ${
              activeTab === tab.id
                ? 'bg-teal-600 text-white'
                : 'border border-slate-200 bg-white text-slate-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'records' && record && (
        <div className="space-y-6">
          {/* Personal Health Info Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <FileHeart className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{record.fullName}</h2>
                  <p className="text-xs text-slate-500">
                    DOB: {record.dateOfBirth} • Blood Group: {record.bloodGroup}
                  </p>
                </div>
              </div>
              <StatusBadge status={record.status} />
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl bg-slate-50 p-3.5 text-xs">
                <div className="font-semibold text-slate-500">Assigned Physician</div>
                <div className="mt-1 font-bold text-slate-900">
                  {record.assignedDoctorName || 'Unassigned'}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5 text-xs">
                <div className="font-semibold text-slate-500">Assigned Nurse</div>
                <div className="mt-1 font-bold text-slate-900">
                  {record.assignedNurseName || 'Unassigned'}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5 text-xs">
                <div className="font-semibold text-slate-500">Known Allergies</div>
                <div className="mt-1 font-bold text-rose-700">
                  {(record.allergies || []).join(', ') || 'None reported'}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5 text-xs">
                <div className="font-semibold text-slate-500">Emergency Contact</div>
                <div className="mt-1 font-bold text-slate-900">
                  {record.emergencyContact || 'Not set'}
                </div>
              </div>
            </div>

            {/* Latest Vitals */}
            <div className="mt-5">
              <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Latest Recorded Vitals
              </h3>
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3">
                  <div className="text-[11px] text-emerald-800">Temperature</div>
                  <div className="text-lg font-bold text-slate-900">
                    {record.latestVitals?.temperature ?? '—'} °C
                  </div>
                </div>
                <div className="rounded-xl border border-teal-100 bg-teal-50/50 p-3">
                  <div className="text-[11px] text-teal-800">Pulse</div>
                  <div className="text-lg font-bold text-slate-900">
                    {record.latestVitals?.pulse ?? '—'} bpm
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[11px] text-slate-600">Blood Pressure</div>
                  <div className="text-lg font-bold text-slate-900">
                    {record.latestVitals?.bloodPressure ?? '—'}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[11px] text-slate-600">Oxygen (SpO2)</div>
                  <div className="text-lg font-bold text-slate-900">
                    {record.latestVitals?.oxygenSaturation ?? '—'}%
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Diagnoses & History */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900">My Diagnoses</h3>
                <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                  <Lock className="h-3.5 w-3.5" /> Read-only
                </span>
              </div>
              <div className="space-y-3">
                {(record.diagnoses || []).map((d) => (
                  <div key={d.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">{d.condition}</span>
                      <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
                        {d.severity}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{d.notes}</p>
                    <div className="mt-1.5 text-[11px] text-slate-400">
                      {d.diagnosedBy} • {d.diagnosedAt?.slice(0, 10)}
                    </div>
                  </div>
                ))}
                {(record.diagnoses || []).length === 0 && (
                  <p className="text-xs text-slate-500">No diagnoses recorded yet.</p>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
              <h3 className="mb-3 text-base font-bold text-slate-900">Care Instructions & History</h3>
              <div className="mb-4 rounded-xl border border-teal-100 bg-teal-50/70 p-3.5 text-xs text-teal-950">
                <strong>Doctor&apos;s Care Instructions:</strong>{' '}
                {record.medicalInstructions || 'Follow standard wellness plan.'}
              </div>
              <ul className="list-disc space-y-1.5 pl-5 text-xs text-slate-600">
                {(record.medicalHistory || []).map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'prescriptions' && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <div className="flex items-center gap-2 border-b border-slate-100 px-6 py-4">
            <Pill className="h-5 w-5 text-teal-600" />
            <h2 className="text-base font-bold text-slate-900">My Prescriptions</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3">Medication</th>
                  <th className="px-6 py-3">Dosage & Frequency</th>
                  <th className="px-6 py-3">Prescribed By</th>
                  <th className="px-6 py-3">Instructions</th>
                  <th className="px-6 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {prescriptions.map((rx) => (
                  <tr key={rx.id}>
                    <td className="px-6 py-3.5 font-semibold text-slate-900">
                      {rx.medicationName}
                    </td>
                    <td className="px-6 py-3.5 text-xs text-slate-600">
                      {rx.dosage} • {rx.frequency} ({rx.duration})
                    </td>
                    <td className="px-6 py-3.5 text-xs text-slate-700">{rx.doctorName}</td>
                    <td className="px-6 py-3.5 text-xs text-slate-600">{rx.instructions}</td>
                    <td className="px-6 py-3.5">
                      <StatusBadge status={rx.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'appointments' && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <div className="flex items-center gap-2 border-b border-slate-100 px-6 py-4">
            <Calendar className="h-5 w-5 text-teal-600" />
            <h2 className="text-base font-bold text-slate-900">My Appointments</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3">Date & Time</th>
                  <th className="px-6 py-3">Doctor</th>
                  <th className="px-6 py-3">Department</th>
                  <th className="px-6 py-3">Reason</th>
                  <th className="px-6 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {appointments.map((appt) => (
                  <tr key={appt.id}>
                    <td className="px-6 py-3.5 text-xs font-medium text-slate-900">
                      {new Date(appt.scheduledAt).toLocaleString()}
                    </td>
                    <td className="px-6 py-3.5 text-xs text-slate-700">{appt.doctorName}</td>
                    <td className="px-6 py-3.5 text-xs text-slate-600">{appt.department}</td>
                    <td className="px-6 py-3.5 text-xs text-slate-600">{appt.reason}</td>
                    <td className="px-6 py-3.5">
                      <StatusBadge status={appt.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Layout>
  );
}
