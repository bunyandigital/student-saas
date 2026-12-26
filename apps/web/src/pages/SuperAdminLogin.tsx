import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { adminApi, ADMIN_TOKEN_KEY, errorMessage } from '../lib/api';

export function SuperAdminLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('admin@student-saas.local');
  const [password, setPassword] = useState('Admin@12345');
  const [error, setError] = useState('');

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    try {
      const response = await adminApi.post('/auth/super/login', { email, password });
      localStorage.setItem(ADMIN_TOKEN_KEY, response.data.accessToken);
      navigate('/admin');
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  return (
    <div className="auth-wrap">
      <form className="auth-card" onSubmit={submit}>
        <h1 className="auth-title">لوحة إدارة المنصة</h1>
        <p className="auth-sub">مسار منفصل تمامًا عن حسابات المدرسين</p>
        {error && <div className="alert error">{error}</div>}
        <div className="field">
          <label htmlFor="f-superadminlogin-1">البريد الإلكتروني</label>
          <input id="f-superadminlogin-1" value={email} onChange={(event) => setEmail(event.target.value)} type="email" required />
        </div>
        <div className="field">
          <label htmlFor="f-superadminlogin-2">كلمة المرور</label>
          <input id="f-superadminlogin-2" value={password} onChange={(event) => setPassword(event.target.value)} type="password" required />
        </div>
        <button className="btn block">دخول الإدارة</button>
      </form>
    </div>
  );
}
