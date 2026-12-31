import React from 'react';
import { Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Navbar from './components/Navbar';
import PublicHomePage from './pages/PublicHomePage';
import LoginPage from './pages/LoginPage';
import StudentDashboard from './pages/StudentDashboard';
import CoordinatorDashboard from './pages/CoordinatorDashboard';
import AdminDashboard from './pages/AdminDashboard';
import VerifyCertificatePage from './pages/VerifyCertificatePage';
import JudgePortalPage from './pages/JudgePortalPage';

function DashboardRouter() {
  const { user, role, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-obsidian flex items-center justify-center text-sm text-zinc-400">
        Loading portal...
      </div>
    );
  }
  if (!user) return <PublicHomePage />;

  return (
    <div className="min-h-screen bg-obsidian text-zinc-100">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        {role === 'admin' && <AdminDashboard />}
        {(role === 'faculty' || role === 'volunteer') && <CoordinatorDashboard />}
        {role === 'student' && <StudentDashboard />}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/verify/:certId" element={<VerifyCertificatePage />} />
      <Route path="/judge/:eventId" element={<JudgePortalPage />} />
      <Route path="/*" element={<DashboardRouter />} />
    </Routes>
  );
}
