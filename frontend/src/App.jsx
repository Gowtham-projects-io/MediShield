import React, { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { api } from './services/api';
import Layout from './components/Layout';
import AccessDenied from './components/AccessDenied';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import AdminDashboard from './pages/AdminDashboard';
import DoctorDashboard from './pages/DoctorDashboard';
import NurseDashboard from './pages/NurseDashboard';
import PatientDashboard from './pages/PatientDashboard';

function RoleProtectedRoute({ requiredRole, children }) {
  const { user, loading, switchingRole } = useAuth();
  const [serverAllowed, setServerAllowed] = useState(null);

  useEffect(() => {
    let active = true;
    if (switchingRole) {
      return undefined;
    }
    if (!user) {
      setServerAllowed(false);
      return undefined;
    }

    setServerAllowed(null);
    api
      .verifyRouteAccess(requiredRole)
      .then((res) => {
        if (active) setServerAllowed(Boolean(res?.authorized));
      })
      .catch(() => {
        if (active) setServerAllowed(false);
      });

    return () => {
      active = false;
    };
  }, [user, requiredRole, switchingRole]);

  if (loading || switchingRole || (user && serverAllowed === null)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <div className="flex items-center gap-3 text-sm font-medium text-teal-700">
          <Loader2 className="h-5 w-5 animate-spin" />
          Verifying Firebase token & server RBAC permissions...
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.role !== requiredRole || serverAllowed === false) {
    return (
      <Layout
        title="Authorization Check"
        subtitle="Server-side RBAC enforcement prevented access"
      >
        <AccessDenied attemptedResource={`/${requiredRole} dashboard`} serverVerified />
      </Layout>
    );
  }

  return children;
}

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <Loader2 className="h-6 w-6 animate-spin text-teal-600" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={`/${user.role}`} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter
        basename={import.meta.env.BASE_URL}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route
            path="/admin"
            element={
              <RoleProtectedRoute requiredRole="admin">
                <AdminDashboard />
              </RoleProtectedRoute>
            }
          />
          <Route
            path="/doctor"
            element={
              <RoleProtectedRoute requiredRole="doctor">
                <DoctorDashboard />
              </RoleProtectedRoute>
            }
          />
          <Route
            path="/nurse"
            element={
              <RoleProtectedRoute requiredRole="nurse">
                <NurseDashboard />
              </RoleProtectedRoute>
            }
          />
          <Route
            path="/patient"
            element={
              <RoleProtectedRoute requiredRole="patient">
                <PatientDashboard />
              </RoleProtectedRoute>
            }
          />

          <Route path="*" element={<HomeRedirect />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
