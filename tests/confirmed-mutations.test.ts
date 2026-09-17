import { describe, expect, it, vi } from "vitest";
import { applyConfirmedMutation, removeConfirmed, upsertConfirmed } from "@/lib/analysis-state";
import { demoAnalysis } from "@/lib/demo-data";

const copy = {
  ...demoAnalysis,
  id: "00000000-0000-4000-8000-000000000099",
  input: { ...demoAnalysis.input, name: "Cópia confirmada" },
};

async function confirmedDespiteFailedRefresh<T>(confirmed: T) {
  const mutation = vi.fn().mockResolvedValue(confirmed);
  const apply = vi.fn();
  const reconcile = vi.fn().mockRejectedValue(new Error("refresh indisponível"));
  const result = await applyConfirmedMutation(mutation, apply, reconcile);
  await Promise.resolve();
  expect(result).toEqual(confirmed);
  expect(mutation).toHaveBeenCalledOnce();
  expect(apply).toHaveBeenCalledOnce();
  expect(apply).toHaveBeenCalledWith(confirmed);
  expect(reconcile).toHaveBeenCalledOnce();
}

describe("mutações confirmadas com reconciliação em segundo plano", () => {
  it("preserva POST bem-sucedido quando o refresh falha", async () => {
    await confirmedDespiteFailedRefresh(copy);
  });

  it("preserva duplicação bem-sucedida quando o refresh falha", async () => {
    await confirmedDespiteFailedRefresh(copy);
  });

  it("preserva update bem-sucedido quando o refresh falha", async () => {
    await confirmedDespiteFailedRefresh({
      ...demoAnalysis,
      input: { ...demoAnalysis.input, purchasePrice: 210_000 },
    });
  });

  it("preserva delete bem-sucedido quando o refresh falha", async () => {
    await confirmedDespiteFailedRefresh(demoAnalysis.id);
  });

  it("aplica upsert e remoção sem duplicar registros", () => {
    expect(
      upsertConfirmed([demoAnalysis], { ...demoAnalysis, updatedAt: "2026-09-17T12:00:00.000Z" }),
    ).toHaveLength(1);
    expect(upsertConfirmed([demoAnalysis], copy).map((item) => item.id)).toEqual([
      copy.id,
      demoAnalysis.id,
    ]);
    expect(removeConfirmed([demoAnalysis, copy], demoAnalysis.id)).toEqual([copy]);
  });
});
