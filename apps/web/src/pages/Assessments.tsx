import { useEffect, useState } from 'react';
import { api, errorMessage, formatDate } from '../lib/api';

export function AssessmentsPage() {
  const [groups, setGroups] = useState<any[]>([]);
  const [classGroupId, setClassGroupId] = useState('');
  const [categories, setCategories] = useState<any[]>([]);
  const [assessments, setAssessments] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [results, setResults] = useState<any>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [scores, setScores] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [form, setForm] = useState({ name: '', maxScore: '10' });

  const loadGroups = async () => {
    const response = await api.get('/class-groups');
    setGroups(response.data.items);
    if (!classGroupId && response.data.items[0]) setClassGroupId(response.data.items[0].id);
  };

  const loadGroupData = async () => {
    if (!classGroupId) return;
    const [categoriesResponse, assessmentsResponse, studentsResponse] = await Promise.all([
      api.get('/assessment-categories', { params: { classGroupId } }),
      api.get('/assessments', { params: { classGroupId } }),
      api.get('/students', { params: { classGroupId, limit: 100 } }),
    ]);
    setCategories(categoriesResponse.data);
    setAssessments(assessmentsResponse.data);
    setStudents(studentsResponse.data.items);
  };

  useEffect(() => { void loadGroups(); }, []);
  useEffect(() => { void loadGroupData(); }, [classGroupId]);

  const createCategory = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    try {
      await api.post('/assessment-categories', { classGroupId, name: form.name, maxScore: Number(form.maxScore) });
      setForm({ name: '', maxScore: '10' });
      await loadGroupData();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  const createAssessment = async (categoryId: string) => {
    const name = window.prompt('اسم التقييم (مثال: حصة 1)');
    if (!name) return;
    await api.post('/assessments', { categoryId, name });
    await loadGroupData();
  };

  const openResults = async (assessment: any) => {
    const response = await api.get('/assessments/' + assessment.id + '/results');
    setSelected(assessment);
    setResults(response.data);
    const initial: Record<string, string> = {};
    response.data.results.forEach((result: any) => {
      initial[result.studentId] = String(result.score);
    });
    setScores(initial);
  };

  const saveResults = async () => {
    setError('');
    setInfo('');
    try {
      const payload = Object.entries(scores)
        .filter(([, value]) => value !== '')
        .map(([studentId, value]) => ({ studentId, score: Number(value) }));
      await api.post('/assessments/' + selected.id + '/results', { results: payload });
      setInfo('تم حفظ الدرجات');
      await openResults(selected);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">التقييمات</h1>
          <p className="page-sub">كل مدرس يبني فئات التقييم الخاصة بمجموعته</p>
        </div>
        <select aria-label="المجموعة" value={classGroupId} onChange={(event) => setClassGroupId(event.target.value)} style={{ maxWidth: 240 }}>
          {groups.map((group) => (
            <option key={group.id} value={group.id}>{group.name}</option>
          ))}
        </select>
      </div>

      {error && <div className="alert error">{error}</div>}
      {info && <div className="alert success">{info}</div>}

      <div className="grid cols-2">
        <div className="card">
          <h2 className="card-title">فئات التقييم</h2>
          <form className="row" onSubmit={createCategory} style={{ marginBottom: 12 }}>
            <input aria-label="اسم الفئة" placeholder="اسم الفئة" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
            <input aria-label="الدرجة من" type="number" placeholder="الدرجة" value={form.maxScore} onChange={(event) => setForm({ ...form, maxScore: event.target.value })} style={{ maxWidth: 100 }} required />
            <button className="btn small">إضافة</button>
          </form>
          <div className="stack">
            {categories.map((category) => (
              <div key={category.id} className="row">
                <span style={{ flex: 1, fontWeight: 700 }}>{category.name}</span>
                <span className="badge blue">من {category.maxScore}</span>
                <button className="btn small secondary" onClick={() => createAssessment(category.id)}>+ تقييم</button>
              </div>
            ))}
            {categories.length === 0 && <p className="muted">مفيش فئات بعد.</p>}
          </div>
        </div>

        <div className="card">
          <h2 className="card-title">التقييمات</h2>
          <div className="stack">
            {assessments.map((assessment) => (
              <div key={assessment.id} className="row">
                <span style={{ flex: 1 }}>{assessment.name} <span className="muted">({assessment.category.name})</span></span>
                <span className="badge gray">{assessment._count.results} نتيجة</span>
                <button className="btn small secondary" onClick={() => openResults(assessment)}>الدرجات</button>
              </div>
            ))}
            {assessments.length === 0 && <p className="muted">مفيش تقييمات بعد.</p>}
          </div>
        </div>
      </div>

      {selected && results && (
        <div className="card">
          <div className="row">
            <h2 className="card-title" style={{ margin: 0 }}>درجات: {selected.name}</h2>
            <div className="spacer" />
            <span className="muted">من {results.category.maxScore} · {formatDate(results.assessmentDate ?? results.createdAt)}</span>
            <button className="btn" onClick={saveResults}>حفظ الدرجات</button>
          </div>
          <table className="table">
            <thead><tr><th>الطالب</th><th>الدرجة</th></tr></thead>
            <tbody>
              {students.map((student) => (
                <tr key={student.id}>
                  <td>{student.fullName}</td>
                  <td style={{ maxWidth: 120 }}>
                    <input
                      type="number"
                      value={scores[student.id] ?? ''}
                      onChange={(event) => setScores({ ...scores, [student.id]: event.target.value })}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
