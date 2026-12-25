import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, errorMessage, formatDate, formatDateTime, STATUS_LABELS } from '../lib/api';

const OPTIONS = [
  { value: 'PRESENT', label: 'حاضر', className: 'present' },
  { value: 'ABSENT', label: 'غائب', className: 'absent' },
  { value: 'LATE', label: 'متأخر', className: 'late' },
];

export function SessionPage() {
  const { id } = useParams();
  const [session, setSession] = useState<any>(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const response = await api.get('/attendance/sessions/' + id);
      setSession(response.data);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  useEffect(() => { void load(); }, [id]);

  const mark = async (studentId: string, status: string) => {
    setError('');
    try {
      await api.post('/attendance/sessions/' + id + '/mark', { studentId, status });
      await load();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  const finalize = async () => {
    setBusy(true);
    setError('');
    setInfo('');
    try {
      const response = await api.post('/attendance/sessions/' + id + '/finalize', { markMissingAsAbsent: true });
      setInfo(
        'تم اعتماد الحضور: حاضر ' + response.data.summary.present + ' · غائب ' + response.data.summary.absent +
        ' · متأخر ' + response.data.summary.late + ' — رسائل في الانتظار: ' + response.data.sms.queued,
      );
      await load();
    } catch (caught: any) {
      if (caught?.response?.data?.code === 'UNMARKED_STUDENTS') {
        if (window.confirm('فيه طلاب مش مسجلين. أعتبرهم غائبين وأعتمد؟')) {
          const response = await api.post('/attendance/sessions/' + id + '/finalize', { markMissingAsAbsent: true });
          setInfo('تم الاعتماد مع تسجيل الباقي غائب — رسائل: ' + response.data.sms.queued);
          await load();
        }
      } else {
        setError(errorMessage(caught));
      }
    } finally {
      setBusy(false);
    }
  };

  const reopen = async () => {
    const reason = window.prompt('سبب إعادة الفتح؟') ?? '';
    setError('');
    try {
      await api.post('/attendance/sessions/' + id + '/reopen', { reason });
      setInfo('تم إعادة فتح الجلسة، أي رسائل معلقة اتلغت.');
      await load();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  const sendMessages = async () => {
    setError('');
    try {
      const response = await api.post('/sms/from-session', { sessionId: id, messageTypes: ['ABSENCE', 'LATE'] });
      setInfo('تم إنشاء رسائل: ' + response.data.queued + ' — بدون مستلم: ' + response.data.noRecipient);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  if (!session) return <div className="muted">جارٍ التحميل…</div>;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">{session.classGroup.name}</h1>
          <p className="page-sub">
            {formatDate(session.sessionDate)} ·{' '}
            <span className={'badge ' + (session.status === 'FINALIZED' ? 'green' : 'amber')}>
              {STATUS_LABELS[session.status]}
            </span>
            {session.finalizedAt && ' · اعتُمدت ' + formatDateTime(session.finalizedAt)}
          </p>
        </div>
        <Link className="btn ghost small" to="/attendance">رجوع</Link>
      </div>

      {error && <div className="alert error">{error}</div>}
      {info && <div className="alert success">{info}</div>}
      {session.status === 'FINALIZED' && !session.canReopen && (
        <div className="alert warn">انتهت نافذة التعديل لهذه الجلسة. التعديل بقى متاح لإدارة المنصة فقط.</div>
      )}

      <div className="grid cols-4">
        <div className="stat"><div className="stat-label">حاضر</div><div className="stat-value">{session.summary.present}</div></div>
        <div className="stat"><div className="stat-label">غائب</div><div className="stat-value">{session.summary.absent}</div></div>
        <div className="stat"><div className="stat-label">متأخر</div><div className="stat-value">{session.summary.late}</div></div>
        <div className="stat"><div className="stat-label">الإجمالي</div><div className="stat-value">{session.summary.total}</div></div>
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <div className="row" style={{ marginBottom: 10 }}>
          <h2 className="card-title" style={{ margin: 0 }}>تسجيل الحضور</h2>
          <div className="spacer" />
          {session.status === 'DRAFT' && (
            <button className="btn" onClick={finalize} disabled={busy}>اعتماد الحضور</button>
          )}
          {session.status === 'FINALIZED' && session.canReopen && (
            <button className="btn secondary" onClick={reopen}>إعادة فتح</button>
          )}
          {session.status === 'FINALIZED' && (
            <button className="btn secondary" onClick={sendMessages}>إرسال رسائل الغياب</button>
          )}
        </div>

        {session.students.length === 0 && <p className="muted">مفيش طلاب نشطين في المجموعة.</p>}

        {session.students.map((student: any) => (
          <div key={student.id} className="attendance-row">
            <span className="attendance-name">
              <Link to={'/students/' + student.id}>{student.fullName}</Link>
              {!student.paid && <span className="badge amber" style={{ marginRight: 8 }}>غير مسدد</span>}
              {!student.guardian?.phones?.length && <span className="badge red" style={{ marginRight: 8 }}>بدون رقم</span>}
            </span>
            <div className="segmented">
              {OPTIONS.map((option) => (
                <button
                  key={option.value}
                  className={(student.status === option.value ? 'active ' : '') + option.className}
                  disabled={session.status === 'FINALIZED' || (student.blockedToPresent && option.value === 'PRESENT')}
                  onClick={() => mark(student.id, option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
