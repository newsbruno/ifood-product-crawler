#!/bin/bash
# Coleta as evidências da instância EC2 para ./aws-results/ (rode da raiz do projeto).
# Pode ser executado a qualquer momento, inclusive com a execução em andamento —
# usa rsync, então rodar de novo só baixa o que mudou.
set -euo pipefail

KEY="$(dirname "$0")/../../ifood-crawler-key.pem"
HOST="ec2-user@<INSTANCE_IP>"
DEST="./aws-results"

echo "== Gerando evidence/supervisor-console.log na instância (eventos do supervisor ficam só no stderr do Docker)..."
ssh -i "$KEY" -o StrictHostKeyChecking=accept-new "$HOST" \
  'cd neogrid && docker compose logs --no-color --timestamps > evidence/supervisor-console.log && wc -l evidence/supervisor-console.log'

echo "== Baixando data/ e evidence/ para $DEST ..."
mkdir -p "$DEST"
RSH="ssh -i '$KEY' -o StrictHostKeyChecking=accept-new"
rsync -a -e "$RSH" "$HOST:/home/ec2-user/neogrid/data" "$DEST/"
rsync -a -e "$RSH" "$HOST:/home/ec2-user/neogrid/evidence" "$DEST/"

echo
echo "== Coletado em $DEST:"
du -sh "$DEST"/data "$DEST"/evidence 2>/dev/null
echo
echo "Arquivos-chave:"
ls -l "$DEST"/data/output/ 2>/dev/null || echo "  (data/output ainda vazio — exportação só ocorre quando a execução conclui; use export:run com o banco baixado se necessário)"
ls -l "$DEST"/evidence/execution.log "$DEST"/evidence/supervisor-console.log 2>/dev/null
