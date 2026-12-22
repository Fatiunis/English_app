# Arranca el servidor de la app y lo publica para los celulares.
# Se puede correr las veces que se quiera: si algo ya está listo, lo deja igual.
# Uso: doble clic en "Iniciar.bat".
$ErrorActionPreference = 'Stop'
$Root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
Set-Location $Root

function Write-Step($text) { Write-Host "`n==> $text" -ForegroundColor Cyan }
function Fail($text) { Write-Host "`n$text" -ForegroundColor Red; Read-Host 'Presiona Enter para cerrar'; exit 1 }

# 1. Docker
Write-Step 'Revisando Docker'
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { Fail 'Falta Docker Desktop. Corre primero Instalar.bat.' }
docker info *> $null
if ($LASTEXITCODE -ne 0) {
    $dockerExe = Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
    if (Test-Path $dockerExe) { Start-Process $dockerExe }
    Write-Host 'Esperando a que Docker Desktop arranque...'
    for ($i = 0; $i -lt 60; $i++) {
        Start-Sleep -Seconds 5
        docker info *> $null
        if ($LASTEXITCODE -eq 0) { break }
    }
    if ($LASTEXITCODE -ne 0) { Fail 'Docker no arrancó. Ábrelo a mano y vuelve a intentar.' }
}

# 2. Configuración
if (-not (Test-Path '.env')) {
    Write-Step 'Creando .env a partir de .env.example'
    Copy-Item '.env.example' '.env'
}
$envValues = @{}
Get-Content '.env' | Where-Object { $_ -match '^\s*([A-Z0-9_]+)\s*=\s*(.*)$' } | ForEach-Object {
    $envValues[$Matches[1]] = $Matches[2].Trim()
}

# 3. Modelo del tutor (Ollama instalado en Windows)
if ((Get-Command ollama -ErrorAction SilentlyContinue) -and $envValues['LLM_MODEL']) {
    Write-Step "Descargando el modelo del tutor ($($envValues['LLM_MODEL'])) si hace falta"
    ollama pull $envValues['LLM_MODEL']
} else {
    Write-Host 'Ollama no está instalado: el tutor usará el respaldo configurado en .env, si hay.' -ForegroundColor Yellow
}

# 4. Servidor
Write-Step 'Arrancando el servidor (la primera vez tarda unos minutos)'
docker compose up -d --build
if ($LASTEXITCODE -ne 0) { Fail 'docker compose falló. Revisa el mensaje de arriba.' }

Write-Host 'Esperando a que responda...'
$ok = $false
for ($i = 0; $i -lt 30; $i++) {
    try {
        Invoke-RestMethod 'http://localhost:8080/api/health' -TimeoutSec 3 | Out-Null
        $ok = $true; break
    } catch { Start-Sleep -Seconds 2 }
}
if (-not $ok) { Fail 'El servidor no respondió en http://localhost:8080. Prueba: docker compose logs' }

# 5. Cuenta técnica de PocketBase (solo la primera vez)
$marker = Join-Path $Root 'data\.superusuario-creado'
if (-not (Test-Path $marker)) {
    Write-Step 'Crear la cuenta técnica del panel (solo para mantenimiento)'
    $email = Read-Host 'Correo para el panel'
    $pass = Read-Host 'Contraseña (mínimo 10 caracteres)' -AsSecureString
    $plain = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($pass))
    docker compose exec -T pocketbase /pb/pocketbase superuser upsert $email $plain --dir=/pb/pb_data
    if ($LASTEXITCODE -ne 0) { Fail 'No se pudo crear la cuenta técnica.' }
    New-Item -ItemType File -Force $marker | Out-Null
}

# 6. Publicar con Tailscale Funnel
$publicUrl = $null
if (Get-Command tailscale -ErrorAction SilentlyContinue) {
    Write-Step 'Publicando con Tailscale Funnel'
    tailscale funnel --bg 8080
    try {
        $status = tailscale status --json | ConvertFrom-Json
        $publicUrl = 'https://' + $status.Self.DNSName.TrimEnd('.')
    } catch { }
} else {
    Write-Host 'Tailscale no está instalado: la app solo funcionará en esta computadora.' -ForegroundColor Yellow
}

Write-Host "`nTodo listo." -ForegroundColor Green
Write-Host "  Panel de administración: http://localhost:8080/_/"
if ($publicUrl) {
    Write-Host "  Dirección para la app:   $publicUrl" -ForegroundColor Green
    Set-Content -Path (Join-Path $Root 'data\direccion-servidor.txt') -Value $publicUrl
}
Write-Host "  Invitar a alguien:       doble clic en Invitar.bat"
Read-Host "`nPresiona Enter para cerrar"
