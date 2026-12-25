import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../lib/auth';

const NAV = [
  { to: '/', label: 'الرئيسية', icon: '📊', end: true },
  { to: '/students', label: 'الطلاب', icon: '🎓' },
  { to: '/groups', label: 'المجموعات', icon: '👥' },
  { to: '/attendance', label: 'الحضور', icon: '✅' },
  { to: '/payments', label: 'المدفوعات', icon: '💳' },
  { to: '/assessments', label: 'التقييمات', icon: '📝' },
  { to: '/sms', label: 'الرسائل', icon: '✉️' },
  { to: '/settings', label: 'الإعدادات', icon: '⚙️' },
];

const MOBILE = [NAV[0], NAV[1], NAV[3], NAV[4], NAV[7]];

export function Layout() {
  const { session, logout } = useAuth();
  const status = session?.subscription?.status ?? 'TRIAL';
  const trialDays = session?.subscription?.daysUntilDue ?? 0;

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-logo">ط</div>
          <div>
            <div className="brand-name">{session?.tenant.name ?? 'منصتي'}</div>
            <div className="brand-sub">{session?.user.fullName ?? session?.user.email}</div>
          </div>
        </div>
        {NAV.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}>
            <span>{item.icon}</span>
            <span>{item.label}</span>
          </NavLink>
        ))}
        <div className="nav-footer">
          <div>الحالة: {status === 'TRIAL' ? 'تجربة' : status}</div>
          {status === 'TRIAL' && <div>باقي {trialDays} يوم على السداد</div>}
          <button className="btn ghost small" style={{ marginTop: 8 }} onClick={logout}>
            خروج
          </button>
        </div>
      </aside>

      <main className="main">
        <Outlet />
      </main>

      <nav className="mobile-nav">
        {MOBILE.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => (isActive ? 'active' : '')}>
            <div>{item.icon}</div>
            <div>{item.label}</div>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
