#!/usr/bin/env bash
# Assina APKs compilados sem assinatura (por exemplo, os do GitHub Actions). A chave nunca sai deste computador.
#   bash scripts/sign-apk.sh app-arm64-v8a-release-unsigned.apk [saida.apk]
# Usa credentials/release.keystore e credentials/keystore.env. APKSIGNER pode apontar para outro apksigner.
set -euo pipefail
in="$1"; out="${2:-${1%-unsigned.apk}.apk}"
creds="$(cd "$(dirname "$0")/.." && pwd)/credentials"
creds="${OSINT_CREDENTIALS:-$creds}"
[[ -f "$creds/release.keystore" && -f "$creds/keystore.env" ]] || { echo "Coloque release.keystore e keystore.env em $creds" >&2; exit 1; }
set -a; source "$creds/keystore.env"; set +a
signer="${APKSIGNER:-$(find "${ANDROID_HOME:?Defina ANDROID_HOME}/build-tools" -name apksigner -type f | sort | tail -1)}"
$signer sign --ks "$creds/release.keystore" --ks-key-alias "$OSINT_KEY_ALIAS" --ks-pass env:OSINT_KEYSTORE_PASSWORD --out "$out" "$in"
$signer verify --verbose --print-certs "$out"
