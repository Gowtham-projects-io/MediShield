import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onIdTokenChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { auth } from '../config/firebase';
import { api } from '../services/api';

export const DEMO_ACCOUNTS = {
  admin: {
    role: 'admin',
    label: 'Admin',
    name: 'Elena Vance',
    email: 'admin@medishield.demo',
    password: 'DemoUser#2026',
    subtitle: 'System Administrator',
  },
  doctor: {
    role: 'doctor',
    label: 'Doctor',
    name: 'Dr. Marcus Chen',
    email: 'doctor@medishield.demo',
    password: 'DemoUser#2026',
    subtitle: 'Cardiology Attending',
  },
  nurse: {
    role: 'nurse',
    label: 'Nurse',
    name: 'Sarah Jenkins, RN',
    email: 'nurse@medishield.demo',
    password: 'DemoUser#2026',
    subtitle: 'ICU Charge Nurse',
  },
  patient: {
    role: 'patient',
    label: 'Patient',
    name: 'Liam Patel',
    email: 'patient@medishield.demo',
    password: 'DemoUser#2026',
    subtitle: 'Outpatient Portal',
  },
};

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [patientId, setPatientId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [switchingRole, setSwitchingRole] = useState(false);
  const [authError, setAuthError] = useState('');
  const isRegisteringRef = useRef(false);

  const syncServerProfile = useCallback(async (fbUser, forceRefresh = false) => {
    if (!fbUser) {
      setProfile(null);
      setPatientId(null);
      return null;
    }
    try {
      const res = await api.getMe(forceRefresh);
      setProfile(res.user);
      setPatientId(res.patientId || null);
      setAuthError('');
      return res.user;
    } catch (err) {
      setProfile(null);
      setPatientId(null);
      setAuthError(err.message || 'Failed to verify session with server.');
      return null;
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onIdTokenChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (isRegisteringRef.current) {
        setLoading(false);
        return;
      }
      if (fbUser) {
        await syncServerProfile(fbUser, false);
      } else {
        setProfile(null);
        setPatientId(null);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, [syncServerProfile]);

  const login = async (email, password) => {
    setAuthError('');
    const cred = await signInWithEmailAndPassword(auth, email, password);
    await cred.user.getIdToken(true);
    const verified = await syncServerProfile(cred.user, true);
    if (!verified) {
      throw new Error('Unable to load verified user role profile.');
    }
    return verified;
  };

  const registerPatient = async ({
    email,
    password,
    displayName,
    phone,
    dateOfBirth,
    bloodGroup,
    allergies,
    emergencyContact,
  }) => {
    setAuthError('');
    isRegisteringRef.current = true;
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName });
      const initialToken = await cred.user.getIdToken(true);

      // Server strictly assigns 'patient' role and rejects any role injection
      await api.registerPatient(
        {
          displayName,
          phone,
          dateOfBirth,
          bloodGroup,
          allergies: allergies
            ? allergies
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
            : [],
          emergencyContact,
        },
        initialToken
      );

      // Refresh ID token to receive custom claim { role: 'patient' }
      await cred.user.getIdToken(true);
      return await syncServerProfile(cred.user, true);
    } finally {
      isRegisteringRef.current = false;
    }
  };

  const switchDemoRole = async (roleKey, onSuccessNavigate) => {
    const demo = DEMO_ACCOUNTS[roleKey];
    if (!demo) throw new Error(`Unknown demo role: ${roleKey}`);
    setSwitchingRole(true);
    try {
      const verified = await login(demo.email, demo.password);
      if (onSuccessNavigate) {
        onSuccessNavigate(`/${verified.role}`);
      }
      return verified;
    } finally {
      setSwitchingRole(false);
    }
  };

  const logout = async () => {
    await signOut(auth);
    setProfile(null);
    setPatientId(null);
    setAuthError('');
  };

  const value = {
    firebaseUser,
    user: profile,
    patientId,
    loading,
    switchingRole,
    authError,
    login,
    registerPatient,
    switchDemoRole,
    logout,
    refreshAuth: () => syncServerProfile(auth.currentUser, true),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
