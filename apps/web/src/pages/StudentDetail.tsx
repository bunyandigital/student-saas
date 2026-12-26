import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, errorMessage, formatDate, formatMoney, STATUS_LABELS } from '../lib/api';

export function StudentDetailPage() {
  const { id } = useParams();
  const [tab, setTab] = useState('timeline');
  const [timeline, setTimeline] = useState<any>(null);
  const [stats, setStats] = useState<any>(null);
  const [notes, setNotes] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [noteText, setNoteText] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const [timelineResponse, statsResponse, notesResponse, paymentsResponse] = await Promise.all([
        api.get('/reports/students/' + id + '/timeline'),
        api.get('/students/' + id + '/assessment-stats'),
        api.get('/students/' + id + '/notes'),
        api.get('/payments/students/' + id + '/history'),
      ]);
      setTimeline(timelineResponse.data);
      setStats(statsResponse.data);
      setNotes(notesResponse.data);
      setPayments(paymentsResponse.data);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  useEffect(() => {
    void load();
  }, [id]);

  const addNote = async () => {
    if (!noteText.trim()) return;
    await api.post('/students/' + id + '/notes', { content: noteText });
    setNoteText('');
    await load();
  };

  if (error) return <div className="alert error">{error}</div>;
  if (!timeline) return <div className="muted">جارٍ التحميل…</div>;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">{timeline.student.fullName}</h1>
          <p className="page-sub">
            {timeline.student.classGroup} · ولي الأمر: {timeline.student.guardian ?? '—'} ·{' '}
            {timeline.student.phones.join(' / ') || 'بدون رقم'}
          </p>
        </div>
        <Link className="btn ghost small" to="/students">رجوع للطلاب</Link>
      </div>

      <div className="grid cols-4">
        <div className="stat"><div className="stat-label">حضور</div><div className="stat-value">{timeline.counts.attendance}</div></div>
        <div className="stat"><div className="stat-label">تقييمات</div><div className="stat-value">{timeline.counts.assessments}</div></div>
        <div className="stat"><div className="stat-label">ملاحظات</div><div className="stat-value">{timeline.counts.notes}</div></div>
        <div className="stat"><div className="stat-label">مدفوعات</div><div className="stat-value">{timeline.counts.payments}</div></div>
      </div>

      <div className="tabs" style={{ marginTop: 16 }}>
        {[
          { key: 'timeline', label: 'السجل الزمني' },
          { key: 'stats', label: 'الإحصائيات' },
          { key: 'notes', label: 'الملاحظات' },
          { key: 'payments', label: 'المدفوعات' },
        ].map((item) => (
          <button key={item.key} className={'tab' + (tab === item.key ? ' active' : '')} onClick={() => setTab(item.key)}>
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'timeline' && (
        <div className="card">
          <div className="stack">
            {timeline.events.length === 0 && <p className="muted">مفيش أحداث بعد.</p>}
            {timeline.events.map((event: any, index: number) => (
              <div key={index} className="row" style={{ borderBottom: '1px solid #f1f5f9', paddingBottom: 8 }}>
                <span className="badge blue">{({ ATTENDANCE: 'حضور', ASSESSMENT: 'تقييم', NOTE: 'ملاحظة', PAYMENT: 'دفعة' } as Record<string, string>)[event.type] ?? event.type}</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700 }}>{event.title}</div>
                  <div className="muted">{event.detail}</div>
                </div>
                <span className="muted">{formatDate(event.at)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'stats' && (
        <div className="card">
          <h2 className="card-title">متوسط الدرجات لكل فئة (تراكمي)</h2>
          {stats.categories.length === 0 ? <p className="muted">مفيش تقييمات مسجلة.</p> : (
            <table className="table">
              <thead><tr><th>الفئة</th><th>متوسط</th><th>من</th><th>عدد التقييمات</th><th>النسبة</th></tr></thead>
              <tbody>
                {stats.categories.map((category: any) => (
                  <tr key={category.categoryId}>
                    <td>{category.categoryName}</td>
                    <td>{category.average}</td>
                    <td>{category.maxScore}</td>
                    <td>{category.count}</td>
                    <td>{category.percentage}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <h2 className="card-title" style={{ marginTop: 16 }}>آخر التقييمات</h2>
          <div className="stack">
            {stats.recent.map((item: any) => (
              <div key={item.id} className="row">
                <span style={{ flex: 1 }}>{item.assessment} — {item.category}</span>
                <span className="badge green">{item.score} / {item.maxScore}</span>
                <span className="muted">{formatDate(item.date)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'notes' && (
        <div className="card">
          <div className="row" style={{ marginBottom: 12 }}>
            <input aria-label="ملاحظة جديدة" placeholder="اكتب ملاحظة…" value={noteText} onChange={(event) => setNoteText(event.target.value)} />
            <button className="btn" onClick={addNote}>إضافة</button>
          </div>
          <div className="stack">
            {notes.length === 0 && <p className="muted">مفيش ملاحظات.</p>}
            {notes.map((note) => (
              <div key={note.id} className="card" style={{ padding: 12 }}>
                <div>{note.content}</div>
                <div className="muted">{note.authorUser?.fullName ?? ''} · {formatDate(note.createdAt)}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'payments' && (
        <div className="card">
          {payments.length === 0 ? <p className="muted">مفيش مدفوعات مسجلة.</p> : (
            <table className="table">
              <thead><tr><th>الشهر</th><th>المبلغ</th><th>تاريخ السداد</th><th>سجّلها</th></tr></thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <td>{formatDate(payment.cyclePeriodStart)}</td>
                    <td>{formatMoney(payment.amount)}</td>
                    <td>{formatDate(payment.createdAt)}</td>
                    <td>{payment.markedByUser?.fullName ?? payment.markedByUser?.email ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="muted" style={{ marginTop: 10 }}>حالة الشهر الحالي: {STATUS_LABELS[payments[0] ? 'PAID' : 'PENDING']}</p>
        </div>
      )}
    </>
  );
}
