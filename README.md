# TCC: renderização web em baixa conectividade

Código e dados do experimento do artigo "Análise comparativa de estratégias de renderização web em cenários de baixa conectividade: avaliação de desempenho entre CSR, SSR e SSG" (UNIPÊ, 2026).

## Requisitos

- Node.js 22 e pnpm 10
- Docker com Docker Compose
- Google Chrome

## Como rodar

```bash
pnpm install
pnpm docker:up
pnpm validate:experiment
```

O `docker:up` sobe o PostgreSQL, a API (porta 4180) e as versões CSR (4173), SSR (4174) e SSG (4175), todas em build de produção.

## Coleta

```bash
pnpm collect:full
pnpm collect:interactions:full
pnpm collect:advantages
```

Cada coleta grava uma pasta nova em `resultados/`.

Ambientes remotos: suba `compose.aws.yml` ou `compose.aws.optimized.yml` no servidor com `TCC_PUBLIC_HOST` definido e rode `pnpm collect:deployed:*` ou `pnpm collect:optimized:*` com `--host=<host>`. Com CDN, use `pnpm collect:cdn:*` com `--api-url`, `--base-csr`, `--base-ssr` e `--base-ssg`.

## Resultados usados no artigo

| Ambiente | Navegação (Lighthouse) | Interação | Resposta HTTP |
| --- | --- | --- | --- |
| Local | `2026-05-08T-rerun-corrected-lighthouse` | `2026-05-08T-rerun-corrected-interactions` | `2026-05-08T-rerun-corrected-advantages` |
| Remoto sem otimizações | `2026-06-02T01-06-44-773Z-aws-origin-lighthouse-full` | `2026-06-02T02-51-29-043Z-aws-origin-interactions-full` | `2026-06-02T03-43-17-769Z-aws-origin-advantages` |
| Remoto otimizado | `2026-06-02T13-43-17-239Z-aws-origin-optimized-lighthouse-full` | `2026-06-02T19-33-05-987Z-aws-origin-optimized-interactions-full` | `2026-06-02T20-24-35-064Z-aws-origin-optimized-advantages` |
| Remoto com CDN | `2026-06-03T00-27-01-778Z-aws-cdn-lighthouse-full` | `2026-06-03T02-09-22-668Z-aws-cdn-interactions-full` | `2026-06-03T03-02-25-075Z-aws-cdn-advantages` |

Em cada pasta, `metrics.csv` tem todas as medições válidas, `summary.json` as médias e medianas, `manifest.json` a configuração da coleta e `raw/` o registro de cada execução. Os servidores remotos já foram desligados.

## Licença

MIT
