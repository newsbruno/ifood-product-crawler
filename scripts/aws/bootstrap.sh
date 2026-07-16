#!/bin/bash
set -euxo pipefail

dnf update -y
dnf install -y docker git rsync
systemctl enable --now docker
usermod -aG docker ec2-user

COMPOSE_VERSION=v2.29.7
mkdir -p /usr/local/lib/docker/cli-plugins
curl -SL "https://github.com/docker/compose/releases/download/${COMPOSE_VERSION}/docker-compose-linux-x86_64" \
  -o /usr/local/lib/docker/cli-plugins/docker-compose
chmod +x /usr/local/lib/docker/cli-plugins/docker-compose

install -d -o ec2-user -g ec2-user /home/ec2-user/neogrid
