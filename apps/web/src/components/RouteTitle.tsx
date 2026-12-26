import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const APP_NAME = 'منصة إدارة الطلاب';

const TITLES: Array<{ path: string; title: string }> = [
  { path: '/admin/login', title: 'دخول المنصة' },
  { path: '/admin', title: 'لوحة المنصة' },
  { path: '/login', title: 'تسجيل الدخول' },
  { path: '/register', title: 'إنشاء حساب' },
  { path: '/students/', title: 'ملف الطالب' },
  { path: '/students', title: 'الطلاب' },
  { path: '/groups', title: 'المجموعات' },
  { path: '/attendance/', title: 'جلسة الحضور' },
  { path: '/attendance', title: 'الحضور' },
  { path: '/payments', title: 'المدفوعات' },
  { path: '/assessments', title: 'التقييمات' },
  { path: '/sms', title: 'الرسائل' },
  { path: '/settings', title: 'الإعدادات' },
  { path: '/', title: 'الرئيسية' },
];

export function RouteTitle() {
  const { pathname } = useLocation();

  useEffect(() => {
    const match = TITLES.find((entry) => entry.path === pathname) ?? TITLES.find((entry) => entry.path !== '/' && pathname.startsWith(entry.path));
    document.title = match ? `${match.title} · ${APP_NAME}` : APP_NAME;
  }, [pathname]);

  return null;
}
