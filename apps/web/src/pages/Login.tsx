import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { errorMessage } from '../lib/api';
import { useAuth } from '../lib/auth';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('demo@student-saas.local');
  const [password, setPassword] = useState('Demo@12345');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      await login(email, password);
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
        <h1 className="auth-title">تسجيل الدخول</h1>
        <p className="auth-sub">منصة إدارة الطلاب والحضور والمدفوعات</p>
        {error && <div className="alert error">{error}</div>}
        <div className="field">
          <label>البريد الإلكتروني</label>
          <input value={email} onChange={(event) => setEmail(event.target.value)} type="email" required />
        </div>
        <div className="field">
          <label>كلمة المرور</label>
          <input value={password} onChange={(event) => setPassword(event.target.value)} type="password" required />
        </div>
        <button className="btn block" disabled={loading}>{loading ? 'جارٍ الدخول…' : 'دخول'}</button>
        <p className="muted" style={{ marginTop: 16 }}>
          معندكش حساب؟ <Link to="/register">أنشئ حساب جديد</Link>
        </p>
      </form>
    </div>
  );
}
