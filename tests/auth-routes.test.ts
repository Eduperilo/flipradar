import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  verifyOtp: vi.fn(),
  signOut: vi.fn(),
  getUser: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));

import { GET as callback } from "@/app/auth/callback/route";
import { POST as cloud } from "@/app/auth/cloud/route";
import { GET as confirm } from "@/app/auth/confirm/route";
import { POST as logout } from "@/app/auth/logout/route";

describe("handlers de autenticação (mock)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.invalid");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "fictitious-public-key");
    mocks.createClient.mockResolvedValue({
      auth: {
        exchangeCodeForSession: mocks.exchangeCodeForSession,
        verifyOtp: mocks.verifyOtp,
        signOut: mocks.signOut,
        getUser: mocks.getUser,
      },
    });
    mocks.exchangeCodeForSession.mockResolvedValue({ error: null });
    mocks.verifyOtp.mockResolvedValue({ error: null });
    mocks.signOut.mockResolvedValue({ error: null });
    mocks.getUser.mockResolvedValue({ data: { user: { id: "user-a" } }, error: null });
  });

  afterEach(() => vi.unstubAllEnvs());

  it("troca um código PKCE válido e abre o dashboard", async () => {
    const response = await callback(
      new Request("http://127.0.0.1:3000/auth/callback?code=valid-code"),
    );
    expect(mocks.exchangeCodeForSession).toHaveBeenCalledWith("valid-code");
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("http://127.0.0.1:3000/dashboard");
  });

  it("aceita somente o destino interno de recuperação após o callback", async () => {
    const recovery = await callback(
      new Request("http://127.0.0.1:3000/auth/callback?code=valid-code&next=%2Fredefinir-senha"),
    );
    expect(recovery.headers.get("location")).toBe("http://127.0.0.1:3000/redefinir-senha");
    const external = await callback(
      new Request(
        "http://127.0.0.1:3000/auth/callback?code=valid-code&next=https%3A%2F%2Fattacker.example",
      ),
    );
    expect(external.headers.get("location")).toBe("http://127.0.0.1:3000/dashboard");
  });

  it("recusa callback sem código ou com troca inválida", async () => {
    const missing = await callback(new Request("http://127.0.0.1:3000/auth/callback"));
    expect(missing.headers.get("location")).toBe("http://127.0.0.1:3000/login?error=auth");
    expect(mocks.exchangeCodeForSession).not.toHaveBeenCalled();

    mocks.exchangeCodeForSession.mockResolvedValue({ error: new Error("expired") });
    const invalid = await callback(new Request("http://127.0.0.1:3000/auth/callback?code=expired"));
    expect(invalid.headers.get("location")).toBe("http://127.0.0.1:3000/login?error=auth");
  });

  it("confirma token válido e rejeita token ausente ou inválido", async () => {
    const valid = await confirm(
      new Request("http://127.0.0.1:3000/auth/confirm?token_hash=hash&type=email"),
    );
    expect(mocks.verifyOtp).toHaveBeenCalledWith({ token_hash: "hash", type: "email" });
    expect(valid.headers.get("location")).toBe("http://127.0.0.1:3000/dashboard");

    mocks.verifyOtp.mockResolvedValue({ error: new Error("invalid") });
    const invalid = await confirm(
      new Request("http://127.0.0.1:3000/auth/confirm?token_hash=bad&type=signup"),
    );
    expect(invalid.headers.get("location")).toBe("http://127.0.0.1:3000/login?error=auth");

    const missing = await confirm(new Request("http://127.0.0.1:3000/auth/confirm"));
    expect(missing.headers.get("location")).toBe("http://127.0.0.1:3000/login?error=auth");
  });

  it("exige sessão para mudar do modo demo para cloud", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: null });
    const request = new Request("http://127.0.0.1:3000/auth/cloud", {
      method: "POST",
      headers: { origin: "http://127.0.0.1:3000", cookie: "flipradar-demo=1" },
    });
    const response = await cloud(request);
    expect(response.status).toBe(401);
  });

  it("remove o cookie demo somente depois de validar a sessão cloud", async () => {
    const response = await cloud(
      new Request("http://127.0.0.1:3000/auth/cloud", {
        method: "POST",
        headers: { origin: "http://127.0.0.1:3000", cookie: "flipradar-demo=1" },
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toContain("flipradar-demo=");
  });

  it("encerra a sessão local e bloqueia logout de outra origem", async () => {
    const valid = await logout(
      new Request("http://127.0.0.1:3000/auth/logout", {
        method: "POST",
        headers: { origin: "http://127.0.0.1:3000" },
      }),
    );
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(valid.status).toBe(303);
    expect(valid.headers.get("location")).toBe("http://127.0.0.1:3000/login");

    const foreign = await logout(
      new Request("http://127.0.0.1:3000/auth/logout", {
        method: "POST",
        headers: { origin: "https://attacker.example" },
      }),
    );
    expect(foreign.status).toBe(403);
  });
});
