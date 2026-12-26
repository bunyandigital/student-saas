import { useEffect, useState } from 'react';
import { api, errorMessage, formatDateTime, STATUS_LABELS } from '../lib/api';

const TYPES = [
  { value: 'ABSENCE', label: 'الغياب' },
  { value: 'LATE', label: 'التأخير' },
  { value: 'PAYMENT_REMINDER', label: 'تذكير السداد' },
  { value: 'GENERAL_ANNOUNCEMENT', label: 'إعلان عام' },
];

const MODES = [
  { value: 'OFF', label: 'مقفول' },
  { value: 'MANUAL', label: 'يدوي' },
  { value: 'AUTOMATIC', label: 'تلقائي' },
];

export function SmsPage() {
  const [settings, setSettings] = useState<any[]>([]);
  const [stats, setStats] = useState<any>({});
  const [requests, setRequests] = useState<any[]>([]);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [announcement, setAnnouncement] = useState('');

  const load = async () => {
    try {
      const [settingsResponse, statsResponse, requestsResponse] = await Promise.all([
        api.get('/sms/settings'),
        api.get('/sms/stats'),
        api.get('/sms/requests', { params: { status: status || undefined, limit: 50 } }),
      ]);
      setSettings(settingsResponse.data);
      setStats(statsResponse.data);
      setRequests(requestsResponse.data.items);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  useEffect(() => { void load(); }, [status]);

  const changeMode = async (messageType: string, mode: string) => {
    setError('');
    try {
      await api.patch('/sms/settings', { messageType, mode });
      await load();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  const sendAnnouncement = async () => {
    setError('');
    setInfo('');
    try {
      const response = await api.post('/sms/requests', { messageType: 'GENERAL_ANNOUNCEMENT', body: announcement });
      setInfo('تم إنشاء ' + response.data.queued + ' رسالة إعلان');
      setAnnouncement('');
      await load();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  const retry = async (id: string) => {
    await api.post('/sms/requests/' + id + '/retry');
    await load();
  };

  const runWorker = async () => {
    const response = await api.post('/sms/worker/run');
    setInfo('تمت معالجة ' + response.data.processed + ' رسالة');
    await load();
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">الرسائل</h1>
          <p className="page-sub">الإرسال دائمًا عبر قائمة انتظار وWorker منفصل</p>
        </div>
        <button className="btn secondary" onClick={runWorker}>تشغيل الإرسال الآن</button>
      </div>

      {error && <div className="alert error">{error}</div>}
      {info && <div className="alert success">{info}</div>}

      <div className="grid cols-4">
        <div className="stat"><div className="stat-label">معلقة</div><div className="stat-value">{stats.PENDING ?? 0}</div></div>
        <div className="stat"><div className="stat-label">مرسلة</div><div className="stat-value">{stats.SENT ?? 0}</div></div>
        <div className="stat"><div className="stat-label">فاشلة</div><div className="stat-value">{stats.FAILED ?? 0}</div></div>
        <div className="stat"><div className="stat-label">بدون مستلم</div><div className="stat-value">{stats.NO_RECIPIENT ?? 0}</div></div>
      </div>

      <div className="card">
        <h2 className="card-title">إعدادات كل نوع رسالة</h2>
        <table className="table">
          <thead><tr><th>النوع</th><th>الوضع الحالي</th><th>تغيير</th></tr></thead>
          <tbody>
            {TYPES.map((type) => {
              const setting = settings.find((item) => item.messageType === type.value);
              return (
                <tr key={type.value}>
                  <td>{type.label}</td>
                  <td><span className="badge blue">{MODES.find((mode) => mode.value === setting?.mode)?.label ?? '—'}</span></td>
                  <td>
                    <select aria-label="وضع الرسائل لهذا النوع" value={setting?.mode ?? 'MANUAL'} onChange={(event) => changeMode(type.value, event.target.value)} style={{ maxWidth: 160 }}>
                      {MODES.map((mode) => (
                        <option key={mode.value} value={mode.value}>{mode.label}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="muted">تذكير السداد والإعلان العام يدويان فقط في هذا الإصدار.</p>
      </div>

      <div className="card">
        <h2 className="card-title">إعلان عام</h2>
        <div className="row">
          <input aria-label="نص الإعلان" placeholder="نص الإعلان" value={announcement} onChange={(event) => setAnnouncement(event.target.value)} />
          <button className="btn" onClick={sendAnnouncement} disabled={!announcement.trim()}>إرسال</button>
        </div>
      </div>

      <div className="card">
        <div className="row" style={{ marginBottom: 10 }}>
          <h2 className="card-title" style={{ margin: 0 }}>سجل الرسائل</h2>
          <div className="spacer" />
          <select aria-label="حالة طلب الرسالة" value={status} onChange={(event) => setStatus(event.target.value)} style={{ maxWidth: 180 }}>
            <option value="">كل الحالات</option>
            <option value="PENDING">معلقة</option>
            <option value="SENT">مرسلة</option>
            <option value="FAILED">فاشلة</option>
            <option value="NO_RECIPIENT">بدون مستلم</option>
            <option value="CANCELLED">ملغاة</option>
          </select>
        </div>
        <table className="table">
          <thead><tr><th>الطالب</th><th>النوع</th><th>الرقم</th><th>الحالة</th><th>التاريخ</th><th></th></tr></thead>
          <tbody>
            {requests.map((request) => (
              <tr key={request.id}>
                <td>{request.student.fullName}</td>
                <td>{TYPES.find((type) => type.value === request.messageType)?.label}</td>
                <td dir="ltr" style={{ textAlign: 'right' }}>{request.targetPhone ?? '—'}</td>
                <td>
                  <span className={'badge ' + (request.status === 'SENT' ? 'green' : request.status === 'FAILED' ? 'red' : 'amber')}>
                    {STATUS_LABELS[request.status] ?? request.status}
                  </span>
                  {request.isTestMode && <span className="badge gray" style={{ marginRight: 4 }}>تجربة</span>}
                </td>
                <td>{formatDateTime(request.createdAt)}</td>
                <td>
                  {request.status === 'FAILED' && (
                    <button className="btn small secondary" onClick={() => retry(request.id)}>إعادة</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
