import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../lib/auth';

const NAV = [
  { to: '/', label: 'الرئيسية', end: true },
  { to: '/students', label: 'الطلاب' },
  { to: '/groups', label: 'المجموعات' },
  { to: '/attendance', label: 'الحضور' },
  { to: '/payments', label: 'المدفوعات' },
  { to: '/assessments', label: 'التقييمات' },
  { to: '/sms', label: 'الرسائل' },
  { to: '/settings', label: 'الإعدادات' },
];

const MOBILE = [NAV[0], NAV[1], NAV[3], NAV[4], NAV[7]];

export function Layout() {
  const { session, logout } = useAuth();
  const status = session?.subscription?.status ?? 'TRIAL';
  const trialDays = session?.subscription?.daysUntilDue ?? 0;

  return (
    <div className="layout">
      <a className="skip-link" href="#main">تخطَّ إلى المحتوى</a>
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-logo">ط</div>
          <div>
            <div className="brand-name">{session?.tenant.name ?? 'منصتي'}</div>
            <div className="brand-sub">{session?.user.fullName ?? session?.user.email}</div>
          </div>
        </div>
        <nav className="sidebar-nav" aria-label="القائمة الرئيسية">
        {NAV.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}>
            <span className="nav-dot" />
            <span>{item.label}</span>
          </NavLink>
        ))}
        </nav>
        <div className="nav-footer">
          <div>الحالة: {status === 'TRIAL' ? 'تجربة' : status}</div>
          {status === 'TRIAL' && <div>باقي {trialDays} يوم على السداد</div>}
          <button className="btn ghost small" style={{ marginTop: 8 }} onClick={logout} aria-label="تسجيل الخروج">
            خروج
          </button>
        </div>
      </aside>

      <main className="main" id="main">
        <Outlet />
      </main>

      <nav className="mobile-nav" aria-label="التنقل السريع">
        {MOBILE.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => (isActive ? 'active' : '')}>
            <div>{item.label}</div>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
