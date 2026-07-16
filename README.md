# Crawler de Produtos do iFood

Aplicação em Node.js e TypeScript que recebe uma planilha com URLs de produtos do iFood, acessa cada página com Playwright, extrai dados estruturados (título, preços, imagem), classifica falhas, persiste tudo em SQLite e exporta os resultados em JSON e CSV.

Projetada para processar até 1.000 URLs com concorrência controlada, limite de requisições, retentativas seletivas, retomada de execuções interrompidas, métricas e logs estruturados que servem como evidência da execução.

## Sumário

- [Visão geral](#visão-geral)
- [Requisitos](#requisitos)
- [Início rápido](#início-rápido)
- [Entrada: planilha de URLs](#entrada-planilha-de-urls)
- [Como executar](#como-executar)
  - [Execução padrão](#execução-padrão)
  - [Amostra controlada](#amostra-controlada)
  - [Uma única URL](#uma-única-url)
  - [Retomar uma execução interrompida](#retomar-uma-execução-interrompida)
  - [Modo supervisionado (bloqueios)](#modo-supervisionado-bloqueios)
- [Configuração por variáveis de ambiente](#configuração-por-variáveis-de-ambiente)
- [Saídas e evidências](#saídas-e-evidências)
- [Banco de dados e migrações](#banco-de-dados-e-migrações)
- [Docker](#docker)
- [Execução na AWS](#execução-na-aws)
- [Testes](#testes)
- [Arquitetura e documentação](#arquitetura-e-documentação)
- [Solução de problemas](#solução-de-problemas)
- [Limitações conhecidas](#limitações-conhecidas)

## Visão geral

O fluxo principal da aplicação:

1. Lê e valida a planilha de entrada.
2. Normaliza as URLs e identifica duplicidades.
3. Cria uma execução (`run`) e seus trabalhos (`jobs`) no SQLite.
4. Processa as URLs com workers Playwright, agrupadas por loja (`merchantId`) para reutilizar sessão, cookies e contexto aquecido do navegador.
5. Extrai dados da resposta da API, JSON-LD, estado incorporado, metadados e DOM.
6. Classifica falhas em temporárias e permanentes.
7. Retenta apenas falhas temporárias, com backoff exponencial e jitter.
8. Persiste resultados e tentativas imediatamente.
9. Gera os arquivos finais e o resumo da execução.

![Mapa mental da arquitetura do crawler](MAPA_MENTAL.png)

O arquivo [`MAPA_MENTAL.png`](MAPA_MENTAL.png) mostra visualmente a entrada, a fila persistida, os workers, as retentativas, o armazenamento, as métricas e a saída.

**Tecnologias:** Node.js 22 · TypeScript · Playwright · SQLite nativo do Node.js · Zod · Pino · Vitest · Docker e Docker Compose.

## Requisitos

- Node.js `22.13.0` ou superior da linha 22 (a versão do projeto está em `.nvmrc`: `22.22.0`);
- npm;
- acesso à internet para instalar dependências, baixar o navegador e acessar o iFood.

Docker é opcional — necessário apenas para a [execução em contêiner](#docker) ou [na AWS](#execução-na-aws).

## Início rápido

Na raiz do projeto:

```bash
npm ci                            # instala as dependências exatas do lockfile
npx playwright install firefox    # baixa o navegador usado pelo crawler
npm run validate                  # tipos + testes + build limpo
```

Coloque a planilha em `input/input.xlsx` e execute:

```bash
npm run crawl
```

Pronto. O terminal mostra o identificador da execução, o percentual concluído, sucessos e falhas em tempo real e, ao final, o resumo e os caminhos dos arquivos exportados.

> Se o instalador do Playwright indicar ausência de bibliotecas do sistema, execute `npx playwright install --with-deps firefox` com as permissões adequadas.

## Entrada: planilha de URLs

A entrada é uma planilha `.xlsx`:

- a primeira linha deve conter o cabeçalho, com a coluna padrão chamada `url`;
- cada linha seguinte representa uma URL;
- URLs vazias são contabilizadas separadamente;
- URLs inválidas geram registros de erro;
- URLs duplicadas preservam a rastreabilidade da linha original sem repetir o acesso ao site.

| url |
| --- |
| `https://www.ifood.com.br/delivery/...?...` |
| `https://www.ifood.com.br/delivery/...?...` |

O comando `npm run crawl` procura a planilha nesta ordem: `input/input.xlsx` → primeiro `.xlsx` em `input/` → primeiro `.xlsx` na raiz (sempre em ordem alfabética, ignorando temporários do Excel iniciados por `~$`).

Para conferir a planilha sem abrir o navegador:

```bash
npm run inspect:input -- "input/input.xlsx"
# com aba e coluna específicas:
npm run inspect:input -- "input/input.xlsx" "Nome da aba" "Nome da coluna"
```

O comando informa quantidade de linhas, URLs válidas, inválidas, duplicadas, vazias e uma amostra dos registros.

Para uma análise estrutural — lojas únicas, itens por loja e potencial de agrupamento:

```bash
node scripts/analyze-input.mjs input/input.xlsx
```

Na planilha do desafio, as 999 URLs pertencem a apenas 11 lojas em 6 cidades (~91 itens por loja), o que torna o agrupamento por loja a ordem natural de processamento.

## Como executar

### Execução padrão

```bash
npm run crawl
```

Configuração padrão: banco `data/crawler.sqlite`, Firefox, 2 workers, 1 nova navegação por segundo. Ao final exporta os arquivos de saída automaticamente.

Para controlar cada parâmetro, use o modo persistido explícito:

```bash
npm run crawl:persisted -- create "input/input.xlsx" "data/crawler.sqlite" firefox 2 1 1000 300000
```

Parâmetros, na ordem: modo (`create`), planilha, banco SQLite, navegador (`firefox` ou `chromium`), workers concorrentes, máximo de navegações iniciadas por intervalo, intervalo do limitador (ms) e idade máxima de um trabalho em processamento antes de ser recuperado (ms).

> Comece com concorrência baixa. Aumentar workers ou requisições pode elevar bloqueios temporários e não garante melhor desempenho.

### Amostra controlada

Para validar poucas URLs antes de uma execução maior:

```bash
npm run crawl:batch -- "input/input.xlsx" 20 firefox 2 1 1000
```

Parâmetros: arquivo, limite de URLs, navegador, concorrência, máximo de inícios e intervalo (ms). O relatório JSON completo é exibido ao final.

O progresso separa os desfechos por página processada — `ok` (extraída), `indisp` (produto removido/indisponível), `bloq` (anti-bot) e `err` (demais erros) — e o resumo final mostra a mesma quebra. Página bloqueada é falha de acesso, não de extração: se `bloq` domina, o IP está sinalizado; interrompa e tente mais tarde em vez de insistir.

### Uma única URL

```bash
npm run crawl:url -- "<url>" firefox      # extração completa de uma URL
npm run inspect:url -- "<url>" amostra firefox   # inspeção técnica da página
```

### Retomar uma execução interrompida

Toda execução informa um `runId` ao iniciar. Para continuar de onde parou:

```bash
npm run crawl:persisted -- resume "<run-id>" "data/crawler.sqlite" firefox 2 1 1000 300000
```

A retomada reaproveita o mesmo banco, não repete trabalhos concluídos, recupera trabalhos interrompidos antigos, requeue de falhas retryáveis, mantém o histórico de tentativas e preserva a idempotência.

### Modo supervisionado (bloqueios)

O iFood protege as páginas de produto com verificação anti-bot (PerimeterX). Quando o IP é sinalizado, as requisições passam a ser recusadas por horas — continuar processando nesse estado só acumula falhas e prolonga o bloqueio.

O modo supervisionado lida com isso sem intervenção manual:

```bash
npm run crawl:supervised -- "input/input.xlsx"
```

Como funciona:

- o controlador de tráfego observa uma janela ampla das tentativas mais recentes;
- ao detectar bloqueio sustentado, a execução para com elegância: trabalhos em andamento terminam, os demais ficam `pending` e a execução recebe o estado `interrupted`;
- o supervisor aguarda o período configurado (`BLOCK_COOLDOWN_HOURS`) e retoma a mesma execução, reprocessando inclusive as URLs bloqueadas;
- o ciclo se repete até concluir todas as URLs ou atingir `BLOCK_MAX_CYCLES`;
- ao esgotar os ciclos ou o orçamento de tempo (`RUN_BUDGET_HOURS`), o supervisor **fecha a execução sozinho**: faz uma última passada com `BLOCK_STRATEGY=continue`, os bloqueios restantes viram resultado definitivo e todos os exports são gerados — nenhuma intervenção manual é necessária.

O modo supervisionado **não contorna** a proteção do site: apenas respeita o tempo de espera e retoma quando o acesso volta, mantendo um único IP e taxa baixa de requisições.

### Estratégia diante de bloqueio (`BLOCK_STRATEGY`)

- `pause` (padrão do código): comportamento acima — pausas adaptativas, interrupção elegante e retomada em ciclos. Maximiza a extração, mas sob bloqueio persistente a execução pode levar muitas horas ou dias.
- `continue`: mantém apenas o limitador de taxa; cada página bloqueada falha rápido, é registrada como resultado definitivo (`BLOCKED`, com evidência) e a lista segue até o fim em uma única passada. A execução completa e exporta os resultados mesmo com bloqueios. Não contorna a proteção — continua um único IP, 1 worker e uma navegação a cada poucos segundos; apenas aceita a recusa como resposta em vez de esperar.

### Roteiro recomendado para coletar o máximo em um dia

1. **Descanse o IP** por algumas horas sem crawls (bloqueios recentes prolongam a sinalização do anti-bot).
2. **Sonde a janela** com poucas URLs e veja o bloco `Detalhamento` impresso ao final:
   ```bash
   npm run crawl:batch -- "input/input.xlsx" 6 firefox 1 1 4000
   ```
3. **Janela boa (extrações > 0, poucas bloqueadas)?** Rode a lista completa em modo extração-primeiro; anote o id da execução impresso na primeira linha:
   ```bash
   npm run crawl:supervised -- "input/input.xlsx"
   ```
4. **Chegou o prazo e a execução não terminou?** Interrompa com `Ctrl-C` e feche a mesma execução em uma passada final, transformando os bloqueios restantes em resultado definitivo — isso completa a execução e gera todos os exports com o que foi extraído até ali:
   ```bash
   BLOCK_STRATEGY=continue npm run crawl:persisted -- resume <run-id> data/crawler.sqlite firefox 1 1 4000
   ```
   (Variáveis definidas na linha de comando têm precedência sobre o `.env`.)

**Códigos de saída** (também de `npm run crawl` e `crawl:persisted`, o que permite automatizar a retomada em outros orquestradores):

| Código | Significado |
| --- | --- |
| `0` | Execução concluída ou encerrada por sinal |
| `75` | Bloqueio sustentado sem retomada bem-sucedida dentro do limite de ciclos |

## Configuração por variáveis de ambiente

Todas opcionais — os padrões estão em `.env.example`. Os scripts npm carregam o arquivo `.env` automaticamente (`node --env-file-if-exists=.env`); basta copiar o exemplo:

```bash
cp .env.example .env
```

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `CRAWLER_DATABASE_PATH` | `data/crawler.sqlite` | Caminho do banco SQLite |
| `CRAWLER_BROWSER` | `firefox` | `firefox` ou `chromium` |
| `CRAWLER_HEADLESS` | `true` | `false` abre o navegador com interface, em todos os comandos que usam navegador |
| `CRAWLER_CONCURRENCY` | `1` (supervisionado) | Workers concorrentes |
| `CRAWLER_MAX_STARTS` | `1` | Máximo de navegações iniciadas por intervalo |
| `CRAWLER_INTERVAL_MS` | `4000` (supervisionado) | Intervalo do limitador de requisições |
| `CRAWLER_NAVIGATION_TIMEOUT_MS` | `30000` | Tempo máximo de navegação por tentativa (1000–120000). O `.env.example` sugere `15000` para falhar rápido sob bloqueio |
| `CRAWLER_RESPONSE_TIMEOUT_MS` | `10000` | Tempo máximo de espera pela resposta da API do item (1000–120000). O `.env.example` sugere `8000` |
| `CRAWLER_MAX_ATTEMPTS` | `3` | Tentativas por URL dentro de uma execução (1–5). Com bloqueio ativo, `2` reduz o custo de cada URL bloqueada |
| `CRAWLER_STALE_AFTER_MS` | `300000` | Idade máxima de um trabalho `processing` antes de ser recuperado na retomada |
| `CRAWLER_OUTPUT_DIRECTORY` | `data/output` | Diretório dos arquivos exportados |
| `CRAWLER_LOG_PATH` | `evidence/execution.log` | Log estruturado da execução |
| `CRAWLER_EVIDENCE_DIRECTORY` | `evidence/errors` | Evidências de falha (HTML, captura, metadados) |
| `BLOCK_STRATEGY` | `pause` | `continue` desativa pausas e interrupção por bloqueio: URLs bloqueadas viram resultado definitivo e a execução completa em uma passada ([detalhes](#estratégia-diante-de-bloqueio-block_strategy)) |
| `BLOCK_COOLDOWN_HOURS` | `2` | Espera entre ciclos após bloqueio sustentado (aceita frações, ex.: `1.5`); sem efeito com `BLOCK_STRATEGY=continue` |
| `BLOCK_MAX_CYCLES` | `12` | Número máximo de ciclos de retomada do supervisor |
| `RUN_BUDGET_HOURS` | — | Orçamento total de tempo do supervisor (aceita frações). Ao estourar — ou ao esgotar os ciclos — o supervisor fecha a execução sozinho com uma passada final `continue`, garantindo execução completa e exports sem intervenção manual |
| `BLOCK_PROBE_URL` | — | URL de produto conhecida como boa; se informada, o supervisor verifica o acesso antes de retomar e adia a retomada se ainda estiver bloqueado |

## Saídas e evidências

Os arquivos de saída são criados já no início da execução e **atualizados em tempo real** (no máximo a cada 15 s) conforme os resultados chegam — se a execução parar a qualquer momento, o último estado permanece salvo em `data/output/`. Ao concluir, a exportação final substitui os arquivos com o resultado definitivo.

Uma execução persistida concluída gera:

```text
data/crawler.sqlite                     banco com execuções, trabalhos, tentativas e produtos
data/output/products_output.json        resultados finais em JSON
data/output/products_output.csv         resultados finais em CSV
data/output/execution_summary.json      métricas detalhadas da execução
data/output/execution_summary.txt       resumo no formato pedido pelo enunciado (total, sucessos, falhas, taxa, tempo)
evidence/execution.log                  log estruturado (JSON por linha, com timestamps ISO)
evidence/errors/                        HTML redigido, captura de tela e metadados de falhas selecionadas
```

Dados comuns de autenticação, cookies e tokens são redigidos antes da gravação do HTML de evidência.

O `execution_summary.txt` apresenta as métricas de forma transparente:

```text
Total de URLs na entrada: 999
URLs tentadas/processadas: 80
Produtos extraídos com sucesso: 50
Produtos indisponíveis: 12
Páginas bloqueadas pelo anti-bot: 18
Erros de processamento: 0
URLs ainda pendentes: 919
Taxa de sucesso entre as processadas: 62,5%
Taxa de extração sobre toda a entrada: 5,0%
Tempo total de execução: 822 minutos
Status da execução: parcial (interrompida)
```

A taxa de sucesso representa produtos efetivamente extraídos divididos pelas URLs tentadas. Produtos indisponíveis, bloqueios e erros são apresentados separadamente. Execuções parciais indicam claramente quantas URLs ficaram pendentes. O mesmo resumo é impresso ao final do `crawl:batch`.

### Formato de cada registro

Cada linha da entrada produz um registro final com `title`, `normal_price`, `discount_price`, `product_url`, `image_url`, `status`, `error_code` e `error_message`.

O campo `status` segue o contrato do enunciado — apenas dois valores:

| Status | Significado |
| --- | --- |
| `success` | Produto extraído com título e ao menos um preço |
| `error` | Qualquer outro resultado (produto indisponível, bloqueio, timeout, rede, parse, URL inválida, pendente) |

O campo `error_code` classifica o tipo de erro:

| error_code | Significado |
| --- | --- |
| `UNAVAILABLE` | Produto removido ou indisponível no catálogo |
| `BLOCKED` | Acesso recusado pelo anti-bot |
| `PROCESSING_ERROR` | Timeout, rede, parse ou outro erro de processamento |
| `PENDING` | URL ainda não tentada (execução parcial) |
| `null` | Sucesso — sem erro |

Sucesso:

```json
{
  "title": "Produto de exemplo",
  "normal_price": "R$ 19,90",
  "discount_price": "R$ 14,90",
  "product_url": "https://www.ifood.com.br/...",
  "image_url": "https://static.ifood-static.com.br/...",
  "status": "success",
  "error_code": null,
  "error_message": null
}
```

Produto indisponível:

```json
{
  "title": null,
  "normal_price": null,
  "discount_price": null,
  "product_url": "https://www.ifood.com.br/...",
  "image_url": null,
  "status": "error",
  "error_code": "UNAVAILABLE",
  "error_message": "Produto indisponível"
}
```

Bloqueio do anti-bot:

```json
{
  "title": null,
  "normal_price": null,
  "discount_price": null,
  "product_url": "https://www.ifood.com.br/...",
  "image_url": null,
  "status": "error",
  "error_code": "BLOCKED",
  "error_message": "Product request blocked"
}
```

### Métricas (`execution_summary.json`)

Além de totais, tentativas, durações (média/mediana/p95), vazão e falhas agrupadas por código e status HTTP, o resumo separa as taxas para não misturar conceitos diferentes:

| Métrica | Fórmula | O que mede |
| --- | --- | --- |
| `resolution_rate` | `(sucessos + falhas permanentes) / URLs únicas × 100` | Quanto do conjunto obteve um resultado terminal conhecido (extraído, indisponível confirmado, URL inválida ou erro permanente) |
| `extraction_rate` | `sucessos / (URLs únicas − indisponíveis − inválidas) × 100` | Quanto foi extraído considerando apenas URLs válidas e disponíveis |
| `block_rate` | `bloqueadas não resolvidas / URLs únicas × 100` | Quanto do conjunto permaneceu bloqueado pela proteção anti-bot |
| `success_rate` | `sucessos / processadas × 100` | Taxa bruta, mantida por compatibilidade |

Os contadores correspondentes também são exportados: `resolved_count`, `unavailable_count`, `invalid_url_count` e `blocked_unresolved_count`. Um produto removido corretamente classificado conta para a resolução, mas não infla a taxa de extração — e um bloqueio não conta como produto inexistente.

### Códigos de falha

| Código | Significado | Retentável |
| --- | --- | --- |
| `UNAVAILABLE` | Produto removido ou indisponível | Não |
| `BLOCKED` | Bloqueio temporário ou acesso recusado | Sim |
| `RATE_LIMITED` | Limite de requisições atingido | Sim |
| `TIMEOUT` | Tempo limite excedido | Sim |
| `NETWORK` | Falha de navegação ou rede | Sim |
| `SERVER_ERROR` | Erro temporário do servidor | Sim |
| `PARSE_ERROR` | A página respondeu, mas os dados não puderam ser extraídos | Não |

### Regenerar os arquivos de saída

Uma execução concluída pode ser exportada novamente sem acessar o iFood:

```bash
npm run export:run -- "<run-id>" "data/crawler.sqlite" "data/output"
```

## Banco de dados e migrações

As migrações ficam em `database/sqlite/migrations/` e são aplicadas automaticamente pelo fluxo persistido. Verificação manual:

```bash
npm run db:status -- "data/crawler.sqlite"
npm run db:migrate -- "data/crawler.sqlite"
```

## Docker

O projeto contém `Dockerfile`, `compose.yaml` e `.dockerignore`. A imagem usa a versão oficial do Playwright compatível com o projeto, roda com usuário sem privilégios (`pwuser`) e mantém entrada, banco, saída e evidências em volumes separados. A configuração foi validada em produção em EC2 (2026-07-14).

O contêiner executa o **modo supervisionado por padrão**: inicia, para com elegância ao detectar bloqueio sustentado, aguarda e retoma automaticamente, usando volumes persistentes.

```bash
mkdir -p data/output evidence/errors
docker compose build

# Em hosts Linux, ajuste o dono dos volumes para o usuário do contêiner
# (pwuser costuma ser UID 1001 na imagem noble; sem isso a primeira escrita falha com EACCES):
CONTAINER_UID=$(docker run --rm --entrypoint id ifood-product-crawler:local -u)
sudo chown -R "$CONTAINER_UID" data evidence

docker compose up -d
docker compose logs -f
```

A planilha deve estar em `input/input.xlsx`. A configuração é feita pelas variáveis `CRAWLER_*` e `BLOCK_*` no `compose.yaml` ou no ambiente:

```bash
BLOCK_COOLDOWN_HOURS=1 BLOCK_MAX_CYCLES=24 docker compose up -d
```

Execução única, sem supervisor, quando for necessário controlar cada etapa:

```bash
docker compose run --rm crawler dist/cli/crawl-persisted.js create "/app/input/input.xlsx" "/app/data/crawler.sqlite" firefox 1 1 4000 300000
# retomada:
docker compose run --rm crawler dist/cli/crawl-persisted.js resume "<run-id>" "/app/data/crawler.sqlite" firefox 1 1 4000 300000
```

> Importante: cada início do serviço cria uma **nova** execução. Para retomar uma execução específica, use o comando `resume` acima. Não use `docker compose down` antes de coletar os logs do console — isso remove o contêiner e apaga os logs do Docker (o `stop` é seguro).

## Execução na AWS

O roteiro completo — EC2 temporária em `sa-east-1`, Docker, coleta de evidências e encerramento manual — está em [`docs/deploy-aws.md`](docs/deploy-aws.md).

Scripts de apoio em `scripts/aws/` (os três últimos com os dados da instância atual):

| Script | Função |
| --- | --- |
| `bootstrap.sh` | user-data da instância: instala Docker e o plugin compose |
| `status.sh` | mostra estado do contêiner, progresso, falhas recentes e ciclos do supervisor |
| `collect-evidence.sh` | captura os logs do supervisor e baixa `data/` e `evidence/` para `./aws-results/` — pode rodar com a execução em andamento |
| `teardown.sh` | termina a instância e remove security group e key pair (pede confirmação) |

Atenção: IPs de datacenter são os mais penalizados pelo PerimeterX — espere maioria `BLOCKED` em nuvem. O valor da execução em cloud é a **evidência** de que o crawler roda sozinho, detecta bloqueio, aguarda, retoma e registra cada erro.

## Testes

```bash
npm test                     # todos os testes (244)
npm run validate             # tipos + testes + build limpo
npm run test:docker-config   # valida os contratos dos arquivos Docker, sem executar Docker
```

Os testes cobrem entrada, normalização, extração, classificação, retentativas, concorrência, persistência, migrações, retomada, relatórios, observabilidade, ciclo de vida do navegador e configuração Docker. São determinísticos e não dependem do site real.

## Arquitetura e documentação

```text
src/
  application/       casos de uso, resiliência, supervisão e orquestração
  cli/               comandos executáveis
  domain/            contratos e schemas do domínio
  infrastructure/    Playwright, iFood, SQLite, entrada, logs e relatórios
  inspection/        inspeção técnica de páginas
database/
  sqlite/migrations/ migrações versionadas
docs/                arquitetura, roteiro e evidências técnicas
scripts/aws/         deploy temporário em EC2
input/               local recomendado para a planilha
data/                SQLite e arquivos exportados (não versionados)
evidence/            logs e evidências de falha (não versionados)
```


## Solução de problemas

| Sintoma | Causa provável | Solução |
| --- | --- | --- |
| `EACCES` na primeira escrita dentro do contêiner | Volumes bind pertencem a outro UID no host Linux | `chown` de `data/` e `evidence/` para o UID do contêiner (ver [Docker](#docker)) |
| Playwright não instala o navegador | Bibliotecas do sistema ausentes | `npx playwright install --with-deps firefox` |
| Muitas falhas `BLOCKED` seguidas | IP sinalizado pelo PerimeterX | Esperado — use o [modo supervisionado](#modo-supervisionado-bloqueios); não aumente a concorrência |
| Erro de versão do Node | Node fora da linha 22 (`>=22.13.0`) | `nvm use` (o projeto tem `.nvmrc`) — o SQLite nativo exige Node 22 |
| Planilha não encontrada | Arquivo fora de `input/` ou temporário `~$` | Coloque em `input/input.xlsx` |

## Limitações conhecidas

- a entrada implementada atualmente é XLSX;
- o site pode aplicar bloqueios temporários conforme o volume e o comportamento da sessão;
- produtos removidos no conjunto fornecido reduzem a taxa possível de extração;
- mudanças no site podem exigir atualização dos extratores;
- dashboard e execução distribuída não fazem parte do escopo atual.
