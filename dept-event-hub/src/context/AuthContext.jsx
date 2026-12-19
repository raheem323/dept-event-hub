import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { arrayUnion, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, requestPushToken } from '../firebase';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setUser(null);
        setProfile(null);
        setLoading(false);
        return;
      }
      setUser(fbUser);
      const snap = await getDoc(doc(db, 'users', fbUser.uid));
      const data = snap.exists() ? snap.data() : { role: 'student', email: fbUser.email };
      setProfile(data);
      setLoading(false);
    });
    return unsub;
  }, []);

  async function login(email, password, expectedRole = null) {
    const cred = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
    const snap = await getDoc(doc(db, 'users', cred.user.uid));
    const data = snap.exists() ? snap.data() : { role: 'student', email: cred.user.email };
    const actualRole = data.role || 'student';

    if (expectedRole && actualRole !== expectedRole) {
      await signOut(auth);
      const labels = {
        student: 'Student',
        faculty: 'Faculty',
        volunteer: 'Volunteer',
        admin: 'Admin',
      };
      throw new Error(
        `This account is registered as ${labels[actualRole] || actualRole}. Please switch to the "${labels[actualRole] || actualRole}" tab to sign in.`
      );
    }

    setProfile(data);
    return cred;
  }

  async function resetPassword(email) {
    const clean = email.trim().toLowerCase();
    if (!clean) throw new Error('Enter your email address first to receive a password reset link.');
    await sendPasswordResetEmail(auth, clean);
  }

  async function updateUserProfile(updates) {
    if (!user) throw new Error('Not signed in.');
    const allowed = {
      fullName: (updates.fullName ?? profile?.fullName ?? '').trim(),
      rollNumber: (updates.rollNumber ?? profile?.rollNumber ?? '').trim().toUpperCase(),
      department: (updates.department ?? profile?.department ?? '').trim(),
      year: (updates.year ?? profile?.year ?? '').trim(),
      phone: (updates.phone ?? profile?.phone ?? '').trim(),
      collegeName: (updates.collegeName ?? profile?.collegeName ?? '').trim(),
      updatedAt: new Date().toISOString(),
    };
    await updateDoc(doc(db, 'users', user.uid), allowed);
    setProfile((prev) => ({ ...(prev || {}), ...allowed }));
  }

  async function registerStudent({
    email,
    password,
    fullName,
    collegeName,
    rollNumber,
    department,
    year,
    phone,
    isInternal,
  }) {
    const cred = await createUserWithEmailAndPassword(
      auth,
      email.trim().toLowerCase(),
      password
    );
    const userDoc = {
      uid: cred.user.uid,
      email: email.trim().toLowerCase(),
      fullName: fullName.trim(),
      collegeName: collegeName.trim(),
      rollNumber: rollNumber.trim().toUpperCase(),
      department: department.trim(),
      year: year.trim(),
      phone: phone.trim(),
      isInternal: Boolean(isInternal),
      role: 'student',
      fcmTokens: [],
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'users', cred.user.uid), userDoc);
    setProfile(userDoc);
    return cred;
  }

  async function enablePushAlerts() {
    if (!user) return false;
    const token = await requestPushToken();
    if (!token) return false;
    await updateDoc(doc(db, 'users', user.uid), {
      fcmTokens: arrayUnion(token),
    });
    return true;
  }

  async function logout() {
    await signOut(auth);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        role: profile?.role || 'student',
        loading,
        login,
        resetPassword,
        updateUserProfile,
        registerStudent,
        enablePushAlerts,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
