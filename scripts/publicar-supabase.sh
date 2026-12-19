#!/usr/bin/env bash
# Publica o backend da Prateleira no Supabase (nuvem) e liga ao site no GitHub Pages.
# Uso: scripts/publicar-supabase.sh <ref-do-projeto>   (veja com: supabase projects list)
# Precisa: supabase login, gh auth login, node.
set -euo pipefail
cd "$(dirname "$0")/.."
REF="${1:?uso: scripts/publicar-supabase.sh <ref-do-projeto>}"
URL="https://$REF.supabase.co"
json() { node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{$1})"; }

echo "» Ligando a pasta ao projeto…"
supabase link --project-ref "$REF" --yes

echo "» Enviando configuração de login (URLs do site)…"
if ! supabase config push --yes >/dev/null 2>&1; then
  # Plano grátis sem SMTP próprio não aceita modelo de e-mail: envia o resto.
  echo "  (modelo de e-mail fica para quando houver SMTP próprio)"
  TMPW="$(mktemp -d)"; mkdir -p "$TMPW/supabase"; cp -r supabase/.temp "$TMPW/supabase/"
  node -e "const fs=require('fs');const s=fs.readFileSync('supabase/config.jsonc','utf8');const a=s.indexOf('      \"template\": {');const b=s.indexOf('      // Uncomment to customize notification email template');fs.writeFileSync('$TMPW/supabase/config.jsonc',a>0&&b>a?s.slice(0,a)+s.slice(b):s)"
  supabase config push --workdir "$TMPW" --yes >/dev/null
  rm -rf "$TMPW"
fi

echo "» Criando tabelas, regras de acesso (RLS) e o depósito das capas…"
supabase db push --remote --yes

echo "» Lendo a chave pública do projeto…"
CHAVE="$(supabase projects api-keys --remote="$REF" -o json | json "const m=s.match(/sb_publishable_[A-Za-z0-9_-]+/);if(m)console.log(m[0]);else{const j=JSON.parse(s);const a=(Array.isArray(j)?j:j.keys||j.api_keys||[]).find(k=>k.name==='anon');console.log(a?a.api_key:'')}")"
[[ -n "$CHAVE" ]] || { echo "Não achei a chave pública (publishable/anon)."; exit 1; }

echo "» Configurando o GitHub (variáveis públicas do site) e publicando…"
gh variable set VITE_SUPABASE_URL --body "$URL"
gh variable set VITE_SUPABASE_KEY --body "$CHAVE"
gh workflow run deploy.yml
echo
echo "Pronto. Em ~2 minutos o app estará em: https://$(gh api user -q .login).github.io/prateleira/"
