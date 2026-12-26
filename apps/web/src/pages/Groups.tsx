import { useEffect, useState } from 'react';
import { api, errorMessage, formatMoney } from '../lib/api';

const DAYS = [
  { value: 'SATURDAY', label: 'السبت' },
  { value: 'SUNDAY', label: 'الأحد' },
  { value: 'MONDAY', label: 'الاثنين' },
  { value: 'TUESDAY', label: 'الثلاثاء' },
  { value: 'WEDNESDAY', label: 'الأربعاء' },
  { value: 'THURSDAY', label: 'الخميس' },
  { value: 'FRIDAY', label: 'الجمعة' },
];

export function GroupsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<{ name: string; price: string; days: string[] }>({ name: '', price: '300', days: [] });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const response = await api.get('/class-groups');
      setItems(response.data.items);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    try {
      await api.post('/class-groups', { name: form.name, defaultMonthlyPrice: Number(form.price), sessionDays: form.days });
      setShowForm(false);
      setForm({ name: '', price: '300', days: [] });
      await load();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  const archive = async (id: string) => {
    await api.post('/class-groups/' + id + '/archive', {});
    await load();
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">المجموعات</h1>
          <p className="page-sub">{items.length} مجموعة نشطة</p>
        </div>
        <button className="btn" onClick={() => setShowForm(true)}>+ مجموعة جديدة</button>
      </div>

      {error && <div className="alert error">{error}</div>}

      <div className="grid cols-2">
        {items.map((group) => (
          <div className="card" key={group.id}>
            <div className="row">
              <h2 className="card-title" style={{ margin: 0 }}>{group.name}</h2>
              <div className="spacer" />
              <span className="badge blue">{formatMoney(group.defaultMonthlyPrice)} / شهر</span>
            </div>
            <p className="muted" style={{ margin: '8px 0' }}>
              {group.sessionDays.map((day: any) => DAYS.find((item) => item.value === day.dayOfWeek)?.label).join(' · ') || 'بدون أيام محددة'}
            </p>
            <div className="row">
              <span className="badge gray">{group._count.students} طالب</span>
              <span className="badge gray">{group._count.assessmentCategories} فئة تقييم</span>
              <div className="spacer" />
              <button className="btn small ghost" onClick={() => archive(group.id)}>أرشفة</button>
            </div>
          </div>
        ))}
        {loading ? (
          <div className="card muted">جارٍ تحميل المجموعات…</div>
        ) : (
          items.length === 0 && <div className="card muted">مفيش مجموعات. ابدأ بإضافة مجموعة.</div>
        )}
      </div>

      {showForm && (
        <div className="modal-backdrop" onClick={() => setShowForm(false)}>
          <form className="modal" onClick={(event) => event.stopPropagation()} onSubmit={create}>
            <h2 className="card-title">مجموعة جديدة</h2>
            <div className="field">
              <label htmlFor="f-groups-1">اسم المجموعة</label>
              <input id="f-groups-1" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
            </div>
            <div className="field">
              <label htmlFor="f-groups-2">سعر الاشتراك الشهري (ج.م)</label>
              <input id="f-groups-2" type="number" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} required />
            </div>
            <div className="field">
              <label>أيام الحصص</label>
              <div className="row">
                {DAYS.map((day) => (
                  <button
                    type="button"
                    key={day.value}
                    className={'tab' + (form.days.includes(day.value) ? ' active' : '')}
                    onClick={() =>
                      setForm({
                        ...form,
                        days: form.days.includes(day.value)
                          ? form.days.filter((value) => value !== day.value)
                          : [...form.days, day.value],
                      })
                    }
                  >
                    {day.label}
                  </button>
                ))}
              </div>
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
