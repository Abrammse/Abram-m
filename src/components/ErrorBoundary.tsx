import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'حدث خطأ غير متوقع.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-[#071a13] text-[#f8f5ef] flex items-center justify-center p-6"
        >
          <div className="w-full max-w-md rounded-3xl bg-[#0d291e] border border-[#d4a537]/30 p-8 text-center shadow-2xl">
            <h1 className="font-display text-2xl font-extrabold text-[#f3d27a] mb-3">
              عذرًا، حدث خطأ غير متوقع
            </h1>
            <p className="text-sm text-[#e6dfd3]/85 leading-relaxed mb-6">
              يبدو أن الاتصال تعثر مؤقتًا. لم يتم فقدان أي نتيجة محفوظة في قاعدة البيانات.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[48px] rounded-xl bg-[#b91c1c] hover:bg-[#991b1b] text-white font-bold px-6 py-3 transition-colors whitespace-nowrap"
            >
              إعادة تحميل الصفحة
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
