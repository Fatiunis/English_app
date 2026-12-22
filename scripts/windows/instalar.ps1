# Instala lo necesario en Windows (una sola vez): Docker Desktop, Ollama, Tailscale y Git.
# Uso: clic derecho en "Instalar.bat" > Ejecutar como administrador.
$ErrorActionPreference = 'Stop'

function Write-Step($text) { Write-Host "`n==> $text" -ForegroundColor Cyan }

if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
    Write-Host "No se encontró winget. Instala 'App Installer' desde Microsoft Store y vuelve a correr este script." -ForegroundColor Red
    exit 1
}

$apps = @(
    @{ Name = 'Docker Desktop'; Id = 'Docker.DockerDesktop'; Command = 'docker' },
    @{ Name = 'Ollama';         Id = 'Ollama.Ollama';         Command = 'ollama' },
    @{ Name = 'Tailscale';      Id = 'Tailscale.Tailscale';   Command = 'tailscale' },
    @{ Name = 'Git';            Id = 'Git.Git';               Command = 'git' }
)

foreach ($app in $apps) {
    if (Get-Command $app.Command -ErrorAction SilentlyContinue) {
        Write-Host "$($app.Name): ya instalado." -ForegroundColor Green
        continue
    }
    Write-Step "Instalando $($app.Name)"
    winget install --id $app.Id -e --accept-source-agreements --accept-package-agreements
}

Write-Host @"

Listo. Antes de seguir:
  1. Reinicia la computadora (Docker lo necesita la primera vez).
  2. Abre Docker Desktop y, en Settings > General, activa
     'Start Docker Desktop when you sign in to your computer'.
  3. Abre Tailscale e inicia sesión.
  4. En https://login.tailscale.com/admin/dns activa MagicDNS y HTTPS Certificates.
Después haz doble clic en Iniciar.bat.
"@ -ForegroundColor Yellow
