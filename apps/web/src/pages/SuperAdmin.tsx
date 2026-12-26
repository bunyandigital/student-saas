import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { adminApi, ADMIN_TOKEN_KEY, errorMessage, formatDate, formatMoney, STATUS_LABELS } from '../lib/api';

export function SuperAdminPage() {
  const navigate = useNavigate();
  const [tenants, setTenants] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const load = async () => {
    try {
      const [tenantsResponse, statsResponse] = await Promise.all([
        adminApi.get('/super-admin/tenants'),
        adminApi.get('/super-admin/stats'),
      ]);
      setTenants(tenantsResponse.data);
      setStats(statsResponse.data);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  useEffect(() => { void load(); }, []);

  const runBilling = async () => {
    const response = await adminApi.post('/super-admin/billing/run');
    setInfo('تم إنشاء/تحديث ' + response.data.tenants.length + ' سجل فوترة');
    await load();
  };

  const confirm = async (recordId: string) => {
    await adminApi.post('/super-admin/billing/' + recordId + '/confirm');
    setInfo('تم تأكيد الدفع وتفعيل الحساب');
    await load();
  };

  const setStatus = async (tenantId: string, status: string) => {
    await adminApi.post('/super-admin/tenants/' + tenantId + '/status', { status });
    await load();
  };

  const logout = () => {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    navigate('/admin/login');
  };

  return (
    <div className="main">
      <div className="page-header">
        <div>
          <h1 className="page-title">إدارة المنصة</h1>
          <p className="page-sub">مراجعة الاشتراكات والتحصيل اليدوي</p>
        </div>
        <div className="row">
          <button className="btn secondary" onClick={runBilling}>توليد فواتير الدورة</button>
          <button className="btn ghost" onClick={logout}>خروج</button>
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}
      {info && <div className="alert success">{info}</div>}

      {stats && (
        <div className="grid cols-4">
          <div className="stat"><div className="stat-label">عدد الحسابات</div><div className="stat-value">{stats.tenants}</div></div>
          <div className="stat"><div className="stat-label">إجمالي الطلاب</div><div className="stat-value">{stats.totalStudents}</div></div>
          <div className="stat"><div className="stat-label">مستحق المنصة</div><div className="stat-value">{formatMoney(stats.amountDueTotal)}</div></div>
          <div className="stat"><div className="stat-label">في انتظار التأكيد</div><div className="stat-value">{stats.pendingConfirmations}</div></div>
        </div>
      )}

      <div className="card">
        <h2 className="card-title">الحسابات</h2>
        <table className="table">
          <thead>
            <tr><th>الحساب</th><th>المالك</th><th>الحالة</th><th>طلاب</th><th>الدورة</th><th>المستحق</th><th></th></tr>
          </thead>
          <tbody>
            {tenants.map((tenant) => (
              <tr key={tenant.id}>
                <td>{tenant.name}</td>
                <td>{tenant.owner?.email ?? '—'}</td>
                <td><span className="badge blue">{STATUS_LABELS[tenant.status] ?? tenant.status}</span></td>
                <td>{tenant.students}</td>
                <td>{formatDate(tenant.periodStart)}</td>
                <td>{tenant.billingRecord ? formatMoney(tenant.billingRecord.amountDue) : '—'}</td>
                <td>
                  {tenant.billingRecord?.status === 'PENDING' && (
                    <button className="btn small" onClick={() => confirm(tenant.billingRecord.id)}>تأكيد الدفع</button>
                  )}
                  <select
                    aria-label="حالة الحساب"
                    value={tenant.status}
                    onChange={(event) => setStatus(tenant.id, event.target.value)}
                    style={{ maxWidth: 140, marginRight: 6 }}
                  >
                    <option value="TRIAL">تجربة</option>
                    <option value="ACTIVE">نشط</option>
                    <option value="GRACE">مهلة</option>
                    <option value="RESTRICTED">موقوف</option>
                    <option value="ARCHIVED">مؤرشف</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
