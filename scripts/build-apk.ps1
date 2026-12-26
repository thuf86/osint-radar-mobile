# Build Android assinado no Windows PowerShell 5.1 e PowerShell 7.
# Requer Node.js 22+, JDK 17/21 e Android SDK (Android Studio).
[CmdletBinding()]
param([ValidateSet('arm64-v8a','arm64-v8a,armeabi-v7a','arm64-v8a,armeabi-v7a,x86_64','x86_64')][string]$Architectures='arm64-v8a,armeabi-v7a,x86_64')
$ErrorActionPreference='Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
function Run([string]$Exe,[string[]]$Arguments) {
  & $Exe @Arguments
  if($LASTEXITCODE -ne 0){throw "$Exe falhou (codigo $LASTEXITCODE)."}
}
if(-not (Get-Command node -ErrorAction SilentlyContinue)){throw 'Instale Node.js 22 ou superior (winget install OpenJS.NodeJS.LTS).'}
if(-not (Get-Command java -ErrorAction SilentlyContinue)){throw 'Instale JDK 17/21 e configure JAVA_HOME/PATH.'}
if(-not (Get-Command keytool -ErrorAction SilentlyContinue)){throw 'keytool nao encontrado no JDK.'}
if(-not $env:ANDROID_HOME){$env:ANDROID_HOME=Join-Path $env:LOCALAPPDATA 'Android\Sdk'}
if(-not (Test-Path $env:ANDROID_HOME)){New-Item -ItemType Directory -Path $env:ANDROID_HOME -Force | Out-Null}
$manager=Get-ChildItem (Join-Path $env:ANDROID_HOME 'cmdline-tools') -Recurse -Filter 'sdkmanager.bat' -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -First 1
if(-not $manager){
  Write-Host 'Baixando Android SDK Command-line Tools do servidor oficial do Google...' -ForegroundColor Cyan
  $temporary=Join-Path ([System.IO.Path]::GetTempPath()) ("radar-sdk-"+[Guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $temporary -Force | Out-Null
  try {
    $zip=Join-Path $temporary 'tools.zip'
    [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest -Uri 'https://dl.google.com/android/repository/commandlinetools-win-13114758_latest.zip' -OutFile $zip -UseBasicParsing
    if((Get-FileHash $zip -Algorithm SHA1).Hash.ToLowerInvariant() -ne '54a582f3bf73e04253602f2d1c80bd5868aac115'){throw 'Checksum oficial nao confere. Download interrompido.'}
    Expand-Archive -Path $zip -DestinationPath $temporary -Force
    $toolsDirectory=Join-Path $env:ANDROID_HOME 'cmdline-tools'
    New-Item -ItemType Directory -Path $toolsDirectory -Force | Out-Null
    $target=Join-Path $toolsDirectory '19.0'
    if(Test-Path $target){throw 'Pasta SDK 19.0 ja existe mas sdkmanager nao foi encontrado. Verifique a instalacao.'}
    Move-Item -Path (Join-Path $temporary 'cmdline-tools') -Destination $target
  }finally{Remove-Item $temporary -Recurse -Force -ErrorAction SilentlyContinue}
}
$env:ANDROID_SDK_ROOT=$env:ANDROID_HOME
$sdkPackages=@('platforms;android-36','build-tools;36.0.0','platform-tools','ndk;27.1.12297006','cmake;3.22.1')
$needed=@($sdkPackages | Where-Object {-not (Test-Path (Join-Path $env:ANDROID_HOME ($_ -replace ';','\')))})
if($needed.Count -gt 0){
  $manager=Get-ChildItem (Join-Path $env:ANDROID_HOME 'cmdline-tools') -Recurse -Filter 'sdkmanager.bat' -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -First 1
  if(-not $manager){throw 'Instale Android SDK Command-line Tools (latest) pelo SDK Manager do Android Studio e execute o script novamente.'}
  Write-Host '0/5 Instalando componentes Android SDK. Leia e aceite as licencas quando solicitado.' -ForegroundColor Cyan
  Run $manager.FullName @('--licenses',"--sdk_root=$env:ANDROID_HOME")
  Run $manager.FullName (@("--sdk_root=$env:ANDROID_HOME") + $needed)
}
Write-Host '1/5 Instalando dependencias...' -ForegroundColor Cyan
Run 'npm.cmd' @('ci','--include=dev','--no-audit','--no-fund')
Write-Host '2/5 Validando codigo e testes...' -ForegroundColor Cyan
Run 'npm.cmd' @('run','typecheck')
Run 'npm.cmd' @('test')
$credentials=Join-Path (Get-Location) 'credentials'
New-Item -ItemType Directory -Path $credentials -Force | Out-Null
$keystore=Join-Path $credentials 'release.keystore'
$envFile=Join-Path $credentials 'keystore.env'
if((Test-Path $keystore) -xor (Test-Path $envFile)){throw 'Keystore incompleto. Restaure o backup; nao gere outra chave sobre a instalacao existente.'}
if(-not (Test-Path $keystore)){
  $bytes=New-Object byte[] 24
  $rng=[System.Security.Cryptography.RandomNumberGenerator]::Create()
  try{$rng.GetBytes($bytes)}finally{$rng.Dispose()}
  $password=($bytes | ForEach-Object {$_.ToString('x2')}) -join ''
  $env:OSINT_KEYSTORE_PASSWORD=$password
  Run 'keytool' @('-genkeypair','-noprompt','-keystore',$keystore,'-storetype','PKCS12','-alias','osint-radar-mobile','-keyalg','RSA','-keysize','3072','-validity','10950','-dname','CN=OSINT Radar Mobile','-storepass:env','OSINT_KEYSTORE_PASSWORD')
  @("OSINT_KEYSTORE_PASSWORD=$password",'OSINT_KEY_ALIAS=osint-radar-mobile') | Set-Content -Path $envFile -Encoding ASCII
  Write-Warning 'Guarde credentials em backup privado. Nao compartilhe a chave de assinatura.'
}
foreach($line in (Get-Content $envFile)){
  if($line -match '^(OSINT_KEYSTORE_PASSWORD|OSINT_KEY_ALIAS)=(.+)$'){[Environment]::SetEnvironmentVariable($Matches[1],$Matches[2],'Process')}
}
$env:OSINT_KEYSTORE_FILE=$keystore
$env:CI='1'
$env:NODE_ENV='production'
try{
  Write-Host '3/5 Gerando projeto Android...' -ForegroundColor Cyan
  Run 'npx.cmd' @('expo','prebuild','--platform','android','--clean','--no-install')
  Write-Host '4/5 Compilando APK release...' -ForegroundColor Cyan
  Push-Location android
  try{Run '.\gradlew.bat' @(':app:assembleRelease','--no-daemon',"-PreactNativeArchitectures=$Architectures")}finally{Pop-Location}
  Write-Host '5/5 Validando e copiando APK...' -ForegroundColor Cyan
  $version=(Get-Content app.json -Raw | ConvertFrom-Json).expo.version
  New-Item -ItemType Directory -Path build -Force | Out-Null
  $signer=Get-ChildItem (Join-Path $env:ANDROID_HOME 'build-tools') -Recurse -Filter 'apksigner.bat' | Sort-Object FullName -Descending | Select-Object -First 1
  foreach($apk in (Get-ChildItem 'android\app\build\outputs\apk\release' -Filter '*.apk')){
    $abi=$apk.Name -replace '^app-(.*)-release\.apk$','$1'
    $out=Join-Path (Get-Location) "build\OSINT-Radar-Mobile-v$version-$abi.apk"
    Copy-Item $apk.FullName $out -Force
    if($signer){Run $signer.FullName @('verify','--verbose',$out)}
    Write-Host "APK: $out" -ForegroundColor Green
  }
  Write-Host 'Copie para o celular, permita instalacao da fonte e abra. Nenhuma API e obrigatoria.'
}finally{
  Remove-Item Env:OSINT_KEYSTORE_PASSWORD,Env:OSINT_KEYSTORE_FILE,Env:OSINT_KEY_ALIAS -ErrorAction SilentlyContinue
}
