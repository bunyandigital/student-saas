import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatDateTime, formatMoney, STATUS_LABELS } from '../lib/api';

export function DashboardPage() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/reports/dashboard').then((response) => setData(response.data)).catch(() => setError('تعذّر تحميل البيانات'));
  }, []);

  if (error) return <div className="alert error">{error}</div>;
  if (!data) return <div className="muted">جارٍ التحميل…</div>;

  const statusColor: Record<string, string> = {
    TRIAL: 'blue', ACTIVE: 'green', GRACE: 'amber', RESTRICTED: 'red', ARCHIVED: 'gray',
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">الرئيسية</h1>
          <p className="page-sub">ملخص اليوم — {data.date}</p>
        </div>
        <div className="row">
          <span className={'badge ' + (statusColor[data.subscription.status] ?? 'gray')}>
            {STATUS_LABELS[data.subscription.status] ?? data.subscription.status}
          </span>
          {data.subscription.status === 'TRIAL' && (
            <span className="muted">باقي {data.subscription.daysUntilDue} يوم على أول سداد</span>
          )}
        </div>
      </div>

      {!data.subscription.canWrite && (
        <div className="alert warn">
          الاشتراك موقوف مؤقتًا: تقدر تشوف كل البيانات لكن ممنوع إضافة طلاب أو إرسال رسائل لحد ما يتم التجديد.
        </div>
      )}

      <div className="grid cols-4">
        <div className="stat">
          <div className="stat-label">الطلاب النشطون</div>
          <div className="stat-value">{data.students}</div>
          <div className="stat-hint">{data.groups} مجموعة</div>
        </div>
        <div className="stat">
          <div className="stat-label">مسددين الشهر ده</div>
          <div className="stat-value">{data.payments.paid}</div>
          <div className="stat-hint">من {data.payments.students} طالب</div>
        </div>
        <div className="stat">
          <div className="stat-label">المحصّل</div>
          <div className="stat-value">{formatMoney(data.payments.collected)}</div>
          <div className="stat-hint">المتوقع {formatMoney(data.payments.expected)}</div>
        </div>
        <div className="stat">
          <div className="stat-label">حضور اليوم</div>
          <div className="stat-value">{data.today.present}</div>
          <div className="stat-hint">
            غياب {data.today.absent} · تأخير {data.today.late} · {data.today.finalized}/{data.today.sessions} معتمد
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <div className="row" style={{ marginBottom: 10 }}>
          <h2 className="card-title" style={{ margin: 0 }}>حصص النهاردة</h2>
          <div className="spacer" />
          <Link className="btn secondary small" to="/attendance">فتح شاشة الحضور</Link>
        </div>
        {data.today.groups.length === 0 ? (
          <p className="muted">مفيش مجموعات لها حصة النهاردة حسب الجدول.</p>
        ) : (
          <table className="table">
            <thead>
              <tr><th>المجموعة</th><th>الحالة</th><th>عدد المسجلين</th><th></th></tr>
            </thead>
            <tbody>
              {data.today.groups.map((group: any) => (
                <tr key={group.sessionId}>
                  <td>{group.group}</td>
                  <td><span className={'badge ' + (group.status === 'FINALIZED' ? 'green' : 'amber')}>{STATUS_LABELS[group.status]}</span></td>
                  <td>{group.records}</td>
                  <td><Link className="btn small secondary" to={'/attendance/' + group.sessionId}>فتح</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="grid cols-2" style={{ marginTop: 14 }}>
        <div className="card">
          <h2 className="card-title">الرسائل</h2>
          <div className="row">
            <span className="badge amber">معلقة {data.sms.PENDING}</span>
            <span className="badge green">مرسلة {data.sms.SENT}</span>
            <span className="badge red">فاشلة {data.sms.FAILED}</span>
            <span className="badge gray">بدون مستلم {data.sms.NO_RECIPIENT}</span>
          </div>
          <p className="muted" style={{ marginTop: 10 }}>
            الإرسال بيتم من Worker منفصل، مفيش رسالة بتتبعت من الطلب مباشرة.
          </p>
        </div>
        <div className="card">
          <h2 className="card-title">آخر العمليات</h2>
          <div className="stack">
            {data.recentActivity.length === 0 && <p className="muted">لا يوجد نشاط بعد.</p>}
            {data.recentActivity.map((entry: any) => (
              <div key={entry.id} className="row" style={{ fontSize: 13 }}>
                <span className="badge gray">{entry.action}</span>
                <span>{entry.entityType}</span>
                <div className="spacer" />
                <span className="muted">{formatDateTime(entry.createdAt)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
