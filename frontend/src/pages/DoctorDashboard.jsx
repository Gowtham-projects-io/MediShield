import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Calendar,
  ClipboardList,
  FilePlus2,
  HeartPulse,
  Pill,
  Stethoscope,
} from 'lucide-react';
import Layout from '../components/Layout';
import Modal from '../components/Modal';
import StatusBadge from '../components/StatusBadge';
import { api } from '../services/api';

export default function DoctorDashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'patients';

  const [patients, setPatients] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [feedback, setFeedback] = useState(null);

  // Modals
  const [showDiagnosisModal, setShowDiagnosisModal] = useState(false);
  const [showRxModal, setShowRxModal] = useState(false);
  const [editingRx, setEditingRx] = useState(null);

  const [diagForm, setDiagForm] = useState({
    condition: '',
    icdCode: '',
    severity: 'Moderate',
    notes: '',
    medicalInstructions: '',
  });

  const [rxForm, setRxForm] = useState({
    patientId: '',
    medicationName: '',
    dosage: '',
    frequency: '',
    duration: '',
    instructions: '',
  });

  const [editRxForm, setEditRxForm] = useState({
    dosage: '',
    frequency: '',
    duration: '',
    instructions: '',
    status: 'Active',
  });

  const loadData = useCallback(async () => {
    try {
      const [patRes, rxRes, apptRes] = await Promise.all([
        api.listPatients(),
        api.listPrescriptions(),
        api.listAppointments(),
      ]);
      const patList = patRes.patients || [];
      setPatients(patList);
      setPrescriptions(rxRes.prescriptions || []);
      setAppointments(apptRes.appointments || []);
      if (patList.length > 0) {
        setSelectedPatient((prev) => {
          if (!prev) return patList[0];
          return patList.find((p) => p.id === prev.id) || patList[0];
        });
      }
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddDiagnosis = async (e) => {
    e.preventDefault();
    if (!selectedPatient) return;
    try {
      const res = await api.addDiagnosis(selectedPatient.id, diagForm);
      setSelectedPatient(res.patient);
      setShowDiagnosisModal(false);
      setDiagForm({
        condition: '',
        icdCode: '',
        severity: 'Moderate',
        notes: '',
        medicalInstructions: '',
      });
      setFeedback({ type: 'success', message: 'Diagnosis added and logged to audit trail.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  };

  const handleCreateRx = async (e) => {
    e.preventDefault();
    try {
      await api.createPrescription({
        ...rxForm,
        patientId: rxForm.patientId || selectedPatient?.id,
      });
      setShowRxModal(false);
      setRxForm({
        patientId: '',
        medicationName: '',
        dosage: '',
        frequency: '',
        duration: '',
        instructions: '',
      });
      setFeedback({ type: 'success', message: 'Prescription issued securely.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  };

  const handleUpdateRx = async (e) => {
    e.preventDefault();
    if (!editingRx) return;
    try {
      await api.updatePrescription(editingRx.id, editRxForm);
      setEditingRx(null);
      setFeedback({ type: 'success', message: 'Prescription updated.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  };

  const handleAppointmentStatus = async (apptId, status) => {
    try {
      await api.updateAppointment(apptId, { status });
      setFeedback({ type: 'success', message: `Appointment marked ${status}.` });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  };

  return (
    <Layout
      title="Physician Clinical Workspace"
      subtitle="Access assigned patient medical histories, record diagnoses, and issue prescriptions"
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
            <Stethoscope className="h-5 w-5 text-teal-600" />
          </div>
          <div className="mt-2 text-3xl font-bold text-slate-900">{patients.length}</div>
          <p className="mt-1 text-xs text-slate-500">Strictly scoped to your physician UID</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Active Prescriptions
            </span>
            <Pill className="h-5 w-5 text-emerald-600" />
          </div>
          <div className="mt-2 text-3xl font-bold text-slate-900">
            {prescriptions.filter((r) => r.status === 'Active').length}
          </div>
          <p className="mt-1 text-xs text-slate-500">{prescriptions.length} total issued</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Appointments
            </span>
            <Calendar className="h-5 w-5 text-teal-600" />
          </div>
          <div className="mt-2 text-3xl font-bold text-slate-900">{appointments.length}</div>
          <p className="mt-1 text-xs text-slate-500">Scheduled consultations</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-6 flex flex-wrap gap-2">
        {[
          { id: 'patients', label: 'Assigned Patients & Records' },
          { id: 'prescriptions', label: `Prescriptions (${prescriptions.length})` },
          { id: 'appointments', label: `Appointments (${appointments.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSearchParams(tab.id === 'patients' ? {} : { tab: tab.id })}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeTab === tab.id
                ? 'bg-teal-600 text-white shadow-xs'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'patients' && (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Patient Selector List */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <h2 className="mb-3 text-sm font-bold text-slate-900">Your Assigned Patients</h2>
            <div className="space-y-2">
              {patients.map((p) => {
                const isSelected = selectedPatient?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPatient(p)}
                    className={`w-full rounded-xl border p-3.5 text-left transition ${
                      isSelected
                        ? 'border-teal-500 bg-emerald-50/70'
                        : 'border-slate-200 bg-white hover:border-teal-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">{p.fullName}</span>
                      <StatusBadge status={p.status} />
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      Room {p.roomNumber} • Blood {p.bloodGroup}
                    </div>
                  </button>
                );
              })}
              {patients.length === 0 && (
                <p className="text-xs text-slate-500">No patients assigned to you yet.</p>
              )}
            </div>
          </div>

          {/* Patient Medical Record Detail */}
          <div className="lg:col-span-2">
            {selectedPatient ? (
              <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-xl font-bold text-slate-900">
                        {selectedPatient.fullName}
                      </h2>
                      <StatusBadge status={selectedPatient.status} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      DOB: {selectedPatient.dateOfBirth} • Blood Group:{' '}
                      <span className="font-semibold text-teal-700">
                        {selectedPatient.bloodGroup}
                      </span>{' '}
                      • Allergies:{' '}
                      <span className="font-semibold text-rose-700">
                        {(selectedPatient.allergies || []).join(', ') || 'None'}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setShowDiagnosisModal(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <FilePlus2 className="h-4 w-4" />
                      Add Diagnosis
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRxForm({
                          patientId: selectedPatient.id,
                          medicationName: '',
                          dosage: '',
                          frequency: '',
                          duration: '',
                          instructions: '',
                        });
                        setShowRxModal(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                    >
                      <Pill className="h-4 w-4" />
                      New Prescription
                    </button>
                  </div>
                </div>

                {/* Latest Vitals */}
                <div className="grid gap-3 sm:grid-cols-4">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <div className="text-[11px] font-semibold uppercase text-slate-500">
                      Temperature
                    </div>
                    <div className="mt-1 text-lg font-bold text-slate-900">
                      {selectedPatient.latestVitals?.temperature ?? '—'} °C
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <div className="text-[11px] font-semibold uppercase text-slate-500">Pulse</div>
                    <div className="mt-1 text-lg font-bold text-slate-900">
                      {selectedPatient.latestVitals?.pulse ?? '—'} bpm
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <div className="text-[11px] font-semibold uppercase text-slate-500">
                      Blood Pressure
                    </div>
                    <div className="mt-1 text-lg font-bold text-slate-900">
                      {selectedPatient.latestVitals?.bloodPressure ?? '—'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <div className="text-[11px] font-semibold uppercase text-slate-500">SpO2</div>
                    <div className="mt-1 text-lg font-bold text-slate-900">
                      {selectedPatient.latestVitals?.oxygenSaturation ?? '—'}%
                    </div>
                  </div>
                </div>

                {/* Medical Instructions */}
                <div className="rounded-xl border border-teal-100 bg-teal-50/60 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-teal-800">
                    Current Care & Nursing Instructions
                  </div>
                  <p className="mt-1 text-sm text-slate-700">
                    {selectedPatient.medicalInstructions || 'No instructions recorded.'}
                  </p>
                </div>

                {/* Diagnoses */}
                <div>
                  <h3 className="mb-2.5 flex items-center gap-2 text-sm font-bold text-slate-900">
                    <HeartPulse className="h-4 w-4 text-emerald-600" />
                    Diagnoses
                  </h3>
                  <div className="space-y-2.5">
                    {(selectedPatient.diagnoses || []).map((d) => (
                      <div
                        key={d.id}
                        className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-900">
                            {d.condition}{' '}
                            {d.icdCode && (
                              <span className="ml-1 font-mono text-xs text-slate-500">
                                ({d.icdCode})
                              </span>
                            )}
                          </span>
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                            {d.severity}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-600">{d.notes}</p>
                        <div className="mt-1.5 text-[11px] text-slate-400">
                          {d.diagnosedBy} • {d.diagnosedAt?.slice(0, 10)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Medical History */}
                <div>
                  <h3 className="mb-2 text-sm font-bold text-slate-900">Medical History</h3>
                  <ul className="list-disc space-y-1 pl-5 text-xs text-slate-600">
                    {(selectedPatient.medicalHistory || []).map((entry, idx) => (
                      <li key={idx}>{entry}</li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Select an assigned patient to view their medical records.
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'prescriptions' && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
            <div className="flex items-center gap-2">
              <ClipboardList className="h-5 w-5 text-teal-600" />
              <h2 className="text-base font-bold text-slate-900">Prescriptions</h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setRxForm({
                  patientId: patients[0]?.id || '',
                  medicationName: '',
                  dosage: '',
                  frequency: '',
                  duration: '',
                  instructions: '',
                });
                setShowRxModal(true);
              }}
              className="rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
            >
              + Create Prescription
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3">Patient</th>
                  <th className="px-6 py-3">Medication</th>
                  <th className="px-6 py-3">Dosage & Frequency</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {prescriptions.map((rx) => (
                  <tr key={rx.id}>
                    <td className="px-6 py-3.5 font-semibold text-slate-900">{rx.patientName}</td>
                    <td className="px-6 py-3.5">
                      <div className="font-medium text-slate-900">{rx.medicationName}</div>
                      <div className="text-xs text-slate-500">{rx.instructions}</div>
                    </td>
                    <td className="px-6 py-3.5 text-xs text-slate-600">
                      {rx.dosage} • {rx.frequency} ({rx.duration})
                    </td>
                    <td className="px-6 py-3.5">
                      <StatusBadge status={rx.status} />
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingRx(rx);
                          setEditRxForm({
                            dosage: rx.dosage,
                            frequency: rx.frequency,
                            duration: rx.duration,
                            instructions: rx.instructions,
                            status: rx.status,
                          });
                        }}
                        className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Update
                      </button>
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
          <div className="border-b border-slate-100 px-6 py-4">
            <h2 className="text-base font-bold text-slate-900">Your Scheduled Appointments</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3">Patient</th>
                  <th className="px-6 py-3">Date & Time</th>
                  <th className="px-6 py-3">Reason</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Update</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {appointments.map((appt) => (
                  <tr key={appt.id}>
                    <td className="px-6 py-3.5 font-semibold text-slate-900">
                      {appt.patientName}
                    </td>
                    <td className="px-6 py-3.5 text-xs text-slate-600">
                      {new Date(appt.scheduledAt).toLocaleString()}
                    </td>
                    <td className="px-6 py-3.5 text-xs text-slate-700">{appt.reason}</td>
                    <td className="px-6 py-3.5">
                      <StatusBadge status={appt.status} />
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleAppointmentStatus(appt.id, 'Completed')}
                          className="rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-100"
                        >
                          Complete
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAppointmentStatus(appt.id, 'Cancelled')}
                          className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Add Diagnosis */}
      <Modal
        isOpen={showDiagnosisModal}
        onClose={() => setShowDiagnosisModal(false)}
        title={`Add Diagnosis — ${selectedPatient?.fullName || ''}`}
      >
        <form onSubmit={handleAddDiagnosis} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Condition</label>
            <input
              required
              value={diagForm.condition}
              onChange={(e) => setDiagForm({ ...diagForm, condition: e.target.value })}
              placeholder="Hypertension Stage 2"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">ICD Code</label>
              <input
                value={diagForm.icdCode}
                onChange={(e) => setDiagForm({ ...diagForm, icdCode: e.target.value })}
                placeholder="I10"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Severity</label>
              <select
                value={diagForm.severity}
                onChange={(e) => setDiagForm({ ...diagForm, severity: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="Mild">Mild</option>
                <option value="Moderate">Moderate</option>
                <option value="Severe">Severe</option>
                <option value="Critical">Critical</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Clinical Notes
            </label>
            <textarea
              required
              rows={3}
              value={diagForm.notes}
              onChange={(e) => setDiagForm({ ...diagForm, notes: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Updated Nursing / Care Instructions (optional)
            </label>
            <input
              value={diagForm.medicalInstructions}
              onChange={(e) => setDiagForm({ ...diagForm, medicalInstructions: e.target.value })}
              placeholder="Monitor BP every 4 hours; low sodium diet"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowDiagnosisModal(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Save Diagnosis
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Create Prescription */}
      <Modal
        isOpen={showRxModal}
        onClose={() => setShowRxModal(false)}
        title="Issue New Prescription"
      >
        <form onSubmit={handleCreateRx} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Patient</label>
            <select
              required
              value={rxForm.patientId}
              onChange={(e) => setRxForm({ ...rxForm, patientId: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fullName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Medication Name
            </label>
            <input
              required
              value={rxForm.medicationName}
              onChange={(e) => setRxForm({ ...rxForm, medicationName: e.target.value })}
              placeholder="Lisinopril"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Dosage</label>
              <input
                required
                value={rxForm.dosage}
                onChange={(e) => setRxForm({ ...rxForm, dosage: e.target.value })}
                placeholder="10 mg"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Frequency</label>
              <input
                required
                value={rxForm.frequency}
                onChange={(e) => setRxForm({ ...rxForm, frequency: e.target.value })}
                placeholder="Once daily"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Duration</label>
              <input
                required
                value={rxForm.duration}
                onChange={(e) => setRxForm({ ...rxForm, duration: e.target.value })}
                placeholder="30 days"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Administration Instructions
            </label>
            <input
              value={rxForm.instructions}
              onChange={(e) => setRxForm({ ...rxForm, instructions: e.target.value })}
              placeholder="Take in the morning with water"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowRxModal(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
            >
              Issue Prescription
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Update Prescription */}
      <Modal
        isOpen={Boolean(editingRx)}
        onClose={() => setEditingRx(null)}
        title={`Update Prescription — ${editingRx?.medicationName || ''}`}
      >
        <form onSubmit={handleUpdateRx} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Dosage</label>
              <input
                value={editRxForm.dosage}
                onChange={(e) => setEditRxForm({ ...editRxForm, dosage: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Status</label>
              <select
                value={editRxForm.status}
                onChange={(e) => setEditRxForm({ ...editRxForm, status: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="Active">Active</option>
                <option value="Completed">Completed</option>
                <option value="Discontinued">Discontinued</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Frequency</label>
            <input
              value={editRxForm.frequency}
              onChange={(e) => setEditRxForm({ ...editRxForm, frequency: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Instructions</label>
            <input
              value={editRxForm.instructions}
              onChange={(e) => setEditRxForm({ ...editRxForm, instructions: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingRx(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
            >
              Save Prescription
            </button>
          </div>
        </form>
      </Modal>
    </Layout>
  );
}
