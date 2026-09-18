# FlipRadar

SaaS brasileiro para analisar compra, reforma e revenda de imóveis. O produto reúne cadastro de oportunidades, fluxo de custos, cenários editáveis, gráficos, sensibilidade, break-even, preço máximo de compra para um ROI desejado, comparação entre imóveis e simulações temporárias de negociação. Interface em português, valores em BRL e formatação `pt-BR`.

Os números representam estimativas financeiras. O sistema não classifica operações como boas ou ruins e não calcula legislação tributária: **tributos da venda são informados pelo usuário**, conforme sua situação jurídica e fiscal.

## Stack

- Next.js 16 com App Router, React 19 e TypeScript 6.
- Tailwind CSS 4, componentes próprios reutilizáveis, Lucide e fontes locais DM Sans/Manrope.
- Supabase Auth/PostgreSQL, integração SSR e Row Level Security.
- Zod 4 para validação, Decimal.js para cálculos, Recharts para gráficos.
- Vitest para testes unitários, Playwright para fluxos de navegador e ESLint 9.

As versões exatas estão no `package-lock.json`; use `npm ci` para reproduzi-las. TypeScript 6 e ESLint 9 foram mantidos por compatibilidade: TypeScript 7 e ESLint 10 ainda causaram erros nos analisadores/plugins desta versão do Next.js.

Os comandos usam o compilador Webpack oficial do Next.js. O Turbopack apresentou falha ao abrir seu processo local de CSS no ambiente macOS restrito; o build de produção com Webpack foi validado.

## Executar localmente

Use **Node.js 24 LTS**, indicado em `.nvmrc`, e npm. Na pasta do projeto, com `nvm` instalado:

```bash
nvm use
npm ci
npm run dev
```

Abra **http://127.0.0.1:3000**. Sem configuração do Supabase, a demonstração funciona automaticamente. O workspace inicial utilizava Node.js 26; `.nvmrc` mantém a recomendação LTS para instalações reproduzíveis.

| Comando                | Finalidade                                          |
| ---------------------- | --------------------------------------------------- |
| `npm run dev`          | Servidor de desenvolvimento                         |
| `npm run lint`         | ESLint, sem tolerar avisos                          |
| `npm run typecheck`    | Geração de tipos das rotas e verificação TypeScript |
| `npm test`             | Testes unitários                                    |
| `npm run test:watch`   | Testes unitários em observação                      |
| `npm run test:e2e`     | Fluxos automatizados no navegador                   |
| `npm run build`        | Build de produção                                   |
| `npm run start`        | Servidor da aplicação compilada                     |
| `npm run format:check` | Verificação do padrão Prettier                      |

Os testes de navegador precisam do Chromium do Playwright. Instale-o uma vez com `npx playwright install chromium`. Execute `npm run build` antes de `npm run test:e2e`: o Playwright inicia e encerra o servidor de produção automaticamente na porta 3000, que deve estar livre. A suíte E2E usa o modo demonstração, portanto o build de teste deve ser feito sem variáveis Supabase configuradas. Execute lint, typecheck, testes e build separadamente; o build não substitui as demais verificações.

`npm run format` formata o código; `npm run format:check` verifica o padrão sem modificar arquivos.

## Demonstração e conta

**Demonstração:** análises ficam no `localStorage` do navegador, na chave `flipradar:analyses:v1`. O primeiro acesso inclui o fictício “Apartamento Águas Claras”. Novos registros também recebem a identificação de demonstração. Alterações sobrevivem ao recarregamento, mas não são sincronizadas com outros navegadores ou com uma conta Supabase. Limpar os dados do navegador remove esse armazenamento. Restaurar a demonstração substitui os registros locais após a escolha explícita do usuário.

**Conta:** com as variáveis do Supabase configuradas, autenticação e persistência usam a conta do usuário. O acesso demonstrativo continua disponível e não concede acesso à API autenticada. O servidor verifica a identidade nas operações da API, e o banco restringe registros pelo proprietário. Não há importação automática dos dados demonstrativos para a conta.

## Configurar Supabase

