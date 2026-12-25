import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../lib/api';

export function StudentsPage() {
  const [data, setData] = useState<any>({ items: [], total: 0 });
  const [groups, setGroups] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ fullName: '', classGroupId: '', guardianName: '', guardianPhone: '' });

  const load = async () => {
    try {
      const response = await api.get('/students', { params: { search: search || undefined, limit: 50 } });
      setData(response.data);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  useEffect(() => {
    void load();
    api.get('/class-groups').then((response) => setGroups(response.data.items)).catch(() => undefined);
  }, []);

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    try {
      await api.post('/students', {
        fullName: form.fullName,
        classGroupId: form.classGroupId,
        guardian: {
          fullName: form.guardianName,
          phones: form.guardianPhone ? [{ phoneNumber: form.guardianPhone, isPrimary: true }] : [],
        },
      });
      setShowForm(false);
      setForm({ fullName: '', classGroupId: '', guardianName: '', guardianPhone: '' });
      await load();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">الطلاب</h1>
          <p className="page-sub">{data.total} طالب</p>
        </div>
        <button className="btn" onClick={() => setShowForm(true)}>+ طالب جديد</button>
      </div>

      {error && <div className="alert error">{error}</div>}

      <div className="card">
        <div className="row" style={{ marginBottom: 12 }}>
          <input
            placeholder="ابحث بالاسم أو رقم ولي الأمر"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && load()}
          />
          <button className="btn secondary" onClick={load}>بحث</button>
        </div>
        {data.items.length === 0 ? (
          <p className="muted">مفيش طلاب مسجلين لسه.</p>
        ) : (
          <table className="table">
            <thead>
              <tr><th>الطالب</th><th>المجموعة</th><th>ولي الأمر</th><th>الهاتف</th><th></th></tr>
            </thead>
            <tbody>
              {data.items.map((student: any) => (
                <tr key={student.id}>
                  <td><Link to={'/students/' + student.id}>{student.fullName}</Link></td>
                  <td>{student.classGroup.name}</td>
                  <td>{student.guardian.fullName}</td>
                  <td dir="ltr" style={{ textAlign: 'right' }}>{student.guardian.phones[0]?.phoneNumber ?? '—'}</td>
                  <td><Link className="btn small secondary" to={'/students/' + student.id}>تفاصيل</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showForm && (
        <div className="modal-backdrop" onClick={() => setShowForm(false)}>
          <form className="modal" onClick={(event) => event.stopPropagation()} onSubmit={create}>
            <h2 className="card-title">طالب جديد</h2>
            <div className="field">
              <label>اسم الطالب</label>
              <input value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} required />
            </div>
            <div className="field">
              <label>المجموعة</label>
              <select value={form.classGroupId} onChange={(event) => setForm({ ...form, classGroupId: event.target.value })} required>
                <option value="">اختر المجموعة</option>
                {groups.map((group) => (
                  <option key={group.id} value={group.id}>{group.name}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>اسم ولي الأمر</label>
              <input value={form.guardianName} onChange={(event) => setForm({ ...form, guardianName: event.target.value })} required />
            </div>
            <div className="field">
              <label>رقم ولي الأمر</label>
              <input dir="ltr" value={form.guardianPhone} onChange={(event) => setForm({ ...form, guardianPhone: event.target.value })} placeholder="01xxxxxxxxx" />
            </div>
            <div className="row">
              <button className="btn">حفظ</button>
              <button type="button" className="btn ghost" onClick={() => setShowForm(false)}>إلغاء</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
