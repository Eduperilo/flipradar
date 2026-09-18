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

### Concorrência V2.1 — revisão local antes do rollout

A migration `202609180001_add_optimistic_concurrency.sql` ainda precisa de revisão e aplicação humana no projeto remoto. Execute o arquivo completo no SQL Editor, incluindo `BEGIN` e `COMMIT`, antes de publicar este código. O teste local usa `PGlite.exec` com o mesmo arquivo integral; não existe runner próprio de migrations no projeto. Não execute instruções isoladas nem reaplique um arquivo já aplicado.

`analyses.version` representa o agregado análise/premissas. `read_analyses_v2` lê ambas as tabelas em um único SELECT com RLS. `save_analysis_v2` devolve JSON com `id`, `version`, `created_at`, `updated_at`, `input` e `assumptions` dentro da transação que gravou os dados. POST/PUT não fazem leitura posterior ao sucesso. Conflitos usam uma leitura consistente; exclusão ocorrida antes dessa leitura resulta em 404.

A concorrência otimista está garantida para os fluxos V2 que passam pelas novas RPCs. Enquanto `save_analysis` antigo e escrita direta autenticada continuarem possíveis, não existe garantia universal contra bypass externo. A retirada desses caminhos está fora deste bloco.

No demo, Web Locks serializa a carteira inteira entre abas da mesma origem, incluindo inicialização e restauração. Sem Web Locks, a leitura permanece disponível, mas gravações são recusadas com mensagem explícita; não há fallback inseguro para gravação concorrente.

O teste de banco envia duas RPCs com `Promise.allSettled`, mas PGlite usa uma conexão única e as executa em sequência. Isso valida disputa de versões e integridade; não comprova espera por locks entre duas conexões PostgreSQL reais. Essa validação permanece necessária após revisão, em ambiente remoto de desenvolvimento. Testes de navegador exercitam abas reais e Web Locks.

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
