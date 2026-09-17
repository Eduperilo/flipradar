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
});
