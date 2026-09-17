# Deploy do FlipRadar

O projeto está preparado para execução em Vercel com Supabase. O deploy ainda não foi realizado.

## Vercel

1. Importe o repositório como um projeto Next.js e use Node.js 24 LTS.
2. Configure `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` nos ambientes desejados.
3. Não configure `service_role`, secret key ou senha do banco no frontend.
4. Execute `npm run build` como comando de build.
5. Depois de alterar qualquer variável `NEXT_PUBLIC_*`, gere um novo deploy.

## Banco

Aplique todas as migrations de `supabase/migrations` em ordem pelo nome. Não reaplique a migration inicial em um banco já configurado. Confirme RLS nas três tabelas e mantenha `save_analysis` como `SECURITY INVOKER`.

## Supabase Auth

No projeto de produção, configure:

- **Site URL:** a origem HTTPS canônica, sem caminho;
- **Redirect URL:** `https://SEU-DOMINIO/auth/callback`;
- **Redirect URL opcional:** `https://SEU-DOMINIO/auth/confirm`, caso o template personalizado seja adotado.

O callback também atende recuperação de senha usando um destino interno restrito. Não autorize curingas amplos em produção. Configure SMTP próprio antes de abrir o cadastro ao público para controlar limites, reputação e entrega.

## Checklist antes de publicar

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run format:check
npm run build
npm run test:e2e
```

Também valide cadastro, confirmação, recuperação de senha, logout e isolamento entre duas contas no projeto Supabase de produção. Troque `robots` para permitir indexação somente quando páginas públicas e política de privacidade estiverem prontas.
