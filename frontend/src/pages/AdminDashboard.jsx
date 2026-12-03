import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Activity,
  CheckCircle2,
  Edit3,
  HeartPulse,
  KeyRound,
  Plus,
  RefreshCw,
  Shield,
  Stethoscope,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import Layout from '../components/Layout';
import Modal from '../components/Modal';
import StatusBadge from '../components/StatusBadge';
import { api } from '../services/api';

export default function AdminDashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'overview';

  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [patients, setPatients] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [allPermissions, setAllPermissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null);

  // Modals
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [permsUser, setPermsUser] = useState(null);
  const [assignPatient, setAssignPatient] = useState(null);
  const [selectedPatientDetail, setSelectedPatientDetail] = useState(null);

  // Forms
  const [newUserForm, setNewUserForm] = useState({
    displayName: '',
    email: '',
    password: '',
    role: 'doctor',
    department: 'Cardiology',
    specialization: '',
    phone: '',
  });
  const [editUserForm, setEditUserForm] = useState({
    displayName: '',
    department: '',
    specialization: '',
    phone: '',
  });
  const [selectedPerms, setSelectedPerms] = useState([]);
  const [careTeamForm, setCareTeamForm] = useState({
    assignedDoctorId: '',
    assignedNurseId: '',
  });
  const [auditFilter, setAuditFilter] = useState('all');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [statsRes, usersRes, patientsRes, logsRes, permsRes] = await Promise.all([
        api.getAdminStats(),
        api.listUsers(),
        api.listPatients(),
        api.getAuditLogs(100),
        api.getPermissionsCatalog(),
      ]);
      setStats(statsRes);
      setUsers(usersRes.users || []);
      setPatients(patientsRes.patients || []);
      setAuditLogs(logsRes.auditLogs || []);
      setAllPermissions(permsRes.allPermissions || []);
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const doctors = users.filter((u) => u.role === 'doctor' && u.isActive);
  const nurses = users.filter((u) => u.role === 'nurse' && u.isActive);

  const handleCreateUser = async (e) => {
    e.preventDefault();
    try {
      await api.createUser(newUserForm);
      setShowCreateUser(false);
      setNewUserForm({
        displayName: '',
        email: '',
        password: '',
        role: 'doctor',
        department: 'Cardiology',
        specialization: '',
        phone: '',
      });
      setFeedback({ type: 'success', message: 'User account provisioned in Firebase Auth & Firestore.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  };

  const handleEditUserSubmit = async (e) => {
    e.preventDefault();
    if (!editingUser) return;
    try {
      await api.updateUser(editingUser.uid, editUserForm);
      setEditingUser(null);
      setFeedback({ type: 'success', message: 'User profile updated.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  };

  const handleRoleChange = async (uid, role) => {
    try {
      await api.assignUserRole(uid, role);
      setFeedback({
        type: 'success',
        message: `Role updated to "${role}" via Firebase Admin custom claims.`,
      });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  };

  const handleToggleActive = async (targetUser) => {
    try {
      if (targetUser.isActive) {
        await api.deactivateUser(targetUser.uid);
        setFeedback({ type: 'success', message: `Deactivated ${targetUser.displayName}.` });
      } else {
        await api.activateUser(targetUser.uid);
        setFeedback({ type: 'success', message: `Reactivated ${targetUser.displayName}.` });
      }
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  };

  const handleSavePermissions = async () => {
    if (!permsUser) return;
    try {
      await api.updateUserPermissions(permsUser.uid, selectedPerms);
      setPermsUser(null);
      setFeedback({ type: 'success', message: 'Granular user permissions updated.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  };

  const handleAssignCareTeam = async (e) => {
    e.preventDefault();
    if (!assignPatient) return;
    try {
      await api.assignCareTeam(assignPatient.id, careTeamForm);
      setAssignPatient(null);
      setFeedback({ type: 'success', message: 'Care team assignment saved.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  };

  const filteredLogs = auditLogs.filter((log) =>
    auditFilter === 'all' ? true : log.status === auditFilter
  );

  return (
    <Layout
      title="Admin Security & Operations Console"
      subtitle="Manage clinical accounts, RBAC role claims, granular permissions, and immutable audit trails"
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

      {/* Navigation Tabs */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'users', label: `Users & Permissions (${users.length})` },
            { id: 'patients', label: `Patients (${patients.length})` },
            { id: 'audit', label: `Audit Logs (${auditLogs.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSearchParams(tab.id === 'overview' ? {} : { tab: tab.id })}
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

        <div className="flex gap-2">
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowCreateUser(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            Add User
          </button>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Doctors
            </span>
            <div className="rounded-lg bg-emerald-50 p-2 text-emerald-600">
              <Stethoscope className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-bold text-slate-900">{stats?.doctors ?? 0}</div>
          <p className="mt-1 text-xs text-slate-500">Attending & specialty physicians</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Nurses
            </span>
            <div className="rounded-lg bg-teal-50 p-2 text-teal-600">
              <UserCheck className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-bold text-slate-900">{stats?.nurses ?? 0}</div>
          <p className="mt-1 text-xs text-slate-500">Active clinical care nursing staff</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Patients
            </span>
            <div className="rounded-lg bg-emerald-50 p-2 text-emerald-600">
              <HeartPulse className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-bold text-slate-900">{stats?.patients ?? 0}</div>
          <p className="mt-1 text-xs text-slate-500">
            {stats?.patientRecords ?? 0} active medical records
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Security Audit Events
            </span>
            <div className="rounded-lg bg-teal-50 p-2 text-teal-600">
              <Shield className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-bold text-slate-900">{stats?.auditLogs ?? 0}</div>
          <p className="mt-1 text-xs text-rose-600">
            {stats?.deniedAttempts ?? 0} blocked unauthorized attempts
          </p>
        </div>
      </div>

      {/* Tab Content: Users & Permissions */}
      {(activeTab === 'overview' || activeTab === 'users') && (
        <section className="mb-6 rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-6 py-4">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-teal-600" />
              <h2 className="text-base font-bold text-slate-900">
                User Accounts, Roles & Permission Control
              </h2>
            </div>
            <span className="text-xs text-slate-500">
              Role updates sync Firebase Custom Claims + Firestore
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3">User</th>
                  <th className="px-6 py-3">Department</th>
                  <th className="px-6 py-3">Assigned Role</th>
                  <th className="px-6 py-3">Permissions</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.uid} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3.5">
                      <div className="font-semibold text-slate-900">{u.displayName}</div>
                      <div className="text-xs text-slate-500">{u.email}</div>
                    </td>
                    <td className="px-6 py-3.5 text-xs text-slate-600">
                      <div>{u.department || 'General'}</div>
                      {u.specialization && (
                        <div className="text-slate-400">{u.specialization}</div>
                      )}
                    </td>
                    <td className="px-6 py-3.5">
                      <select
                        value={u.role}
                        onChange={(e) => handleRoleChange(u.uid, e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold capitalize text-slate-800 focus:border-teal-600 focus:outline-none"
                      >
                        <option value="admin">Admin</option>
                        <option value="doctor">Doctor</option>
                        <option value="nurse">Nurse</option>
                        <option value="patient">Patient</option>
                      </select>
                    </td>
                    <td className="px-6 py-3.5">
                      <button
                        type="button"
                        onClick={() => {
                          setPermsUser(u);
                          setSelectedPerms(u.permissions || []);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-100"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        {(u.permissions || []).length} perms
                      </button>
                    </td>
                    <td className="px-6 py-3.5">
                      <StatusBadge status={u.isActive ? 'Active' : 'Discontinued'} />
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingUser(u);
                            setEditUserForm({
                              displayName: u.displayName || '',
                              department: u.department || '',
                              specialization: u.specialization || '',
                              phone: u.phone || '',
                            });
                          }}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title="Edit user"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(u)}
                          className={`rounded-lg border p-1.5 ${
                            u.isActive
                              ? 'border-rose-200 text-rose-600 hover:bg-rose-50'
                              : 'border-emerald-200 text-emerald-600 hover:bg-emerald-50'
                          }`}
                          title={u.isActive ? 'Deactivate user' : 'Reactivate user'}
                        >
                          {u.isActive ? (
                            <UserMinus className="h-3.5 w-3.5" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Tab Content: Patients */}
      {(activeTab === 'overview' || activeTab === 'patients') && (
        <section className="mb-6 rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
            <div className="flex items-center gap-2">
              <HeartPulse className="h-5 w-5 text-emerald-600" />
              <h2 className="text-base font-bold text-slate-900">
                Patient Records & Care Team Assignments
              </h2>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3">Patient</th>
                  <th className="px-6 py-3">Room / Blood</th>
                  <th className="px-6 py-3">Assigned Doctor</th>
                  <th className="px-6 py-3">Assigned Nurse</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {patients.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3.5">
                      <div className="font-semibold text-slate-900">{p.fullName}</div>
                      <div className="text-xs text-slate-500">DOB: {p.dateOfBirth}</div>
                    </td>
                    <td className="px-6 py-3.5 text-xs text-slate-600">
                      <div>Room {p.roomNumber || 'N/A'}</div>
                      <div className="font-semibold text-teal-700">{p.bloodGroup}</div>
                    </td>
                    <td className="px-6 py-3.5 text-xs text-slate-700">
                      {p.assignedDoctorName || 'Unassigned'}
                    </td>
                    <td className="px-6 py-3.5 text-xs text-slate-700">
                      {p.assignedNurseName || 'Unassigned'}
                    </td>
                    <td className="px-6 py-3.5">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <div className="inline-flex gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedPatientDetail(p)}
                          className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAssignPatient(p);
                            setCareTeamForm({
                              assignedDoctorId: p.assignedDoctorId || '',
                              assignedNurseId: p.assignedNurseId || '',
                            });
                          }}
                          className="rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-100"
                        >
                          Assign Team
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Tab Content: Audit Logs */}
      {(activeTab === 'overview' || activeTab === 'audit') && (
        <section className="rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
            <div className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-teal-600" />
              <h2 className="text-base font-bold text-slate-900">
                System Activity & Security Audit Logs
              </h2>
            </div>
            <div className="flex gap-1.5">
              {['all', 'allowed', 'denied'].map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setAuditFilter(status)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold capitalize ${
                    auditFilter === status
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3">Timestamp</th>
                  <th className="px-6 py-3">Actor</th>
                  <th className="px-6 py-3">Action</th>
                  <th className="px-6 py-3">Resource</th>
                  <th className="px-6 py-3">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.slice(0, 30).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-6 py-3 font-mono text-slate-500">
                      {log.timestamp ? new Date(log.timestamp).toLocaleString() : '—'}
                    </td>
                    <td className="px-6 py-3">
                      <div className="font-medium text-slate-900">{log.actorEmail}</div>
                      <div className="capitalize text-slate-500">{log.actorRole}</div>
                    </td>
                    <td className="px-6 py-3 font-mono font-semibold text-slate-800">
                      {log.action}
                    </td>
                    <td className="px-6 py-3 text-slate-600">
                      {log.resourceType} / {log.resourceId}
                    </td>
                    <td className="px-6 py-3">
                      <StatusBadge status={log.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Modal: Create User */}
      <Modal
        isOpen={showCreateUser}
        onClose={() => setShowCreateUser(false)}
        title="Provision New Healthcare User"
        subtitle="Creates Firebase Auth account, assigns custom role claim, and writes Firestore profile"
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Full Name</label>
            <input
              required
              value={newUserForm.displayName}
              onChange={(e) => setNewUserForm({ ...newUserForm, displayName: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Email</label>
              <input
                type="email"
                required
                value={newUserForm.email}
                onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Initial Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={newUserForm.password}
                onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Role</label>
              <select
                value={newUserForm.role}
                onChange={(e) => setNewUserForm({ ...newUserForm, role: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="doctor">Doctor</option>
                <option value="nurse">Nurse</option>
                <option value="patient">Patient</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Department</label>
              <input
                value={newUserForm.department}
                onChange={(e) => setNewUserForm({ ...newUserForm, department: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Specialization
              </label>
              <input
                value={newUserForm.specialization}
                onChange={(e) =>
                  setNewUserForm({ ...newUserForm, specialization: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Phone</label>
              <input
                value={newUserForm.phone}
                onChange={(e) => setNewUserForm({ ...newUserForm, phone: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreateUser(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
            >
              <UserPlus className="h-4 w-4" />
              Create User
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Edit User */}
      <Modal
        isOpen={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        title={`Edit User: ${editingUser?.displayName || ''}`}
      >
        <form onSubmit={handleEditUserSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Display Name</label>
            <input
              required
              value={editUserForm.displayName}
              onChange={(e) => setEditUserForm({ ...editUserForm, displayName: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Department</label>
            <input
              value={editUserForm.department}
              onChange={(e) => setEditUserForm({ ...editUserForm, department: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Specialization
            </label>
            <input
              value={editUserForm.specialization}
              onChange={(e) =>
                setEditUserForm({ ...editUserForm, specialization: e.target.value })
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Phone</label>
            <input
              value={editUserForm.phone}
              onChange={(e) => setEditUserForm({ ...editUserForm, phone: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingUser(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
            >
              Save Changes
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Manage User Permissions */}
      <Modal
        isOpen={Boolean(permsUser)}
        onClose={() => setPermsUser(null)}
        title={`Manage Permissions: ${permsUser?.displayName || ''}`}
        subtitle={`Current role: ${permsUser?.role || ''}`}
        maxWidth="max-w-2xl"
      >
        <div className="grid max-h-80 gap-2 overflow-y-auto sm:grid-cols-2">
          {allPermissions.map((perm) => {
            const checked = selectedPerms.includes(perm);
            return (
              <label
                key={perm}
                className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-medium ${
                  checked
                    ? 'border-teal-300 bg-teal-50 text-teal-900'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    setSelectedPerms((prev) =>
                      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
                    )
                  }
                  className="rounded border-slate-300 text-teal-600"
                />
                <span className="font-mono">{perm}</span>
              </label>
            );
          })}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setPermsUser(null)}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSavePermissions}
            className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
          >
            Apply Permissions
          </button>
        </div>
      </Modal>

      {/* Modal: Assign Care Team */}
      <Modal
        isOpen={Boolean(assignPatient)}
        onClose={() => setAssignPatient(null)}
        title={`Assign Care Team: ${assignPatient?.fullName || ''}`}
        subtitle="Controls which Doctor and Nurse can view and update this patient's records"
      >
        <form onSubmit={handleAssignCareTeam} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Assigned Doctor
            </label>
            <select
              value={careTeamForm.assignedDoctorId}
              onChange={(e) =>
                setCareTeamForm({ ...careTeamForm, assignedDoctorId: e.target.value })
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Unassigned</option>
              {doctors.map((d) => (
                <option key={d.uid} value={d.uid}>
                  {d.displayName} ({d.department})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Assigned Nurse
            </label>
            <select
              value={careTeamForm.assignedNurseId}
              onChange={(e) =>
                setCareTeamForm({ ...careTeamForm, assignedNurseId: e.target.value })
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Unassigned</option>
              {nurses.map((n) => (
                <option key={n.uid} value={n.uid}>
                  {n.displayName} ({n.department})
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAssignPatient(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
            >
              Save Assignment
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Patient Overview */}
      <Modal
        isOpen={Boolean(selectedPatientDetail)}
        onClose={() => setSelectedPatientDetail(null)}
        title={selectedPatientDetail?.fullName || 'Patient Record'}
        subtitle={`Room ${selectedPatientDetail?.roomNumber || 'N/A'} • Blood Group ${
          selectedPatientDetail?.bloodGroup || '—'
        }`}
      >
        {selectedPatientDetail && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3.5 text-xs">
              <div>
                <span className="text-slate-500">Status:</span>{' '}
                <StatusBadge status={selectedPatientDetail.status} />
              </div>
              <div>
                <span className="text-slate-500">Allergies:</span>{' '}
                <span className="font-semibold text-slate-800">
                  {(selectedPatientDetail.allergies || []).join(', ') || 'None'}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Doctor:</span>{' '}
                <span className="font-semibold text-slate-800">
                  {selectedPatientDetail.assignedDoctorName}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Nurse:</span>{' '}
                <span className="font-semibold text-slate-800">
                  {selectedPatientDetail.assignedNurseName}
                </span>
              </div>
            </div>
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Latest Vitals
              </h4>
              <p className="mt-1 text-xs text-slate-700">
                Temp: {selectedPatientDetail.latestVitals?.temperature}°C • Pulse:{' '}
                {selectedPatientDetail.latestVitals?.pulse} bpm • BP:{' '}
                {selectedPatientDetail.latestVitals?.bloodPressure}
              </p>
            </div>
          </div>
        )}
      </Modal>
    </Layout>
  );
}
