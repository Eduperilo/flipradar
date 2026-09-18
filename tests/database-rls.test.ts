import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { demoAnalysis } from "@/lib/demo-data";

// A real embedded PostgreSQL engine, with the minimal Supabase auth contract.
// No network, credentials, external project or persistent database is involved.
describe("migração PostgreSQL e isolamento por usuário", () => {
  let db: PGlite;
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
      CREATE ROLE anon NOLOGIN;
      CREATE ROLE authenticated NOLOGIN;
      CREATE SCHEMA auth;
      CREATE TABLE auth.users (id uuid PRIMARY KEY, email text);
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
        $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      GRANT USAGE ON SCHEMA auth, public TO anon, authenticated;
      GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
    `);
    await db.exec(
      await readFile(
        new URL("../supabase/migrations/202609160001_initial_schema.sql", import.meta.url),
        "utf8",
      ),
    );
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/202609170001_enforce_analysis_assumptions_pair.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/202609180001_add_optimistic_concurrency.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
  }, 30_000);
  afterAll(async () => {
    await db?.close();
  });

  it("exerce RLS, CRUD, rollback atômico, proibição anônima e exclusão em cascata", async () => {
    const checks = await readFile(new URL("../supabase/tests/rls.sql", import.meta.url), "utf8");
    await expect(db.exec(checks)).resolves.toBeDefined();
    const { rows } = await db.query<{ count: number }>(
      "SELECT count(*)::int AS count FROM public.users",
    );
    expect(rows[0].count).toBe(0);
  });

  it("valida precisão em centavos e limites do formulário também no banco", async () => {
    for (const input of [demoAnalysis.input, { ...demoAnalysis.input, purchasePrice: 0.01 }]) {
      const { rows } = await db.query<{ valid: boolean }>(
        "SELECT public.valid_analysis_input($1::jsonb) AS valid",
        [JSON.stringify(input)],
      );
      expect(rows[0].valid).toBe(true);
    }
    for (const input of [
      { ...demoAnalysis.input, purchasePrice: 0.001 },
      { ...demoAnalysis.input, saleTaxes: -1 },
      { ...demoAnalysis.input, brokeragePercent: 100 },
      { ...demoAnalysis.input, months: 0 },
    ]) {
      const { rows } = await db.query<{ valid: boolean }>(
        "SELECT public.valid_analysis_input($1::jsonb) AS valid",
        [JSON.stringify(input)],
      );
      expect(rows[0].valid).toBe(false);
    }
  });

  it("impede análise sem premissas e remoção isolada das premissas", async () => {
    const input = JSON.stringify(demoAnalysis.input);
    const assumptions = JSON.stringify(demoAnalysis.assumptions);
    await db.exec(`
      INSERT INTO auth.users (id, email) VALUES
        ('20000000-0000-4000-8000-000000000001', 'integrity@example.invalid');
    `);

    await db.exec("BEGIN");
    await db.exec("SET LOCAL ROLE authenticated");
    await db.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [
      "20000000-0000-4000-8000-000000000001",
    ]);
    await db.query("INSERT INTO public.analyses (user_id, input) VALUES ($1, $2::jsonb)", [
      "20000000-0000-4000-8000-000000000001",
      input,
    ]);
    await expect(db.exec("COMMIT")).rejects.toThrow(/Analysis assumptions are required/);
    await db.exec("ROLLBACK");

    await db.exec("BEGIN");
    await db.exec("SET LOCAL ROLE authenticated");
    await db.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [
      "20000000-0000-4000-8000-000000000001",
    ]);
    const saved = await db.query<{ id: string }>(
      "SELECT public.save_analysis(null, $1::jsonb, $2::jsonb) AS id",
      [input, assumptions],
    );
    await db.exec("SET CONSTRAINTS ALL IMMEDIATE");
    await expect(
      db.query("DELETE FROM public.analysis_assumptions WHERE analysis_id = $1", [
        saved.rows[0].id,
      ]),
    ).rejects.toThrow(/Analysis assumptions are required/);
    await db.exec("ROLLBACK");
  });

  it("valida concorrência otimista e atomicidade do agregado", async () => {
    const checks = await readFile(
      new URL("../supabase/tests/optimistic_concurrency.sql", import.meta.url),
      "utf8",
    );
    await expect(db.exec(checks)).resolves.toBeDefined();
  });

  it("submete duas RPCs simultaneamente; PGlite serializa na conexão única", async () => {
    const user = "50000000-0000-4000-8000-000000000001";
    await db.query("INSERT INTO auth.users(id) VALUES ($1)", [user]);
    await db.exec("SET ROLE authenticated");
    await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [user]);
    try {
      const created = await db.query<{ snapshot: { id: string; version: number } }>(
        "SELECT public.save_analysis_v2(null, null, $1::jsonb, $2::jsonb) AS snapshot",
        [JSON.stringify(demoAnalysis.input), JSON.stringify(demoAnalysis.assumptions)],
      );
      const id = created.rows[0].snapshot.id;
      const writes = [210000, 190000].map((price, index) =>
        db.query("SELECT public.save_analysis_v2($1, 1, $2::jsonb, $3::jsonb) AS snapshot", [
          id,
          JSON.stringify({ ...demoAnalysis.input, purchasePrice: price }),
          JSON.stringify({
            ...demoAnalysis.assumptions,
            conservative: { ...demoAnalysis.assumptions.conservative, resalePercent: -10 - index },
          }),
        ]),
      );
      const results = await Promise.allSettled(writes);
      expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
      const loser = results.find((result) => result.status === "rejected");
      expect(loser?.status === "rejected" && loser.reason).toMatchObject({ code: "40001" });
      const read = await db.query<{
        snapshot: {
          version: number;
          input: { purchasePrice: number };
          assumptions: { conservative: { resalePercent: number } };
        };
      }>("SELECT public.read_analyses_v2($1) AS snapshot", [id]);
      const current = read.rows[0].snapshot;
      expect(current.version).toBe(2);
      const winner = results.findIndex((result) => result.status === "fulfilled");
      expect(current.input.purchasePrice).toBe([210000, 190000][winner]);
      expect(current.assumptions.conservative.resalePercent).toBe(-10 - winner);
      await db.query("SELECT public.delete_analysis_v2($1, 2)", [id]);
    } finally {
      await db.exec("RESET ROLE");
      await db.query("DELETE FROM auth.users WHERE id = $1", [user]);
    }
  });
});

describe("rollout da versão sobre dados existentes", () => {
  it("preserva agregados existentes e os inicializa na versão 1", async () => {
    const db = new PGlite();
    try {
      await db.exec(`
        CREATE ROLE anon NOLOGIN;
        CREATE ROLE authenticated NOLOGIN;
        CREATE SCHEMA auth;
        CREATE TABLE auth.users (id uuid PRIMARY KEY, email text);
        CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
          $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
        GRANT USAGE ON SCHEMA auth, public TO anon, authenticated;
        GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
      `);
      for (const migration of [
        "202609160001_initial_schema.sql",
        "202609170001_enforce_analysis_assumptions_pair.sql",
      ]) {
        await db.exec(
          await readFile(new URL(`../supabase/migrations/${migration}`, import.meta.url), "utf8"),
        );
      }
      await db.exec(`
        INSERT INTO auth.users (id, email) VALUES
          ('40000000-0000-4000-8000-000000000001', 'existing@example.invalid');
        SET ROLE authenticated;
        SELECT set_config(
          'request.jwt.claim.sub',
          '40000000-0000-4000-8000-000000000001',
          false
        );
      `);
      const saved = await db.query<{ id: string }>(
        "SELECT public.save_analysis(null, $1::jsonb, $2::jsonb) AS id",
        [JSON.stringify(demoAnalysis.input), JSON.stringify(demoAnalysis.assumptions)],
      );
      await db.exec("RESET ROLE");

      const migration = await readFile(
        new URL(
          "../supabase/migrations/202609180001_add_optimistic_concurrency.sql",
          import.meta.url,
        ),
        "utf8",
      );
      await expect(db.exec(`BEGIN;\n${migration}\nselect 1 / 0;\nCOMMIT;`)).rejects.toThrow();
      await db.exec("ROLLBACK");
      const partial = await db.query<{ count: number }>(
        "SELECT count(*)::int AS count FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'analyses' AND column_name = 'version'",
      );
      expect(partial.rows[0].count).toBe(0);

      await db.exec(
        await readFile(
          new URL(
            "../supabase/migrations/202609180001_add_optimistic_concurrency.sql",
            import.meta.url,
          ),
          "utf8",
        ),
      );
      const { rows } = await db.query<{ version: number; assumptions: number }>(
        `SELECT analyses.version, count(assumptions.analysis_id)::int AS assumptions
         FROM public.analyses analyses
         LEFT JOIN public.analysis_assumptions assumptions ON assumptions.analysis_id = analyses.id
         WHERE analyses.id = $1
         GROUP BY analyses.version`,
        [saved.rows[0].id],
      );
      expect(rows).toEqual([{ version: 1, assumptions: 1 }]);
    } finally {
      await db.close();
    }
  }, 30_000);
});
