import { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[ui] unhandled error', error, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <div className="error-boundary" role="alert">
        <h1>حصل خطأ غير متوقع</h1>
        <p className="muted">
          الصفحة وقفت عن العمل. البيانات المحفوظة على السيرفر ما اتغيرتش. جرّب تعيد تحميل الصفحة، ولو الخطأ اتكرر ابعت
          التفاصيل للدعم.
        </p>
        <p className="error-boundary-detail" dir="ltr">{this.state.error.message}</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <button className="btn" onClick={() => window.location.reload()}>إعادة تحميل</button>
          <button className="btn secondary" onClick={() => this.setState({ error: null })}>رجوع</button>
        </div>
      </div>
    );
  }
}