1. Crie um projeto Supabase e aplique, no SQL Editor, as migrations de [`supabase/migrations`](supabase/migrations) em ordem pelo nome. A migration `202609160001_initial_schema.sql` cria tabelas, validações, índices, políticas RLS, perfil automático de usuário e a função de gravação atômica de análise/premissas. A migration `202609170001_enforce_analysis_assumptions_pair.sql` acrescenta a invariante diferida que impede uma análise sem premissas. Em um projeto que já recebeu a migration inicial, aplique somente a corretiva pendente; não reaplique a inicial.
2. Copie `.env.example` para `.env.local` e preencha os valores públicos do projeto. Mantenha `.env.local` fora do Git.

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://SEU-PROJETO.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=SUA_CHAVE_PUBLICA
```

O nome `NEXT_PUBLIC_SUPABASE_ANON_KEY` é o contrato deste aplicativo; seu valor pode ser a chave pública `publishable` recomendada pelo Supabase, ou a chave pública legada `anon`. **Não use `service_role` nem uma secret key**: o MVP não precisa de chaves administrativas. As chaves públicas operam com as permissões e políticas RLS da sessão. [Documentação de chaves do Supabase](https://supabase.com/docs/guides/getting-started/api-keys).

3. Em Authentication, habilite email/senha. Configure **Site URL** como `http://127.0.0.1:3000` no ambiente local. Nas URLs de redirecionamento permitidas, inclua `http://127.0.0.1:3000/auth/confirm` e `http://127.0.0.1:3000/auth/callback`. Abra a aplicação pelo endereço documentado. O código também canoniza `localhost` para `127.0.0.1` ao gerar o callback local, evitando que um acesso acidental pelo alias produza um novo email com outro host; cookies e armazenamento dos dois hosts continuam separados.
4. O template padrão **Confirm signup** funciona com o fluxo PKCE: o cadastro informa `/auth/callback` em `emailRedirectTo`, e o handler troca o código por uma sessão SSR. Não é necessário editar o template padrão. Se o plano e a configuração de email do projeto permitirem um template personalizado, o fluxo alternativo usa:

```html
<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email">
  Confirmar meu email
</a>
```

