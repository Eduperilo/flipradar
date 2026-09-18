import { afterEach, expect, it, vi } from "vitest";
import { withDemoLock } from "@/lib/demo-lock";

afterEach(() => vi.unstubAllGlobals());

it("recusa mutação sem exclusão mútua disponível", async () => {
  vi.stubGlobal("navigator", {});
  const write = vi.fn();
  await expect(withDemoLock(write)).rejects.toThrow("navegador");
  expect(write).not.toHaveBeenCalled();
});

it("todas as mutações usam o mesmo lock exclusivo da carteira", async () => {
  const request = vi.fn(async (_name, _options, action) => action());
  vi.stubGlobal("navigator", { locks: { request } });
  await expect(withDemoLock(() => 42)).resolves.toBe(42);
  expect(request).toHaveBeenCalledWith(
    "flipradar:demo:portfolio",
    { mode: "exclusive" },
    expect.any(Function),
  );
});
