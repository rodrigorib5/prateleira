#!/usr/bin/env bash
# Liga o envio de e-mail da Prateleira pelo Gmail (grátis) e volta o código de 6 números.
# Sem isso, o plano grátis do Supabase só manda link (que no iPhone abre no Safari,
# não no app instalado) e só entrega para membros da organização.
#
# Antes: ative a verificação em duas etapas da conta Google e crie uma senha de app
# em https://myaccount.google.com/apppasswords (nome: "Prateleira").
# Uso, no SEU terminal (pede a senha sem mostrar):  scripts/ligar-email-gmail.sh
set -euo pipefail
cd "$(dirname "$0")/.."

REF="$(cat supabase/.temp/project-ref)"
TOKEN="${SUPABASE_ACCESS_TOKEN:-$(cat ~/.supabase/access-token 2>/dev/null || true)}"
[[ -n "$TOKEN" ]] || { echo "Faça 'supabase login' antes."; exit 1; }

read -rp "Seu Gmail (remetente): " GMAIL
read -rsp "Senha de app do Google (16 letras, não aparece): " SENHA; echo
SENHA="${SENHA// /}"
[[ ${#SENHA} -eq 16 ]] || { echo "A senha de app tem 16 letras. Confira e rode de novo."; exit 1; }

GMAIL="$GMAIL" SENHA="$SENHA" node -e '
const fs = require("fs")
const html = fs.readFileSync("supabase/templates/codigo.html", "utf8")
const assunto = "Seu código da Prateleira: {{ .Token }}"
process.stdout.write(JSON.stringify({
  external_email_enabled: true,
  smtp_host: "smtp.gmail.com",
  smtp_port: "465",
  smtp_user: process.env.GMAIL,
  smtp_pass: process.env.SENHA,
  smtp_admin_email: process.env.GMAIL,
  smtp_sender_name: "Prateleira",
  rate_limit_email_sent: 30,
  mailer_subjects_magic_link: assunto,
  mailer_templates_magic_link_content: html,
  mailer_subjects_confirmation: assunto,
  mailer_templates_confirmation_content: html,
}))' | curl -fsS -o /dev/null -X PATCH "https://api.supabase.com/v1/projects/$REF/config/auth" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" --data-binary @- \
  && echo "Pronto: os e-mails da Prateleira agora saem pelo seu Gmail, com o código de 6 números." \
  || { echo "O Supabase recusou. Confira o Gmail e a senha de app."; exit 1; }
