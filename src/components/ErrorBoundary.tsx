import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let message = 'Ocurrió un error inesperado al cargar la aplicación.';
    if (error?.message) {
      if (error.message.includes('Quota exceeded')) {
        message =
          'Se alcanzó el límite diario de lecturas gratuitas de Firestore. El cupo se restablece mañana.';
      } else if (error.message.includes('permission') || error.message.includes('PERMISSION_DENIED')) {
        message = 'No tienes permisos suficientes para realizar esta operación.';
      } else {
        message = error.message.slice(0, 220);
      }
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0A0A0C] text-[#F5F5F2] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#141418] border border-white/10 rounded-2xl p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-[#E5C92A]/15 text-[#E5C92A] flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="font-display text-2xl font-bold tracking-wide">
              Algo salió mal
            </h1>
            <p className="text-sm text-[#A3A3A0] leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-xl bg-[#E5C92A] text-[#0A0A0C] font-semibold text-sm hover:bg-[#F2DA44] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
