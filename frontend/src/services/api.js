import { auth } from '../config/firebase';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

async function getToken(forceRefresh = false) {
  const user = auth.currentUser;
  if (!user) return null;
  return user.getIdToken(forceRefresh);
}

export async function apiRequest(path, options = {}) {
  const { method = 'GET', body = null, tokenOverride = null, forceRefresh = false } = options;
  const token = tokenOverride || (await getToken(forceRefresh));

  const headers = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { detail: text };
  }

  if (!response.ok) {
    const message =
      (data && (data.detail || data.message)) ||
      (response.status === 403
        ? 'Access Denied: You do not have permission to access this resource.'
        : `Request failed with status ${response.status}`);
    throw new ApiError(message, response.status, data);
  }

  return data;
}

export const api = {
  // Auth
  registerPatient: (payload, tokenOverride) =>
    apiRequest('/api/auth/register', { method: 'POST', body: payload, tokenOverride }),
  getMe: (forceRefresh = false) => apiRequest('/api/auth/me', { forceRefresh }),
  verifyRouteAccess: (targetRole) => apiRequest(`/api/auth/verify-access/${targetRole}`),
  probeRestrictedAccess: () => apiRequest('/api/auth/probe-restricted', { method: 'POST' }),

  // Admin
  getAdminStats: () => apiRequest('/api/admin/stats'),
  getPermissionsCatalog: () => apiRequest('/api/admin/permissions-catalog'),
  listUsers: () => apiRequest('/api/admin/users'),
  createUser: (payload) => apiRequest('/api/admin/users', { method: 'POST', body: payload }),
  updateUser: (uid, payload) =>
    apiRequest(`/api/admin/users/${uid}`, { method: 'PATCH', body: payload }),
  assignUserRole: (uid, role) =>
    apiRequest(`/api/admin/users/${uid}/role`, { method: 'PATCH', body: { role } }),
  updateUserPermissions: (uid, permissions) =>
    apiRequest(`/api/admin/users/${uid}/permissions`, {
      method: 'PATCH',
      body: { permissions },
    }),
  deactivateUser: (uid) => apiRequest(`/api/admin/users/${uid}/deactivate`, { method: 'POST' }),
  activateUser: (uid) => apiRequest(`/api/admin/users/${uid}/activate`, { method: 'POST' }),
  assignCareTeam: (patientId, payload) =>
    apiRequest(`/api/admin/patients/${patientId}/assign`, { method: 'PATCH', body: payload }),
  getAuditLogs: (limit = 100) => apiRequest(`/api/admin/audit-logs?limit=${limit}`),

  // Patients & Clinical Records
  listPatients: () => apiRequest('/api/patients'),
  getPatient: (patientId) => apiRequest(`/api/patients/${patientId}`),
  recordVitals: (patientId, payload) =>
    apiRequest(`/api/patients/${patientId}/vitals`, { method: 'POST', body: payload }),
  updatePatientStatus: (patientId, payload) =>
    apiRequest(`/api/patients/${patientId}/status`, { method: 'PATCH', body: payload }),
  addDiagnosis: (patientId, payload) =>
    apiRequest(`/api/patients/${patientId}/diagnosis`, { method: 'POST', body: payload }),

  // Prescriptions
  listPrescriptions: () => apiRequest('/api/prescriptions'),
  createPrescription: (payload) =>
    apiRequest('/api/prescriptions', { method: 'POST', body: payload }),
  updatePrescription: (prescriptionId, payload) =>
    apiRequest(`/api/prescriptions/${prescriptionId}`, { method: 'PATCH', body: payload }),

  // Appointments
  listAppointments: () => apiRequest('/api/appointments'),
  createAppointment: (payload) =>
    apiRequest('/api/appointments', { method: 'POST', body: payload }),
  updateAppointment: (appointmentId, payload) =>
    apiRequest(`/api/appointments/${appointmentId}`, { method: 'PATCH', body: payload }),
};
