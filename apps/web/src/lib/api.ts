import axios from 'axios';

export const TOKEN_KEY = 'student-saas-token';
export const ADMIN_TOKEN_KEY = 'student-saas-admin-token';

export const api = axios.create({
  baseURL: (import.meta.env.VITE_API_URL as string) ?? 'http://localhost:3000/api/v1',
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = 'Bearer ' + token;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && localStorage.getItem(TOKEN_KEY)) {
      localStorage.removeItem(TOKEN_KEY);
      if (!window.location.pathname.startsWith('/login')) window.location.href = '/login';
    }
    return Promise.reject(error);
  },
);

export const adminApi = axios.create({
  baseURL: (import.meta.env.VITE_API_URL as string) ?? 'http://localhost:3000/api/v1',
});

adminApi.interceptors.request.use((config) => {
  const token = localStorage.getItem(ADMIN_TOKEN_KEY);
  if (token) config.headers.Authorization = 'Bearer ' + token;
  return config;
});

export function errorMessage(error: unknown): string {
  const anyError = error as { response?: { data?: { message?: unknown } } };
  const message = anyError?.response?.data?.message;
  if (Array.isArray(message)) return message.join('، ');
  if (typeof message === 'string') return message;
  return 'حدث خطأ غير متوقع';
}

export function formatMoney(value: string | number): string {
  const number = typeof value === 'string' ? Number(value) : value;
  return number.toLocaleString('ar-EG', { maximumFractionDigits: 2 }) + ' ج.م';
}

export function formatDate(value?: string | Date | null): string {
  if (!value) return '—';
  const date = typeof value === 'string' ? new Date(value) : value;
  return date.toLocaleDateString('ar-EG', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function formatDateTime(value?: string | Date | null): string {
  if (!value) return '—';
  const date = typeof value === 'string' ? new Date(value) : value;
  return date.toLocaleString('ar-EG', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export const STATUS_LABELS: Record<string, string> = {
  TRIAL: 'تجربة',
  ACTIVE: 'نشط',
  GRACE: 'مهلة سداد',
  RESTRICTED: 'موقوف مؤقتًا',
  ARCHIVED: 'مؤرشف',
  PENDING: 'غير مسدد',
  PAID: 'مسدد',
  DRAFT: 'مسودة',
  FINALIZED: 'معتمد',
  PRESENT: 'حاضر',
  ABSENT: 'غائب',
  LATE: 'متأخر',
  SENT: 'مُرسلة',
  FAILED: 'فاشلة',
  NO_RECIPIENT: 'لا يوجد مستلم',
  CANCELLED: 'ملغاة',
  CONFIRMED: 'مؤكدة',
};
