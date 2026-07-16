#!/bin/bash
# Status da execução do crawler na instância EC2 (rode da raiz do projeto).
set -euo pipefail

KEY="$(dirname "$0")/../../ifood-crawler-key.pem"
HOST="ec2-user@<INSTANCE_IP>"

ssh -i "$KEY" -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15 "$HOST" '
cd neogrid
STATE=$(docker inspect -f "{{.State.Status}}" neogrid-crawler-1 2>/dev/null || echo "não existe")
echo "== Contêiner: $STATE"
if [ "$STATE" != "running" ]; then
  EXIT_CODE=$(docker inspect -f "{{.State.ExitCode}}" neogrid-crawler-1 2>/dev/null || echo "?")
  echo "   Código de saída: $EXIT_CODE (0 = concluído/sinal, 75 = ciclos de bloqueio esgotados)"
fi
echo
echo "== Progresso (último evento run_progress):"
grep "\"event\":\"run_progress\"" evidence/execution.log 2>/dev/null | tail -1 \
  | sed -E "s/.*\"processed\":([0-9]+),\"successes\":([0-9]+),\"failures\":([0-9]+),\"remaining\":([0-9]+),\"success_rate\":([0-9.]+).*/   processadas: \1 | sucessos: \2 | falhas: \3 | restantes: \4 | taxa: \5%/" \
  || echo "   (ainda sem progresso registrado)"
echo
echo "== Últimas 5 falhas por código:"
grep "\"event\":\"job_finished\"" evidence/execution.log 2>/dev/null | tail -200 \
  | grep -o "\"error_code\":\"[A-Z_]*\"" | sort | uniq -c | sort -rn | head -5 \
  || echo "   (nenhuma)"
echo
echo "== Últimos eventos do supervisor (docker logs):"
SUPERVISOR=$(docker compose logs --no-log-prefix --tail 500 2>/dev/null | grep "\"event\":\"supervisor\"" | tail -5)
echo "${SUPERVISOR:-   (nenhum ciclo do supervisor ainda)}"
echo
echo "== Últimas 2 linhas do console:"
docker compose logs --no-log-prefix --tail 2 2>/dev/null
echo
echo "== Tamanho das evidências:"
du -sh evidence data 2>/dev/null'
