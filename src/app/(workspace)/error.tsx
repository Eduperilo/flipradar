"use client";
import { ErrorState } from "@/components/ui";
export default function Error({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      message="Ocorreu um erro inesperado. Suas análises salvas não foram alteradas."
      retry={reset}
    />
  );
}
