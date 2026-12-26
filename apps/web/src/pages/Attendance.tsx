import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, errorMessage, formatDate, STATUS_LABELS } from '../lib/api';

export function AttendancePage() {
  const navigate = useNavigate();
  const [board, setBoard] = useState<any>(null);
  const [groups, setGroups] = useState<any[]>([]);
  const [date, setDate] = useState('');
  const [selectedGroup, setSelectedGroup] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [sessions, setSessions] = useState<any[]>([]);

  const load = async () => {
    try {
      const [boardResponse, groupsResponse, sessionsResponse] = await Promise.all([
        api.get('/attendance/today', { params: { date: date || undefined } }),
        api.get('/class-groups'),
        api.get('/attendance/sessions', { params: { limit: 20 } }),
      ]);
      setBoard(boardResponse.data);
      setGroups(groupsResponse.data.items);
      setSessions(sessionsResponse.data.items);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, [date]);

  const open = async (classGroupId: string, confirmOffSchedule = false) => {
    setError('');
    try {
      const response = await api.post('/attendance/sessions', { classGroupId, date: date || undefined, confirmOffSchedule });
      navigate('/attendance/' + response.data.id);
    } catch (caught: any) {
      if (caught?.response?.status === 409 && caught?.response?.data?.code === 'OFF_SCHEDULE') {
        if (window.confirm('اليوم مش من أيام المجموعة. تسجّل برضه؟')) {
          await open(classGroupId, true);
          return;
        }
      }
      setError(errorMessage(caught));
    }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">الحضور</h1>
          <p className="page-sub">{board ? 'حصص ' + board.date : ''}</p>
        </div>
        <input aria-label="تاريخ الحضور" type="date" value={date} onChange={(event) => setDate(event.target.value)} style={{ maxWidth: 180 }} />
      </div>

      {error && <div className="alert error">{error}</div>}

      <div className="card">
        <h2 className="card-title">مجموعات النهاردة ({board?.groups.length ?? 0})</h2>
        {loading && <p className="muted">جارٍ تحميل حصص اليوم…</p>}
        {!loading && board?.groups.length === 0 && <p className="muted">مفيش حصص مجدولة النهاردة. تقدر تفتح أي مجموعة يدويًا من تحت.</p>}
        <div className="stack">
          {board?.groups.map((group: any) => (
            <div key={group.id} className="attendance-row">
              <span className="attendance-name">{group.name}</span>
              <span className="badge gray">{group.students} طالب</span>
              {group.session ? (
                <>
                  <span className={'badge ' + (group.session.status === 'FINALIZED' ? 'green' : 'amber')}>
                    {STATUS_LABELS[group.session.status]}
                  </span>
                  <Link className="btn small secondary" to={'/attendance/' + group.session.id}>فتح الجلسة</Link>
                </>
              ) : (
                <button className="btn small" onClick={() => open(group.id)}>فتح حضور</button>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <h2 className="card-title">فتح حضور لمجموعة (يدوي)</h2>
        <div className="row">
          <select aria-label="المجموعة" value={selectedGroup} onChange={(event) => setSelectedGroup(event.target.value)} style={{ maxWidth: 280 }}>
            <option value="">اختر المجموعة</option>
            {groups.map((group) => (
              <option key={group.id} value={group.id}>{group.name}</option>
            ))}
          </select>
          <button className="btn" disabled={!selectedGroup} onClick={() => open(selectedGroup)}>فتح</button>
        </div>
      </div>

      <div className="card">
        <h2 className="card-title">آخر الجلسات</h2>
        <table className="table">
          <thead><tr><th>التاريخ</th><th>المجموعة</th><th>الحالة</th><th>حاضر/غائب/متأخر</th><th></th></tr></thead>
          <tbody>
            {sessions.map((session) => (
              <tr key={session.id}>
                <td>{formatDate(session.sessionDate)}</td>
                <td>{session.classGroup.name}</td>
                <td><span className={'badge ' + (session.status === 'FINALIZED' ? 'green' : 'amber')}>{STATUS_LABELS[session.status]}</span></td>
                <td>{session.summary.present} / {session.summary.absent} / {session.summary.late}</td>
                <td><Link className="btn small secondary" to={'/attendance/' + session.id}>فتح</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
