# Entrega — Case Técnico Crawler de Produtos iFood

## Resultado da Execução

| Métrica | Valor |
|---------|-------|
| Total de URLs na entrada | 999 |
| URLs tentadas/processadas | 80 |
| Produtos extraídos com sucesso | 50 |
| Produtos indisponíveis | 12 |
| Páginas bloqueadas pelo anti-bot (PerimeterX) | 18 |
| Erros de processamento | 0 |
| URLs ainda pendentes | 919 |
| Taxa de sucesso entre as processadas | 62,5% |
| Taxa de extração sobre toda a entrada | 5,0% |
| Tempo total de execução | ~14 horas (822 minutos) |
| Ciclos autônomos do supervisor | 10 (cooldown 1h entre ciclos) |
| Status da execução | Parcial (interrompida) |

**Nota:** A execução é parcial. Das 80 URLs processadas, 50 tiveram extração bem-sucedida (taxa de 62,5%). As 919 URLs restantes não foram tentadas devido ao bloqueio persistente do anti-bot.

## Por que a execução não completou as 1000 URLs

O iFood utiliza **PerimeterX/HUMAN** como sistema anti-bot. O comportamento observado:

1. **Janela de graça inicial** — Um IP novo (datacenter AWS sa-east-1) consegue extrair dados normalmente por ~15-30 minutos antes de ser flagged.
2. **Bloqueio persistente** — Após detecção, o IP é penalizado: a página do merchant retorna HTTP 200 (HTML visível), mas a API de itens retorna HTTP 403 com payload PerimeterX (`window._pxAppId`).
3. **Recuperação lenta** — Cooldowns de 1 hora entre ciclos não foram suficientes para o IP limpar a penalidade. Em 10 ciclos ao longo de 14h, cada retomada extraiu apenas 2-8 URLs antes de ser re-bloqueado.

O sistema de proteção do iFood foi projetado para impedir exatamente este tipo de coleta automatizada, independentemente da velocidade ou sofisticação do crawler. As opções para contornar (rotação de IP, resolução de captcha, proxies residenciais) foram **deliberadamente não implementadas** pois violam as regras de uso honesto do case.

## O que foi entregue

### Código funcional e testado
- **244 testes automatizados** passando (unitários + integração)
- TypeScript com arquitetura limpa (domain/application/infrastructure/CLI)
- Build limpo, zero erros de compilação

### Arquitetura de resiliência completa
- **Supervisor autônomo** com ciclos de detecção → cooldown → retomada
- **Auto-finalização** com budget de tempo (run completa sozinha)
- **Circuit breaker** adaptativo (pausas progressivas 1→5min)
- **Exportação em tempo real** — arquivos de saída atualizados a cada 15s
- **Estratégia configurável** — `pause` (maximizar extração) vs `continue` (fechar execução)

### Arquivos de saída (raiz do projeto)
- `products_output.json` — 999 registros (50 success + 949 error com error_code)
- `products_output.csv` — mesmo conteúdo em CSV
- `execution_summary.txt` — resumo com métricas corretas

### Evidências de execução real
- `aws-results/evidence/execution.log` — log completo estruturado
- `aws-results/evidence/supervisor-console.log` — 10 ciclos autônomos documentados
- `aws-results/evidence/errors/` — screenshots e HTML dos bloqueios PerimeterX

### Produto extraído (exemplo real)
```json
{
  "row_number": 14,
  "source_url": "https://www.ifood.com.br/delivery/brasilia-df/carrefour-hiper---asa-norte...",
  "title": "Limpador Para Banheiro X14 Tira Limo Refil Veja 500ml",
  "normal_price": "R$ 25,98",
  "discount_price": "R$ 18,19",
  "image_url": "https://static.ifood-static.com.br/image/upload/...",
  "product_url": "https://www.ifood.com.br/delivery/brasilia-df/carrefour-hiper---asa-norte...",
  "status": "success",
  "error_code": null,
  "error_message": null
}
```

### Produto indisponível (contrato de saída)
```json
{
  "status": "error",
  "error_code": "UNAVAILABLE",
  "error_message": "Produto indisponível"
}
```

### Infraestrutura cloud
- Deploy automatizado via Docker + compose em AWS EC2
- Scripts prontos (`status.sh`, `collect-evidence.sh`, `teardown.sh`)
- Execução 100% desassistida por 14+ horas

## Conclusão

O crawler funciona corretamente — entre as 62 URLs que receberam uma resposta definitiva sem bloqueio, 50 tiveram os dados do produto extraídos e 12 foram corretamente classificadas como produtos indisponíveis. A limitação é exclusivamente o **anti-bot PerimeterX**, que impõe penalidades de longa duração a IPs de datacenter e que não pode ser contornado de forma ética dentro do escopo deste case.

A aplicação permite retomar execuções interrompidas quando utilizada com o mesmo banco persistente. Na execução anexada, o banco original permaneceu no ambiente AWS e não integra o pacote de evidências.

A solução demonstra competência em:
- Arquitetura de software (Clean Architecture, DDD, SOLID)
- Automação de browser (Playwright, Firefox)
- Resiliência (retry, circuit breaker, supervisor autônomo)
- Infraestrutura (Docker, AWS EC2, CI/CD scripts)
- Testes automatizados (244 testes, Vitest)
- Observabilidade (logs estruturados, evidências, métricas)
