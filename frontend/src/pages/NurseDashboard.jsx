import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Activity, ClipboardCheck, FileText, HeartPulse, Thermometer } from 'lucide-react';
import Layout from '../components/Layout';
import Modal from '../components/Modal';
import StatusBadge from '../components/StatusBadge';
import { api } from '../services/api';

export default function NurseDashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'ward';

  const [patients, setPatients] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [vitalsTarget, setVitalsTarget] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const [vitalsForm, setVitalsForm] = useState({
    temperature: 36.8,
    pulse: 74,
    bloodPressure: '120/80 mmHg',
    respiratoryRate: 16,
    oxygenSaturation: 98,
    notes: '',
    status: 'Stable',
  });

  const loadData = useCallback(async () => {
    try {
      const [patRes, rxRes] = await Promise.all([api.listPatients(), api.listPrescriptions()]);
      setPatients(patRes.patients || []);
      setPrescriptions(rxRes.prescriptions || []);
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openVitalsModal = (patient) => {
    setVitalsTarget(patient);
    setVitalsForm({
      temperature: patient.latestVitals?.temperature ?? 36.8,
      pulse: patient.latestVitals?.pulse ?? 72,
      bloodPressure: patient.latestVitals?.bloodPressure ?? '120/80 mmHg',
      respiratoryRate: patient.latestVitals?.respiratoryRate ?? 16,
      oxygenSaturation: patient.latestVitals?.oxygenSaturation ?? 98,
      notes: '',
      status: patient.status || 'Stable',
    });
  };

  const handleRecordVitals = async (e) => {
    e.preventDefault();
    if (!vitalsTarget) return;
    try {
      await api.recordVitals(vitalsTarget.id, {
        ...vitalsForm,
        temperature: Number(vitalsForm.temperature),
        pulse: Number(vitalsForm.pulse),
        respiratoryRate: Number(vitalsForm.respiratoryRate),
        oxygenSaturation: Number(vitalsForm.oxygenSaturation),
      });
      setVitalsTarget(null);
      setFeedback({
        type: 'success',
        message: `Vital signs recorded for ${vitalsTarget.fullName}.`,
      });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  };

  const handleStatusChange = async (patientId, newStatus) => {
    try {
      await api.updatePatientStatus(patientId, {
        status: newStatus,
        note: 'Updated during nursing rounds',
      });
      setFeedback({ type: 'success', message: `Patient status updated to ${newStatus}.` });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  };

  return (
    <Layout
      title="Nursing Care & Vitals Station"
      subtitle="Monitor assigned patients, record vital signs, update status, and review medical instructions"
    >
      {feedback && (
        <div
          className={`mb-5 flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Summary Cards */}
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Assigned Patients
            </span>
            <HeartPulse className="h-5 w-5 text-emerald-600" />
          </div>
          <div className="mt-2 text-3xl font-bold text-slate-900">{patients.length}</div>
          <p className="mt-1 text-xs text-slate-500">Scoped to your nursing assignment</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Critical / Observation
            </span>
            <Activity className="h-5 w-5 text-amber-600" />
          </div>
          <div className="mt-2 text-3xl font-bold text-slate-900">
            {patients.filter((p) => ['Critical', 'Observation'].includes(p.status)).length}
          </div>
          <p className="mt-1 text-xs text-slate-500">Require heightened monitoring</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Active Med Instructions
            </span>
            <ClipboardCheck className="h-5 w-5 text-teal-600" />
          </div>
          <div className="mt-2 text-3xl font-bold text-slate-900">
            {prescriptions.filter((r) => r.status === 'Active').length}
          </div>
          <p className="mt-1 text-xs text-slate-500">Permitted treatment schedules</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-6 flex gap-2">
        <button
          type="button"
          onClick={() => setSearchParams({})}
          className={`rounded-xl px-4 py-2 text-sm font-semibold ${
            activeTab === 'ward'
              ? 'bg-teal-600 text-white'
              : 'border border-slate-200 bg-white text-slate-700'
          }`}
        >
          Assigned Patients & Vitals
        </button>
        <button
          type="button"
          onClick={() => setSearchParams({ tab: 'instructions' })}
          className={`rounded-xl px-4 py-2 text-sm font-semibold ${
            activeTab === 'instructions'
              ? 'bg-teal-600 text-white'
              : 'border border-slate-200 bg-white text-slate-700'
          }`}
        >
          Medical Instructions
        </button>
      </div>

      {activeTab === 'ward' && (
        <div className="grid gap-5 md:grid-cols-2">
          {patients.map((p) => (
            <div
              key={p.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">{p.fullName}</h2>
                    <p className="text-xs text-slate-500">
                      Room {p.roomNumber} • Attending: {p.assignedDoctorName}
                    </p>
                  </div>
                  <StatusBadge status={p.status} />
                </div>

                {/* Vitals Grid */}
                <div className="mt-4 grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl bg-emerald-50/70 p-3">
                    <div className="text-[11px] font-medium text-emerald-800">Temp</div>
                    <div className="mt-0.5 text-base font-bold text-slate-900">
                      {p.latestVitals?.temperature ?? '—'} °C
                    </div>
                  </div>
                  <div className="rounded-xl bg-teal-50/70 p-3">
                    <div className="text-[11px] font-medium text-teal-800">Pulse</div>
                    <div className="mt-0.5 text-base font-bold text-slate-900">
                      {p.latestVitals?.pulse ?? '—'} bpm
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <div className="text-[11px] font-medium text-slate-600">BP</div>
                    <div className="mt-0.5 text-sm font-bold text-slate-900">
                      {p.latestVitals?.bloodPressure ?? '—'}
                    </div>
                  </div>
                </div>

                <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs text-slate-700">
                  <span className="font-semibold text-teal-800">Medical Instructions: </span>
                  {p.medicalInstructions || 'Routine monitoring.'}
                </div>

                {p.allergies?.length > 0 && (
                  <div className="mt-2 text-xs text-rose-700">
                    <strong>Allergies:</strong> {p.allergies.join(', ')}
                  </div>
                )}
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-semibold text-slate-600">Status:</label>
                  <select
                    value={p.status}
                    onChange={(e) => handleStatusChange(p.id, e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800"
                  >
                    <option value="Stable">Stable</option>
                    <option value="Observation">Observation</option>
                    <option value="Critical">Critical</option>
                    <option value="Recovering">Recovering</option>
                    <option value="Discharged">Discharged</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => openVitalsModal(p)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                >
                  <Thermometer className="h-4 w-4" />
                  Record Vitals
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'instructions' && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <div className="flex items-center gap-2 border-b border-slate-100 px-6 py-4">
            <FileText className="h-5 w-5 text-teal-600" />
            <h2 className="text-base font-bold text-slate-900">
              Permitted Medication & Care Instructions
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3">Patient</th>
                  <th className="px-6 py-3">Medication</th>
                  <th className="px-6 py-3">Dosage & Schedule</th>
                  <th className="px-6 py-3">Instructions</th>
                  <th className="px-6 py-3">Prescribing Doctor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {prescriptions.map((rx) => (
                  <tr key={rx.id}>
                    <td className="px-6 py-3.5 font-semibold text-slate-900">{rx.patientName}</td>
                    <td className="px-6 py-3.5 text-slate-800">{rx.medicationName}</td>
                    <td className="px-6 py-3.5 text-xs text-slate-600">
                      {rx.dosage} • {rx.frequency}
                    </td>
                    <td className="px-6 py-3.5 text-xs text-slate-700">{rx.instructions}</td>
                    <td className="px-6 py-3.5 text-xs text-slate-500">{rx.doctorName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Record Vitals */}
      <Modal
        isOpen={Boolean(vitalsTarget)}
        onClose={() => setVitalsTarget(null)}
        title={`Record Vital Signs — ${vitalsTarget?.fullName || ''}`}
      >
        <form onSubmit={handleRecordVitals} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Temperature (°C)
              </label>
              <input
                type="number"
                step="0.1"
                required
                value={vitalsForm.temperature}
                onChange={(e) => setVitalsForm({ ...vitalsForm, temperature: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Pulse (bpm)
              </label>
              <input
                type="number"
                required
                value={vitalsForm.pulse}
                onChange={(e) => setVitalsForm({ ...vitalsForm, pulse: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Blood Pressure
              </label>
              <input
                required
                value={vitalsForm.bloodPressure}
                onChange={(e) => setVitalsForm({ ...vitalsForm, bloodPressure: e.target.value })}
                placeholder="120/80 mmHg"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Resp. Rate
              </label>
              <input
                type="number"
                value={vitalsForm.respiratoryRate}
                onChange={(e) =>
                  setVitalsForm({ ...vitalsForm, respiratoryRate: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">SpO2 (%)</label>
              <input
                type="number"
                value={vitalsForm.oxygenSaturation}
                onChange={(e) =>
                  setVitalsForm({ ...vitalsForm, oxygenSaturation: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Status</label>
              <select
                value={vitalsForm.status}
                onChange={(e) => setVitalsForm({ ...vitalsForm, status: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="Stable">Stable</option>
                <option value="Observation">Observation</option>
                <option value="Critical">Critical</option>
                <option value="Recovering">Recovering</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Nursing Notes</label>
            <textarea
              rows={2}
              value={vitalsForm.notes}
              onChange={(e) => setVitalsForm({ ...vitalsForm, notes: e.target.value })}
              placeholder="Patient alert and resting comfortably."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setVitalsTarget(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
            >
              Save Vital Signs
            </button>
          </div>
        </form>
      </Modal>
    </Layout>
  );
}
