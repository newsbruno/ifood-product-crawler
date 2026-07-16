#!/bin/bash
# Encerra e remove TODOS os recursos AWS deste deploy (instância, security group, key pair).
# Rode somente depois de coletar as evidências com collect-evidence.sh.
set -euo pipefail

AWS_REGION=sa-east-1
INSTANCE_ID=<INSTANCE_ID>
SG_ID=<SECURITY_GROUP_ID>
KEY_NAME=ifood-crawler-key

read -r -p "Isso TERMINA a instância $INSTANCE_ID e apaga o que não foi baixado. Continuar? (digite sim) " CONFIRM
if [ "$CONFIRM" != "sim" ]; then
  echo "Cancelado."
  exit 1
fi

echo "== Terminando instância..."
aws ec2 terminate-instances --region "$AWS_REGION" --instance-ids "$INSTANCE_ID" --output text > /dev/null
aws ec2 wait instance-terminated --region "$AWS_REGION" --instance-ids "$INSTANCE_ID"
echo "== Instância terminada. Removendo security group e key pair..."
aws ec2 delete-security-group --region "$AWS_REGION" --group-id "$SG_ID"
aws ec2 delete-key-pair --region "$AWS_REGION" --key-name "$KEY_NAME"
echo "== Pronto. A chave local ifood-crawler-key.pem pode ser apagada se quiser."
