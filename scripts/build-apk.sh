#!/usr/bin/env bash
# Gera o APK de release assinado, sem conta Expo. Requer JDK 17+ e Android SDK (ANDROID_HOME).
#   bash scripts/build-apk.sh          → release assinado
#   bash scripts/build-apk.sh debug    → APK de depuração (precisa do Metro rodando)
#   ABIS=arm64-v8a bash scripts/build-apk.sh → só ARM64
set -euo pipefail
cd "$(dirname "$0")/.."

variant="${1:-release}"
: "${ANDROID_HOME:?Defina ANDROID_HOME com o caminho do Android SDK}"
command -v java >/dev/null || { echo "Instale o JDK 17 ou mais novo"; exit 1; }

if [[ "$variant" == release ]]; then
  creds="credentials"
  if [[ -f "$creds/keystore.env" && ! -f "$creds/release.keystore" ]] || [[ ! -f "$creds/keystore.env" && -f "$creds/release.keystore" ]]; then
    echo "Keystore incompleto: restaure seu backup." >&2; exit 1
  fi
  if [[ ! -f "$creds/keystore.env" ]]; then
    # Primeira vez: cria a chave. Guarde uma cópia de credentials/ fora do projeto:
    # sem ela não é possível publicar atualizações por cima do app já instalado.
    mkdir -p "$creds" && chmod 700 "$creds"
    password="$(openssl rand -hex 24)"
    STOREPASS="$password" keytool -genkeypair -noprompt -keystore "$creds/release.keystore" -storetype PKCS12 \
      -alias osint-radar-mobile -keyalg RSA -keysize 4096 -validity 10950 -dname "CN=OSINT Radar Mobile" -storepass:env STOREPASS
    (umask 077; printf 'OSINT_KEYSTORE_PASSWORD=%s\nOSINT_KEY_ALIAS=osint-radar-mobile\n' "$password" > "$creds/keystore.env")
    echo "Chave criada em ./$creds. Faça uma cópia de segurança."
  fi
  set -a; source "$creds/keystore.env"; set +a
  export OSINT_KEYSTORE_FILE="$PWD/$creds/release.keystore"
  task=assembleRelease
else
  task=assembleDebug
fi

npm ci --include=dev --no-audit --no-fund
npm run typecheck
npm test
CI=1 npx expo prebuild --platform android --clean --no-install
(cd android && NODE_ENV=production ./gradlew ":app:$task" --no-daemon -PreactNativeArchitectures="${ABIS:-arm64-v8a,armeabi-v7a,x86_64}")

mkdir -p build
version="$(node -p "require('./app.json').expo.version")"
signer="$(find "$ANDROID_HOME/build-tools" -name apksigner -type f 2>/dev/null | sort | tail -1)"
for apk in android/app/build/outputs/apk/"$variant"/*.apk; do
  abi="$(basename "$apk" | sed -E "s/^app-(.*)-$variant.*\.apk$/\1/")"
  out="build/OSINT-Radar-Mobile-v$version-$abi$([[ "$variant" == release ]] || echo "-$variant").apk"
  cp "$apk" "$out"
  if [[ "$variant" == release && -n "$signer" ]]; then "$signer" verify --verbose "$out"; fi
  echo "APK: $PWD/$out"
done
