"use client";
import { useRef, useState } from "react";
import { useAnalyses } from "@/components/analysis-provider";
import { ErrorState } from "@/components/ui";
import { resetDemoData } from "@/lib/repository";

export function DataErrorState({ message }: { message: string }) {
  const { mode, refresh } = useAnalyses();
  const dialog = useRef<HTMLDialogElement>(null);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <ErrorState message={message} retry={refresh} />
      {mode === "demo" && (
        <div className="recovery-option">
          <p>
            Se os dados locais estiverem danificados, você pode recomeçar com a análise de exemplo.
          </p>
          <button className="button button-secondary" onClick={() => dialog.current?.showModal()}>
            Restaurar demonstração
          </button>
        </div>
      )}
      <dialog
        aria-label="Confirmar restauração da demonstração"
        ref={dialog}
        className="confirm-dialog"
      >
        <h2>Restaurar a demonstração?</h2>
        <p>
          Isso substitui todas as análises de demonstração deste navegador pelo exemplo original. Os
          dados de uma conta Supabase não são alterados.
        </p>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <div className="form-actions">
          <button
            className="button button-secondary"
            disabled={resetting}
            onClick={() => dialog.current?.close()}
          >
            Cancelar
          </button>
          <button
            className="button button-danger"
            disabled={resetting}
            onClick={async () => {
              setResetting(true);
              try {
                await resetDemoData();
                await refresh();
                dialog.current?.close();
              } catch (error) {
                setError(
                  error instanceof Error
                    ? error.message
                    : "Não foi possível restaurar os dados locais.",
                );
              } finally {
                setResetting(false);
              }
            }}
          >
            {resetting ? "Restaurando…" : "Substituir dados locais"}
          </button>
        </div>
      </dialog>
    </>
  );
}
