import { Component, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
  recoveryKey: number;
}

// Los errores de reconciliación del DOM ("removeChild"/"NotFoundError") indican
// que React perdió sincronía con el DOM. Se recuperan en sitio: se re-monta el
// árbol con una key nueva para que React reconstruya su estado interno limpio,
// SIN pantalla de error, SIN botones y SIN recargar la página (la recarga
// perdería la sesión y obligaría a volver a iniciar sesión).
let inMemoryRecoveries = 0;

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { error: null, recoveryKey: 0 };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { error };
  }

  componentDidCatch(error: Error) {
    const isDomError =
      error.message.includes("removeChild") || error.message.includes("NotFoundError");

    if (isDomError) {
      // Re-monta los hijos limpio (key nueva) → React reconstruye el DOM sin conflicto.
      inMemoryRecoveries += 1;
      this.setState((s) => ({ error: null, recoveryKey: s.recoveryKey + 1 }));
      return;
    }

    this.setState({ error });
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-950 p-6">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full space-y-4 shadow-2xl text-center">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center text-2xl font-extrabold">
              !
            </div>
            <h1 className="text-lg font-extrabold text-slate-900">
              Ocurrió un error en la aplicación
            </h1>
            <p className="text-xs text-slate-500">
              Tu sesión se conservará mientras intentamos recuperar la pantalla.
            </p>
            {import.meta.env.DEV && (
              <p className="text-[11px] text-slate-400 font-mono break-words bg-slate-100 rounded-xl p-2.5">
                {this.state.error.message}
              </p>
            )}
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                onClick={() => {
                  inMemoryRecoveries = 0;
                  window.location.reload();
                }}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                Continuar
              </button>
              <button
                onClick={() => {
                  inMemoryRecoveries = 0;
                  this.setState({ error: null, recoveryKey: this.state.recoveryKey + 1 });
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
              >
                Recargar aplicación
              </button>
            </div>
          </div>
        </div>
      );
    }
    // La key fuerza un re-montaje limpio de la app tras un error DOM,
    // reconstruyendo el árbol y el reproductor desde cero.
    return <div key={this.state.recoveryKey}>{this.props.children}</div>;
  }
}
