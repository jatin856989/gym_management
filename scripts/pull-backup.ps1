# Downloads the latest PostgreSQL backups from the VPS to a local folder (off-server copy).
# Usage: .\scripts\pull-backup.ps1 [-HostName 200.141.1.187] [-User root] [-LocalDir "$HOME\gym-backups"]
param(
    [string]$HostName = "200.141.1.187",
    [string]$User = "root",
    [string]$LocalDir = "$HOME\gym-backups",
    [int]$KeepDays = 30
)

$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $LocalDir | Out-Null

$pscp = Get-Command pscp -ErrorAction SilentlyContinue
$scp  = Get-Command scp  -ErrorAction SilentlyContinue

Write-Host "Pulling latest backups from ${User}@${HostName}:/opt/gym-app/production/backups/ -> $LocalDir" -ForegroundColor Cyan

if ($scp) {
    & $scp.Source "${User}@${HostName}:/opt/gym-app/production/backups/gym-*.dump" "$LocalDir\"
} elseif ($pscp) {
    & $pscp.Source "${User}@${HostName}:/opt/gym-app/production/backups/gym-*.dump" "$LocalDir\"
} else {
    throw "Neither scp nor pscp was found in PATH."
}

# Prune local backups older than KeepDays
Get-ChildItem -Path $LocalDir -Filter "gym-*.dump" |
    Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$KeepDays) } |
    Remove-Item -Force

$latest = Get-ChildItem -Path $LocalDir -Filter "gym-*.dump" | Sort-Object LastWriteTime -Descending | Select-Object -First 3
Write-Host "`nLatest local backups in ${LocalDir}:" -ForegroundColor Green
$latest | Format-Table Name, @{Label="SizeKB";Expression={[math]::Round($_.Length/1KB,1)}}, LastWriteTime -AutoSize
