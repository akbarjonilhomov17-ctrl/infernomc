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
      message: error?.message || 'Kutilmagan xatolik yuz berdi.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('App ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#08090c] text-white flex items-center justify-center p-6">
          <div className="glass-panel max-w-md w-full rounded-2xl p-7 text-center space-y-4">
            <h1 className="text-xl font-bold">Sahifada xatolik yuz berdi</h1>
            <p className="text-sm text-white/65">
              Iltimos, sahifani yangilang yoki birozdan so'ng qaytadan urinib ko'ring.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-amber-500 text-[#0b0c10] font-bold text-sm cursor-pointer"
            >
              Sahifani yangilash
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