`/auth/confirm` verifica o hash do template personalizado; `/auth/callback` atende o template padrão e troca o código PKCE por uma sessão. Ambos redirecionam para o dashboard em caso de sucesso e para o login com uma mensagem genérica em caso de erro. Links são de uso único: um segundo acesso, expiração ou consumo prévio por um scanner de email pode retornar `otp_expired`. Esse fluxo segue o [tutorial SSR do Supabase](https://supabase.com/docs/guides/getting-started/tutorials/with-nextjs). Para ambientes distintos, mantenha Site URL e redirects coerentes com cada domínio; consulte [URLs de redirecionamento](https://supabase.com/docs/guides/auth/redirect-urls).

5. Reinicie `npm run dev` após alterar o ambiente. Crie uma conta pela interface, confirme o email e salve uma análise. Configure o envio de emails do projeto para o uso real.

O fluxo **Esqueci minha senha** envia a recuperação para `/auth/callback?next=/redefinir-senha`. O callback aceita somente esse destino interno e troca o código por uma sessão antes de liberar a definição da nova senha. A resposta ao pedido de recuperação é neutra, sem revelar se o email está cadastrado. O provedor padrão serve para desenvolvimento; antes do lançamento, configure SMTP próprio e valide entrega, expiração e reuso dos links no ambiente externo.

### Banco e isolamento

| Estrutura                     | Responsabilidade                                                     |
| ----------------------------- | -------------------------------------------------------------------- |
| `auth.users`                  | Identidades gerenciadas pelo Supabase Auth                           |
| `public.users`                | Perfil mínimo associado à identidade                                 |
| `public.analyses`             | Imóvel e dados financeiros validados em JSONB                        |
| `public.analysis_assumptions` | Premissas dos cenários, vinculadas à análise e ao mesmo proprietário |

As tabelas públicas usam RLS. `save_analysis` executa com as permissões do usuário (`SECURITY INVOKER`) e grava dados e premissas na mesma transação. A migration corretiva usa constraint triggers diferidos: a transação pode criar as duas linhas na ordem necessária, mas o commit falha se a análise terminar sem premissas ou se suas premissas forem removidas isoladamente. A exclusão da análise continua removendo as premissas em cascata. A API valida o corpo com Zod e usa `auth.getUser()`; consultas incluem o proprietário. Cookies demonstrativos apenas selecionam o modo local e nunca autenticam a API cloud.

Existe um teste SQL transacional de isolamento em [`supabase/tests/rls.sql`](supabase/tests/rls.sql). Execute-o **em um projeto Supabase descartável**, após aplicar a migração, com `psql` e uma conexão administrativa de teste definida em `TEST_DATABASE_URL`:

```bash
psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls.sql
```

O teste cria usuários fictícios, verifica isolamento, operações permitidas, bloqueio anônimo, rollback de gravação inválida e exclusão em cascata. Finaliza com `ROLLBACK`. A execução desse comando contra o Supabase e a entrega real de emails dependem de um projeto externo configurado; os testes locais não comprovam esses serviços externos.

`npm test` também executa todas as migrations e esse mesmo script SQL em **PostgreSQL incorporado via PGlite**, com roles e `auth.uid()` de teste. Assim, RLS, transação, integridade análise/premissas e cascata são verificados localmente. Testes marcados conceitualmente como mock validam handlers e falhas controladas; PGlite valida PostgreSQL local real. Nenhum deles substitui a validação do Supabase Auth, da entrega de emails e do isolamento entre duas contas no projeto externo.

## Modelo financeiro

Toda a matemática fica em [`src/calculations/finance.ts`](src/calculations/finance.ts). Componentes apenas consomem os resultados. Valores monetários são calculados com Decimal.js, precisão decimal de 40 dígitos, e arredondados a centavos por rubrica. Percentuais retornados pelo domínio estão em pontos percentuais: `20` significa `20%`.

```text
Aquisição = compra + ITBI + cartório + documentação + outros da aquisição
Imprevistos = reforma base × percentual de imprevistos / 100
Reforma total = reforma base + imprevistos + mobiliário + outros da reforma
Carregamento = soma dos custos mensais × meses
Corretagem = revenda × percentual de corretagem / 100
Custos da venda = corretagem + outros da venda + tributos informados
Investimento = aquisição + reforma total + carregamento
Lucro = revenda − investimento − custos da venda
ROI da operação = lucro / capital necessário × 100
Margem = lucro / revenda × 100
ROI anualizado = ((1 + lucro / capital necessário)^(12 / meses) − 1) × 100
Capital necessário = investimento + custos da venda
```

**Capital necessário = investimento + custos da venda** é a base do ROI da operação. Corretagem, tributos informados e demais despesas da venda fazem parte do capital considerado no denominador, mesmo quando pagos na revenda. **Investimento** continua sendo aquisição + reforma + carregamento. O capital é um orçamento conservador; não é uma simulação do fluxo de caixa ou de capital simultaneamente comprometido. O dashboard soma esse capital e os lucros estimados; o ROI médio é a média aritmética dos ROIs definidos, sem ponderação pelo capital.

O ROI anualizado é uma extrapolação matemática, sem promessa de rendimento ou reinvestimento. Divisão por zero, prazo zero e base negativa da potência retornam `null`, apresentado como indisponível. O formulário exige prazo inteiro entre 1 e 600 meses; o domínio também trata zero defensivamente. Valores de entrada negativos e não finitos são rejeitados. Prejuízos calculados permanecem negativos.

O break-even considera custos fixos da venda e corretagem. Sua equação contínua é `(investimento + despesas fixas da venda) / (1 − corretagem decimal)`. Para encontrar o **menor preço em centavos**, considerando também o arredondamento da corretagem, o motor resolve a versão discreta: sendo `C` o custo fixo total em centavos e `b` a corretagem decimal, os centavos mínimos são `máximo(0, piso((C − 0,5) / (1 − b)) + 1)`. Um centavo abaixo desse preço deixa prejuízo quando há custos a cobrir. Corretagem de 100% torna o cálculo indisponível e é rejeitada pelo formulário.

Para um ROI alvo não negativo `r`, o preço máximo de compra é resolvido algebricamente:

```text
Outros investimentos = investimento atual − preço de compra atual
Compra máxima = revenda / (1 + r / 100) − custos da venda − outros investimentos
```

O resultado é arredondado para baixo ao centavo para preservar o ROI desejado. Retorna indisponível se nenhum preço não negativo e capital positivo forem viáveis. ITBI, cartório e demais despesas de aquisição permanecem **valores absolutos fixos** ao simular outra compra. Financiamento, juros e tributos automáticos não fazem parte deste modelo.

Na demonstração, lucro de R$ 38.200 e capital necessário de R$ 281.800 resultam em ROI de aproximadamente 13,5557% e estimativa anualizada de 28,9490% para seis meses. A compra máxima para ROI de 20% é R$ 199.866,66. A mudança do denominador não altera custos, lucro, margem ou break-even. Resultados são recalculados a partir dos parâmetros salvos, inclusive para análises anteriores.

A interface preserva centavos quando o valor monetário possui fração e mantém valores inteiros concisos; equilíbrio, compra máxima e detalhamento usam duas casas. Percentuais muito grandes ou muito próximos de zero usam notação científica para evitar textos ilimitados ou ocultar o sinal. Essa formatação não muda os cálculos ou os dados persistidos.

### Cenários e sensibilidade

| Cenário     | Revenda   | Reforma base | Prazo     |
| ----------- | --------- | ------------ | --------- |
| Conservador | −5%       | +15%         | +2 meses  |
| Base        | Informada | Informada    | Informado |
| Otimista    | +5%       | −5%          | −1 mês    |

As premissas são editáveis e persistidas por análise. A reforma alterada recalcula a reserva para imprevistos; mobiliário e outros custos fixos permanecem constantes. O prazo dos cenários ajustados tem mínimo de um mês. A corretagem acompanha a revenda.

A matriz combina cinco preços de revenda (`−10%, −5%, base, +5%, +10%`) com três custos de reforma (`base, +10%, +20%`). Cada célula apresenta lucro e ROI, sem classificar a oportunidade. O gráfico de composição inclui aquisição, reforma, carregamento e venda, correspondendo ao capital conservador.

## Organização

```text
src/
  app/                    Rotas, layouts, autenticação e API
  calculations/           Motor financeiro e métricas derivadas independentes da interface
  components/             Componentes compartilhados, gráficos e contexto
  features/               Dashboard, formulários, telas e schemas
  lib/                    Formatação, demonstração, repositório e Supabase
  types/                  Contratos do domínio
  proxy.ts                Renovação de sessão e proteção das páginas
tests/                    Testes automatizados
supabase/migrations/      Estrutura, validação e políticas do banco
supabase/tests/           Testes SQL de isolamento
```

Rotas principais: `/login`, `/esqueci-senha`, `/redefinir-senha`, `/dashboard`, `/analises`, `/analises/nova`, `/analises/[id]` e `/comparar`. O repositório separa persistência demonstrativa e remota; cálculos e schemas independem de ambas, permitindo futuras integrações sem inserir fórmulas nos componentes.

## Recursos da V2

- **Comparação:** selecione de duas a quatro oportunidades, defina um ROI alvo comum e compare capital, lucro, ROI, prazo, custos, valores por m², break-even e limite de compra. A seleção é temporária e não modifica os registros.
- **Simular negociação:** no detalhe, altere compra, reforma, prazo, revenda, corretagem e ROI alvo sem salvar. A tela mostra valores atuais, simulados e deltas usando o mesmo motor financeiro.
- **Duplicação:** cria um novo registro com novo ID, datas próprias e cópia independente dos dados e premissas. Funciona na demonstração e em conta.
- **Carteira:** filtros por cidade, bairro, tipo, resultado, ROI, capital e prazo, busca sem acentos, ordenação e paginação no navegador.
- **Exportação:** CSV UTF-8 com uma linha por análise e backup JSON de entradas e premissas. Não há importação automática.
- **Relatório:** `Imprimir / Salvar PDF` usa a impressão do navegador com layout próprio, hierarquia financeira, cenários, custos e aviso de estimativa.
- **Referências por imóvel:** desconto sobre anúncio, valores por m², ganho entre compra e revenda e distâncias até break-even e compra máxima.
- **Dashboard:** quantidade, capital, lucro potencial, ROI médio, margem média, prazo médio, análise em foco e oportunidades recentes.

O formulário avisa sobre alterações não salvas ao fechar ou recarregar a página e ao usar seu botão de cancelamento. O navegador não oferece uma API universal para interceptar com segurança toda navegação interna. O bloco V2.1 implementa concorrência otimista por `version`, com preservação de rascunho e resolução explícita de conflitos. Sua migration permanece pendente de revisão e aplicação externa; limites e ordem de rollout estão em `DEPLOY.md`.

## Verificação e deploy

Antes de publicar:

```bash
npm run lint
npm run typecheck
npm test
npm run format:check
npm run build
npm run test:e2e
```

Os testes financeiros cobrem composição dos custos, ROI, margem, anualização, corretagem, break-even, compra máxima, cenários, sensibilidade, agregação, validação e limites como zero e prejuízo.

Validação local executada: **144 testes Vitest e 56 testes Playwright aprovados**, além de lint, TypeScript, formatação e build de produção. Os testes de navegador verificam desktop e celular, CRUD demo, persistência após recarga, cenários editáveis, compra máxima, comparação, simulador, duplicação, filtros, exportações, relatório, alterações não salvas, recuperação de senha local, estados de erro, restauração confirmada, ausência de overflow e ausência de erros/avisos no console nos fluxos testados. Também cobrem a primeira tentativa de salvar campos inválidos, a manutenção da validação no blur, a sidebar mobile fora da ordem de Tab quando fechada, retorno de foco, centavos próximos de zero e valores extremos sem overflow em 390, 430, 768 e 1440 px. Incluem verificação automatizada de acessibilidade WCAG A/AA com axe em dashboard, formulário, análise, comparação, login, recuperação e redefinição. Os testes Vitest cobrem ainda handlers Auth simulados, proteção das rotas, API e RLS/PGlite. Uma auditoria automatizada não substitui uma avaliação completa de acessibilidade nem comprova entrega de email no serviço externo.

**Vercel:** importe o repositório como projeto Next.js, selecione Node.js 24, configure as duas variáveis públicas antes do build e use `npm run build`. Aplique todas as migrations no Supabase de produção. Defina a Site URL como a origem HTTPS canônica da aplicação e autorize somente `https://SEU-DOMINIO/auth/callback` e, se o template personalizado for usado, `https://SEU-DOMINIO/auth/confirm`. Mantenha também os redirects locais apenas no projeto de desenvolvimento. Configure SMTP próprio antes de uso público para controlar reputação, limites e entrega. As variáveis `NEXT_PUBLIC_*` são incorporadas ao build; alterações exigem novo build. O checklist detalhado está em [`DEPLOY.md`](DEPLOY.md).

**Servidor Node:** execute `npm ci`, as verificações, `npm run build` e `npm run start`. O script escuta em `127.0.0.1:3000`; coloque um proxy reverso HTTPS à frente e use um gerenciador de processos. Para containers, configure o binding conforme a plataforma. O aplicativo usa cookies e Route Handlers, portanto requer execução de servidor. Consulte a [documentação de deploy do Next.js](https://nextjs.org/docs/app/getting-started/deploying).

O repositório prepara o deploy; não provisiona automaticamente hospedagem, domínio, projeto Supabase ou serviço de email.

## Evoluções futuras

- Histórico de revisões, compartilhamento controlado e importação explícita da demonstração.
- Hardening futuro dos caminhos legados de escrita; a concorrência V2 usa `version`, conforme os limites documentados em `DEPLOY.md`.
- Custos percentuais de aquisição e cenários de financiamento com fluxo de caixa.
- Observabilidade, limites operacionais e monitoramento de entrega de email.
- Pagamentos, importação de portais e IA somente em fases futuras, com requisitos e integrações próprios.
