import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../config/firebase';

/**
 * Subscribe to real-time patient documents using Firestore Security Rules.
 * Notice queries are explicitly scoped so Firestore rules validate role & assignment.
 */
export function subscribeToScopedPatients(user, onData, onError) {
  if (!user) return () => {};

  let q;
  const col = collection(db, 'patients');

  if (user.role === 'admin') {
    q = query(col);
  } else if (user.role === 'doctor') {
    q = query(col, where('assignedDoctorId', '==', user.uid));
  } else if (user.role === 'nurse') {
    q = query(col, where('assignedNurseId', '==', user.uid));
  } else {
    q = query(col, where('userId', '==', user.uid));
  }

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}
