# Crea un código de invitación de un solo uso para que alguien cree su cuenta en la app.
# Uso: doble clic en "Invitar.bat".
$ErrorActionPreference = 'Stop'
$Api = 'http://localhost:8080'

$email = Read-Host 'Correo de la cuenta técnica del panel'
$pass = Read-Host 'Contraseña' -AsSecureString
$plain = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($pass))

try {
    $auth = Invoke-RestMethod "$Api/api/collections/_superusers/auth-with-password" -Method Post `
        -ContentType 'application/json' -Body (@{ identity = $email; password = $plain } | ConvertTo-Json)
} catch {
    Write-Host 'No se pudo entrar. Revisa el correo, la contraseña y que el servidor esté encendido.' -ForegroundColor Red
    Read-Host 'Presiona Enter para cerrar'; exit 1
}

$note = Read-Host 'Para quién es (por ejemplo, Tía Carmen)'
$isAdmin = Read-Host '¿Es administrador? (s/N)'
$role = if ($isAdmin -match '^[sS]') { 'admin' } else { 'student' }

$chars = 'abcdefghjkmnpqrstuvwxyz23456789'.ToCharArray()
$code = -join (1..8 | ForEach-Object { $chars | Get-Random })
$expires = (Get-Date).ToUniversalTime().AddDays(14).ToString('yyyy-MM-dd HH:mm:ss.fffZ')

Invoke-RestMethod "$Api/api/collections/invites/records" -Method Post -ContentType 'application/json' `
    -Headers @{ Authorization = $auth.token } `
    -Body (@{ code = $code; note = $note; role = $role; expires = $expires } | ConvertTo-Json) | Out-Null

$addressFile = Join-Path $PSScriptRoot '..\..\data\direccion-servidor.txt'
$address = if (Test-Path $addressFile) { (Get-Content $addressFile -Raw).Trim() } else { '(corre Iniciar.bat para verla)' }

Write-Host "`nInvitación creada (vence en 14 días):" -ForegroundColor Green
Write-Host "  Código:    $code" -ForegroundColor Green
Write-Host "  Servidor:  $address"
Write-Host "  App:       https://github.com/Fatiunis/English_app/releases/download/app-latest/aprende-ingles.apk"
Read-Host "`nPresiona Enter para cerrar"
