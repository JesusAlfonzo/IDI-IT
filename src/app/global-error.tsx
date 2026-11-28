"use client";

import React from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="es">
      <body className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-100 p-6 font-sans">
        <div className="max-w-md w-full rounded-xl border border-slate-800 bg-slate-900 p-6 space-y-4">
          <h1 className="text-lg font-semibold text-rose-400">
            Error crítico en la aplicación
          </h1>
          <p className="text-sm text-slate-300">
            Ocurrió una falla inesperada al inicializar la interfaz principal de IDI-IT.
          </p>
          {process.env.NODE_ENV !== "production" && error?.message && (
            <pre className="rounded bg-slate-950 p-3 text-xs text-slate-400 overflow-x-auto">
              {error.message}
            </pre>
          )}
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500"
          >
            Recargar aplicación
          </button>
        </div>
      </body>
    </html>
  );
}
