import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { errorMessage } from '../lib/api';
import { useAuth } from '../lib/auth';

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ tenantName: '', fullName: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      await register(form);
      navigate('/');
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-wrap">
      <form className="auth-card" onSubmit={submit}>
        <h1 className="auth-title">حساب جديد</h1>
        <p className="auth-sub">٧ أيام تجربة مجانية، بدون بطاقة</p>
        {error && <div className="alert error">{error}</div>}
        <div className="field">
          <label htmlFor="f-register-1">اسم السنتر أو المدرس</label>
          <input id="f-register-1" value={form.tenantName} onChange={(event) => setForm({ ...form, tenantName: event.target.value })} required />
        </div>
        <div className="field">
          <label htmlFor="f-register-2">اسمك</label>
          <input id="f-register-2" value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="f-register-3">البريد الإلكتروني</label>
          <input id="f-register-3" type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required />
        </div>
        <div className="field">
          <label htmlFor="f-register-4">كلمة المرور (٨ حروف على الأقل)</label>
          <input id="f-register-4" type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required minLength={8} />
        </div>
        <button className="btn block" disabled={loading}>{loading ? 'جارٍ الإنشاء…' : 'إنشاء الحساب'}</button>
        <p className="muted" style={{ marginTop: 16 }}>
          عندك حساب؟ <Link to="/login">تسجيل الدخول</Link>
        </p>
      </form>
    </div>
  );
}
