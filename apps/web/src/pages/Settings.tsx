import { useEffect, useState } from 'react';
import { api, errorMessage, formatDate, formatMoney, STATUS_LABELS } from '../lib/api';
import { useAuth } from '../lib/auth';

export function SettingsPage() {
  const { session, refresh, logout } = useAuth();
  const [settings, setSettings] = useState<any>(null);
  const [billing, setBilling] = useState<any>(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' });

  const load = async () => {
    try {
      const [settingsResponse, billingResponse] = await Promise.all([
        api.get('/tenants/settings'),
        api.get('/billing/overview'),
      ]);
      setSettings(settingsResponse.data);
      setBilling(billingResponse.data);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  useEffect(() => { void load(); }, []);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setInfo('');
    try {
      await api.patch('/tenants/settings', {
        gracePeriodDays: Number(settings.gracePeriodDays),
        archiveAfterRestrictedDays: Number(settings.archiveAfterRestrictedDays),
        studentBillingCycleType: settings.studentBillingCycleType,
        blockAttendanceForUnpaidStudents: settings.blockAttendanceForUnpaidStudents,
        attendanceEditWindowDays: Number(settings.attendanceEditWindowDays),
        smsMode: settings.smsMode,
      });
      setInfo('تم حفظ الإعدادات');
      await load();
      await refresh();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setInfo('');
    try {
      await api.post('/auth/change-password', passwords);
      setPasswords({ currentPassword: '', newPassword: '' });
      setInfo('تم تغيير كلمة المرور');
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  if (!settings || !billing) return <div className="muted">جارٍ التحميل…</div>;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">الإعدادات</h1>
          <p className="page-sub">{session?.tenant.name} · {session?.user.email}</p>
        </div>
        <button className="btn ghost" onClick={logout}>خروج</button>
      </div>

      {error && <div className="alert error">{error}</div>}
      {info && <div className="alert success">{info}</div>}

      <div className="card">
        <h2 className="card-title">اشتراك المنصة</h2>
        <div className="row">
          <span className="badge blue">{STATUS_LABELS[billing.status] ?? billing.status}</span>
          <span className="muted">السعر: {formatMoney(billing.pricePerStudent)} لكل طالب نشط شهريًا</span>
        </div>
        <table className="table" style={{ marginTop: 10 }}>
          <tbody>
            <tr><td>بداية الدورة الحالية</td><td>{formatDate(billing.currentPeriod.start)}</td></tr>
            <tr><td>تاريخ السداد</td><td>{formatDate(billing.dueDate)}</td></tr>
            <tr><td>طلاب نشطون (حي)</td><td>{billing.liveActiveStudentCount}</td></tr>
            <tr><td>المستحق الآن</td><td>{formatMoney(billing.amountDueNow)}</td></tr>
            {billing.currentRecord && (
              <tr>
                <td>فاتورة الدورة</td>
                <td>
                  {formatMoney(billing.currentRecord.amountDue)} —{' '}
                  {billing.currentRecord.status === 'CONFIRMED' ? 'مؤكدة' : 'في انتظار المراجعة'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <p className="muted">التحصيل يدوي خارج النظام، وإدارة المنصة تؤكد الدفع بعد المراجعة.</p>
      </div>

      <form className="card" onSubmit={save}>
        <h2 className="card-title">إعدادات التشغيل</h2>
        <div className="grid cols-2">
          <div className="field">
            <label>دورة شهر الطالب</label>
            <select
              value={settings.studentBillingCycleType}
              onChange={(event) => setSettings({ ...settings, studentBillingCycleType: event.target.value })}
            >
              <option value="CALENDAR_MONTH">شهر ميلادي موحّد</option>
              <option value="STUDENT_ANNIVERSARY">ذكرى انضمام كل طالب</option>
            </select>
          </div>
          <div className="field">
            <label>نافذة تعديل الحضور (أيام)</label>
            <input
              type="number"
              value={settings.attendanceEditWindowDays}
              onChange={(event) => setSettings({ ...settings, attendanceEditWindowDays: event.target.value })}
            />
          </div>
          <div className="field">
            <label>مهلة السداد قبل الإيقاف (أيام)</label>
            <input
              type="number"
              value={settings.gracePeriodDays}
              onChange={(event) => setSettings({ ...settings, gracePeriodDays: event.target.value })}
            />
          </div>
          <div className="field">
            <label>مدة الأرشفة بعد الإيقاف (أيام)</label>
            <input
              type="number"
              value={settings.archiveAfterRestrictedDays}
              onChange={(event) => setSettings({ ...settings, archiveAfterRestrictedDays: event.target.value })}
            />
          </div>
          <div className="field">
            <label>وضع الرسائل</label>
            <select value={settings.smsMode} onChange={(event) => setSettings({ ...settings, smsMode: event.target.value })}>
              <option value="TEST">تجربة (لا تُرسل فعليًا)</option>
              <option value="REAL">حقيقي</option>
            </select>
          </div>
          <div className="field">
            <label>منع حضور غير المسدد</label>
            <select
              value={String(settings.blockAttendanceForUnpaidStudents)}
              onChange={(event) => setSettings({ ...settings, blockAttendanceForUnpaidStudents: event.target.value === 'true' })}
            >
              <option value="false">مسموح</option>
              <option value="true">ممنوع (غائب فقط)</option>
            </select>
          </div>
        </div>
        <button className="btn">حفظ الإعدادات</button>
      </form>

      <form className="card" onSubmit={changePassword}>
        <h2 className="card-title">تغيير كلمة المرور</h2>
        <div className="grid cols-2">
          <div className="field">
            <label>كلمة المرور الحالية</label>
            <input type="password" value={passwords.currentPassword} onChange={(event) => setPasswords({ ...passwords, currentPassword: event.target.value })} required />
          </div>
          <div className="field">
            <label>كلمة المرور الجديدة</label>
            <input type="password" value={passwords.newPassword} onChange={(event) => setPasswords({ ...passwords, newPassword: event.target.value })} required minLength={8} />
          </div>
        </div>
        <button className="btn secondary">تغيير</button>
      </form>
    </>
  );
}
