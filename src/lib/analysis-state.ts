import type { Analysis } from "@/types/analysis";

function newestFirst(analyses: Analysis[]): Analysis[] {
  return analyses.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function upsertConfirmed(analyses: Analysis[], confirmed: Analysis): Analysis[] {
  return newestFirst([confirmed, ...analyses.filter((item) => item.id !== confirmed.id)]);
}

export function removeConfirmed(analyses: Analysis[], id: string): Analysis[] {
  return analyses.filter((analysis) => analysis.id !== id);
}

export async function applyConfirmedMutation<T>(
  mutate: () => Promise<T>,
  apply: (confirmed: T) => void,
  reconcile: () => Promise<void>,
): Promise<T> {
  const confirmed = await mutate();
  apply(confirmed);
  void Promise.resolve()
    .then(reconcile)
    .catch(() => undefined);
  return confirmed;
}
