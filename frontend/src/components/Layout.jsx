import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  Calendar,
  ClipboardList,
  FileText,
  HeartPulse,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Shield,
  Stethoscope,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import RoleSwitcherBanner from './RoleSwitcherBanner';

const ROLE_NAV_ITEMS = {
  admin: [
    { label: 'Admin Overview', to: '/admin', icon: LayoutDashboard },
    { label: 'User & Role Control', to: '/admin?tab=users', icon: Users },
    { label: 'Patient Directory', to: '/admin?tab=patients', icon: HeartPulse },
    { label: 'Audit Logs', to: '/admin?tab=audit', icon: Shield },
  ],
  doctor: [
    { label: 'Assigned Patients', to: '/doctor', icon: Stethoscope },
    { label: 'Prescriptions', to: '/doctor?tab=prescriptions', icon: ClipboardList },
    { label: 'Appointments', to: '/doctor?tab=appointments', icon: Calendar },
  ],
  nurse: [
    { label: 'Assigned Care Ward', to: '/nurse', icon: Activity },
    { label: 'Medical Instructions', to: '/nurse?tab=instructions', icon: FileText },
  ],
  patient: [
    { label: 'My Health Records', to: '/patient', icon: HeartPulse },
    { label: 'My Prescriptions', to: '/patient?tab=prescriptions', icon: ClipboardList },
    { label: 'My Appointments', to: '/patient?tab=appointments', icon: Calendar },
  ],
};

const ALL_DASHBOARD_ROUTES = [
  { role: 'admin', label: 'Admin Portal', path: '/admin' },
  { role: 'doctor', label: 'Doctor Portal', path: '/doctor' },
  { role: 'nurse', label: 'Nurse Portal', path: '/nurse' },
  { role: 'patient', label: 'Patient Portal', path: '/patient' },
];

export default function Layout({ children, title, subtitle }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navItems = ROLE_NAV_ITEMS[user?.role] || [];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-white text-slate-900 lg:flex">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white shadow-sm">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <div className="text-base font-bold tracking-tight text-slate-900">MediShield</div>
              <div className="text-xs font-medium text-teal-700">Healthcare RBAC</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Active Role Badge */}
        <div className="mx-4 mt-5 rounded-xl border border-emerald-100 bg-emerald-50/70 p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
            Verified Role
          </div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-sm font-bold capitalize text-slate-900">{user?.role}</span>
            <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-teal-700 shadow-2xs">
              Active
            </span>
          </div>
          <div className="mt-1 truncate text-xs text-slate-600">{user?.displayName}</div>
        </div>

        {/* Role-Specific Navigation */}
        <div className="mt-6 flex-1 overflow-y-auto px-4">
          <div className="px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Permitted Workspace
          </div>
          <nav className="mt-2 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setSidebarOpen(false)}
                  className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-emerald-50 hover:text-emerald-800"
                >
                  <Icon className="h-4 w-4 text-teal-600" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          {/* RBAC Route Boundary Tester */}
          <div className="mt-8 border-t border-slate-100 pt-5">
            <div className="px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Test Route Permissions
            </div>
            <p className="mt-1 px-2 text-[11px] text-slate-500">
              Try opening any portal to verify unauthorized access denial.
            </p>
            <div className="mt-2 space-y-1">
              {ALL_DASHBOARD_ROUTES.map((route) => {
                const permitted = user?.role === route.role;
                return (
                  <button
                    key={route.path}
                    type="button"
                    onClick={() => {
                      setSidebarOpen(false);
                      navigate(route.path);
                    }}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium transition ${
                      permitted
                        ? 'bg-teal-50 text-teal-800'
                        : 'text-slate-500 hover:bg-rose-50 hover:text-rose-700'
                    }`}
                  >
                    <span>{route.label}</span>
                    {!permitted && <Lock className="h-3.5 w-3.5 text-slate-400" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="border-t border-slate-100 p-4">
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <LogOut className="h-4 w-4 text-slate-500" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col bg-slate-50/50">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/95 px-6 py-4 backdrop-blur-xs">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-lg font-bold text-slate-900 sm:text-xl">{title}</h1>
              {subtitle && <p className="text-xs text-slate-500 sm:text-sm">{subtitle}</p>}
            </div>
          </div>

          <div className="hidden items-center gap-3 sm:flex">
            <div className="text-right">
              <div className="text-sm font-semibold text-slate-900">{user?.displayName}</div>
              <div className="text-xs text-slate-500">{user?.email}</div>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-teal-600 text-sm font-bold text-white">
              {user?.displayName?.slice(0, 2).toUpperCase() || 'MS'}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          <RoleSwitcherBanner />
          {children}
        </main>
      </div>
    </div>
  );
}
