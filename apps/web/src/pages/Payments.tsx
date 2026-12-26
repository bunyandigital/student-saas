import { useEffect, useState } from 'react';
import { api, errorMessage, formatDate, formatMoney, STATUS_LABELS } from '../lib/api';

export function PaymentsPage() {
  const [status, setStatus] = useState<'all' | 'paid' | 'unpaid'>('all');
  const [data, setData] = useState<any>({ items: [], total: 0 });
  const [summary, setSummary] = useState<any>(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const [listResponse, summaryResponse] = await Promise.all([
        api.get('/payments/students', { params: { status, limit: 100 } }),
        api.get('/payments/summary'),
      ]);
      setData(listResponse.data);
      setSummary(summaryResponse.data);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, [status]);

  const markPaid = async (student: any) => {
    const amount = window.prompt('المبلغ المدفوع (' + student.classGroup.name + ' — الافتراضي ' + student.classGroup.defaultMonthlyPrice + ')', student.classGroup.defaultMonthlyPrice);
    if (amount === null) return;
    setError('');
    setInfo('');
    try {
      await api.post('/payments', { studentId: student.id, amount: Number(amount) });
      setInfo('تم تسجيل دفعة ' + student.fullName);
      await load();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">المدفوعات</h1>
          <p className="page-sub">دورة الشهر: {summary?.cycleType === 'CALENDAR_MONTH' ? 'شهر ميلادي موحّد' : 'ذكرى انضمام كل طالب'}</p>
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}
      {info && <div className="alert success">{info}</div>}

      <div className="grid cols-4">
        <div className="stat"><div className="stat-label">مسدد</div><div className="stat-value">{summary?.paid ?? 0}</div></div>
        <div className="stat"><div className="stat-label">غير مسدد</div><div className="stat-value">{summary?.unpaid ?? 0}</div></div>
        <div className="stat"><div className="stat-label">المحصّل</div><div className="stat-value">{formatMoney(summary?.collected ?? 0)}</div></div>
        <div className="stat"><div className="stat-label">المتوقع</div><div className="stat-value">{formatMoney(summary?.expected ?? 0)}</div></div>
      </div>

      <div className="tabs" style={{ marginTop: 16 }}>
        {[
          { key: 'all', label: 'الكل' },
          { key: 'unpaid', label: 'غير مسدد' },
          { key: 'paid', label: 'مسدد' },
        ].map((tab) => (
          <button key={tab.key} className={'tab' + (status === tab.key ? ' active' : '')} onClick={() => setStatus(tab.key as any)}>
            {tab.label}
          </button>
        ))}
      </div>

      <div className="card">
        <table className="table">
          <thead><tr><th>الطالب</th><th>المجموعة</th><th>الدورة</th><th>الحالة</th><th>المبلغ</th><th></th></tr></thead>
          <tbody>
            {data.items.map((student: any) => (
              <tr key={student.id}>
                <td>{student.fullName}</td>
                <td>{student.classGroup.name}</td>
                <td>{formatDate(student.cycle.start)}</td>
                <td>
                  <span className={'badge ' + (student.paymentStatus === 'PAID' ? 'green' : 'amber')}>
                    {STATUS_LABELS[student.paymentStatus]}
                  </span>
                </td>
                <td>{student.payment ? formatMoney(student.payment.amount) : formatMoney(student.classGroup.defaultMonthlyPrice)}</td>
                <td>
                  {student.paymentStatus === 'PENDING' && (
                    <button className="btn small" onClick={() => markPaid(student)}>تسجيل دفع</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {loading && <p className="muted">جارٍ تحميل المدفوعات…</p>}
        {!loading && data.items.length === 0 && <p className="muted">مفيش طلاب في القائمة.</p>}
      </div>
    </>
  );
}
