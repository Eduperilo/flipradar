"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { removeConfirmed, upsertConfirmed } from "@/lib/analysis-state";
import { listAnalyses, type DataMode } from "@/lib/repository";
import type { Analysis } from "@/types/analysis";

type AnalysisContextValue = {
  mode: DataMode;
  analyses: Analysis[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  reconcile: () => Promise<void>;
  upsertAnalysis: (analysis: Analysis) => void;
  removeAnalysis: (id: string) => void;
};
const AnalysisContext = createContext<AnalysisContextValue | null>(null);
export function AnalysisProvider({ mode, children }: { mode: DataMode; children: ReactNode }) {
  const [analyses, setAnalyses] = useState<Analysis[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    try {
      setAnalyses(await listAnalyses(mode));
      setError(null);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Tente novamente em instantes.");
    } finally {
      setLoading(false);
    }
  }, [mode]);
  const reconcile = useCallback(async () => {
    setAnalyses(await listAnalyses(mode));
  }, [mode]);
  const upsertAnalysis = useCallback((analysis: Analysis) => {
    setAnalyses((current) => upsertConfirmed(current, analysis));
    setError(null);
  }, []);
  const removeAnalysis = useCallback((id: string) => {
    setAnalyses((current) => removeConfirmed(current, id));
    setError(null);
  }, []);
  useEffect(() => {
    let active = true;
    listAnalyses(mode)
      .then((data) => {
        if (active) {
          setAnalyses(data);
          setError(null);
        }
      })
      .catch((error) => {
        if (active)
          setError(
            error instanceof Error ? error.message : "Não foi possível acessar suas análises.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mode]);
  return (
    <AnalysisContext.Provider
      value={{ mode, analyses, loading, error, refresh, reconcile, upsertAnalysis, removeAnalysis }}
    >
      {children}
    </AnalysisContext.Provider>
  );
}
export function useAnalyses() {
  const value = useContext(AnalysisContext);
  if (!value) throw new Error("AnalysisProvider ausente.");
  return value;
}
