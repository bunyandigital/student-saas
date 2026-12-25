import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { useAuth } from './lib/auth';
import { LoginPage } from './pages/Login';
import { RegisterPage } from './pages/Register';
import { DashboardPage } from './pages/Dashboard';
import { StudentsPage } from './pages/Students';
import { StudentDetailPage } from './pages/StudentDetail';
import { GroupsPage } from './pages/Groups';
import { AttendancePage } from './pages/Attendance';
import { SessionPage } from './pages/Session';
import { PaymentsPage } from './pages/Payments';
import { AssessmentsPage } from './pages/Assessments';
import { SmsPage } from './pages/Sms';
import { SettingsPage } from './pages/Settings';
import { SuperAdminLoginPage } from './pages/SuperAdminLogin';
import { SuperAdminPage } from './pages/SuperAdmin';

function Protected({ children }: { children: React.ReactNode }) {
  const { session, loading } = useAuth();
  if (loading) return <div className="center" style={{ minHeight: '60vh' }}>جارٍ التحميل…</div>;
  if (!session) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/admin/login" element={<SuperAdminLoginPage />} />
      <Route path="/admin" element={<SuperAdminPage />} />
      <Route
        element={
          <Protected>
            <Layout />
          </Protected>
        }
      >
        <Route path="/" element={<DashboardPage />} />
        <Route path="/students" element={<StudentsPage />} />
        <Route path="/students/:id" element={<StudentDetailPage />} />
        <Route path="/groups" element={<GroupsPage />} />
        <Route path="/attendance" element={<AttendancePage />} />
        <Route path="/attendance/:id" element={<SessionPage />} />
        <Route path="/payments" element={<PaymentsPage />} />
        <Route path="/assessments" element={<AssessmentsPage />} />
        <Route path="/sms" element={<SmsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
