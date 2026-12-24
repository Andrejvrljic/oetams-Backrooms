#!/usr/bin/env bash
# Legt das Pages-Projekt an, falls es noch fehlt, und laedt game/ hoch.
set -euo pipefail
WRANGLER=wrangler@4.177.0
fehler() { echo "::error::$1"; echo "❌ $1" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"; exit 1; }
[ -n "${CLOUDFLARE_API_TOKEN:-}" ] || fehler "Das Secret CLOUDFLARE_API_TOKEN fehlt. Anlegen unter Settings -> Secrets and variables -> Actions, dann diesen Lauf neu starten."
[ -n "${CLOUDFLARE_ACCOUNT_ID:-}" ] || fehler "Das Secret CLOUDFLARE_ACCOUNT_ID fehlt. Anlegen unter Settings -> Secrets and variables -> Actions, dann diesen Lauf neu starten."
api="https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/pages/projects"
antwort=$(mktemp); trap 'rm -f "$antwort"' EXIT
frage() { curl -sS --retry 3 -o "$antwort" -w '%{http_code}' -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" -H 'Content-Type: application/json' "$@"; }
status=$(frage "$api/$PROJEKT")
if [ "$status" = 404 ]; then
  echo "Projekt $PROJEKT wird angelegt."
  status=$(frage -X POST --data "{\"name\":\"$PROJEKT\",\"production_branch\":\"main\"}" "$api")
fi
case "$status" in
  200|201) ;;
  400|401|403) jq -c '.errors // .' "$antwort" || true; fehler "Cloudflare lehnt den Zugang ab ($status). Der Token braucht die Berechtigung Account / Cloudflare Pages / Edit, und die Account ID muss dazu passen." ;;
  *) jq -c '.errors // .' "$antwort" || true; fehler "Cloudflare antwortet mit $status." ;;
esac
zweig=$(jq -r '.result.production_branch // "main"' "$antwort")
adresse=$(jq -r '.result.subdomain // empty' "$antwort")
npx --yes "$WRANGLER" pages deploy game --project-name="$PROJEKT" --branch="$zweig" --commit-dirty=true
echo "✅ Das Spiel ist online: https://${adresse:-$PROJEKT.pages.dev}" | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"
