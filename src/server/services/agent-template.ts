import "server-only";
export function buildAgentPowerShellScript(serverUrl: string, agentToken: string): string {
  const cleanUrl = serverUrl.replace(/\/+$/, "");
  return `# =====================================================================
# Agente de Inventario y Salud Automatico — IDI-IT v2.0 (Windows 10/11)
# Solo envia telemetria de hardware/salud al servidor local de TI.
# =====================================================================
$ErrorActionPreference = "SilentlyContinue"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$ServerUrl = "${cleanUrl}/api/agent/checkin"
$AgentToken = "${agentToken}"

$cs = Get-CimInstance Win32_ComputerSystem
$bios = Get-CimInstance Win32_BIOS
$os = Get-CimInstance Win32_OperatingSystem
$cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
$enclosure = Get-CimInstance Win32_SystemEnclosure | Select-Object -First 1

$chassisTypes = @(8, 9, 10, 11, 14, 30, 31, 32)
$chassisLabel = "Desktop"
if ($enclosure.ChassisTypes) {
  foreach ($ct in $enclosure.ChassisTypes) {
    if ($chassisTypes -contains $ct) { $chassisLabel = "Laptop" }
  }
}

$ramGb = [math]::Round(($cs.TotalPhysicalMemory / 1GB), 1)
$uptimeDays = [math]::Round(((Get-Date) - $os.LastBootUpTime).TotalDays, 1)

# Red activa
$netCfg = Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -ne $null } | Select-Object -First 1
if (-not $netCfg) { $netCfg = Get-NetIPConfiguration | Select-Object -First 1 }
$ipAddr = $netCfg.IPv4Address.IPAddress | Select-Object -First 1
$macAddr = $netCfg.NetAdapter.MacAddress

# Discos fijos y estado SMART
$smartStatus = "OK"
$physDisks = Get-PhysicalDisk
if ($physDisks) {
  foreach ($pd in $physDisks) {
    if ($pd.HealthStatus -and $pd.HealthStatus -ne "Healthy") {
      $smartStatus = [string]$pd.HealthStatus
    }
  }
}

$disks = @()
Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" | ForEach-Object {
  if ($_.Size -gt 0) {
    $tot = [math]::Round($_.Size / 1GB, 1)
    $free = [math]::Round($_.FreeSpace / 1GB, 1)
    $pct = [math]::Round(($_.FreeSpace / $_.Size) * 100, 1)
    $disks += @{
      drive = $_.DeviceID
      totalGb = $tot
      freeGb = $free
      freePct = $pct
      smartStatus = $smartStatus
    }
  }
}

# Antivirus (Windows Security Center)
$avName = "Windows Defender"
$avActive = $true
$avProd = Get-CimInstance -Namespace "root/SecurityCenter2" -ClassName AntiVirusProduct | Select-Object -First 1
if ($avProd) {
  $avName = $avProd.displayName
  $hexState = "{0:X6}" -f $avProd.productState
  $rtByte = $hexState.Substring(2, 2)
  $avActive = ($rtByte -eq "10" -or $rtByte -eq "11")
} else {
  $mp = Get-MpComputerStatus
  if ($mp) { $avActive = [bool]$mp.RealTimeProtectionEnabled }
}

# Activacion de Windows y BitLocker
$licProd = Get-CimInstance SoftwareLicensingProduct -Filter "ApplicationID='55c92734-d682-4d71-983e-d6ec3f16059f' AND PartialProductKey IS NOT NULL" | Select-Object -First 1
$osActivated = ($licProd.LicenseStatus -eq 1)

$bl = Get-BitLockerVolume -MountPoint "C:"
$bitlockerOk = ($bl -and $bl.ProtectionStatus -eq "On")

# Programas instalados (64 y 32 bits)
$regPaths = @(
  "HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*",
  "HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*"
)
$swList = Get-ItemProperty $regPaths |
  Where-Object { $_.DisplayName -and -not $_.SystemComponent -and $_.DisplayName -notmatch "^KB\\d+" } |
  Select-Object @{n="name";e={$_.DisplayName}}, @{n="version";e={$_.DisplayVersion}} -Unique |
  Sort-Object name |
  Select-Object -First 100

$payload = @{
  agentVersion = "2.0"
  hostname = $env:COMPUTERNAME
  brand = $cs.Manufacturer
  model = $cs.Model
  serialNumber = $bios.SerialNumber
  chassisType = $chassisLabel
  cpu = $cpu.Name
  ramGb = $ramGb
  os = $os.Caption
  osActivated = [bool]$osActivated
  ipAddress = $ipAddr
  macAddress = $macAddr
  loggedUser = $cs.UserName
  uptimeDays = $uptimeDays
  avName = $avName
  avActive = [bool]$avActive
  bitlockerProtected = [bool]$bitlockerOk
  disks = $disks
  software = @($swList)
}

$jsonBody = $payload | ConvertTo-Json -Depth 5 -Compress
$bytes = [System.Text.Encoding]::UTF8.GetBytes($jsonBody)

Invoke-RestMethod -Uri $ServerUrl -Method Post -Headers @{ "X-Agent-Token" = $AgentToken } -ContentType "application/json; charset=utf-8" -Body $bytes -TimeoutSec 20 | Out-Null
Write-Output "[OK] Equipo $($env:COMPUTERNAME) sincronizado con IDI-IT."
`;
}

export function buildOneClickInstallerBat(serverUrl: string, agentToken: string): string {
  const psScript = buildAgentPowerShellScript(serverUrl, agentToken);
  const b64 = Buffer.from(psScript, "utf8").toString("base64");

  return `@echo off
chcp 65001 >nul
title Instalador Agente IDI-IT (1 Clic)

:: Solicitar permisos de Administrador automaticamente si no los tiene
net session >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
  echo Solicitando permisos de Administrador...
  powershell -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)

echo ========================================================
echo     INSTALANDO AGENTE AUTOMATICO DE INVENTARIO IDI-IT
echo ========================================================
echo.

set TARGET_DIR=C:\\ProgramData\\IDI-IT
if not exist "%TARGET_DIR%" mkdir "%TARGET_DIR%"

powershell -NoProfile -ExecutionPolicy Bypass -Command "[IO.File]::WriteAllText('%TARGET_DIR%\\agente.ps1', [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${b64}')))"

echo [1/3] Registrando Tarea Programada silenciosa (cada 4 horas y al iniciar)...
schtasks /Create /TN "IDI-IT-Agente" /TR "powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File \\"%TARGET_DIR%\\agente.ps1\\"" /SC HOURLY /MO 4 /RU SYSTEM /RL HIGHEST /F >nul
schtasks /Create /TN "IDI-IT-Agente-Boot" /TR "powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File \\"%TARGET_DIR%\\agente.ps1\\"" /SC ONSTART /RU SYSTEM /RL HIGHEST /F >nul

echo [2/3] Enviando primer reporte de hardware y software al servidor...
powershell -NoProfile -ExecutionPolicy Bypass -File "%TARGET_DIR%\\agente.ps1"

echo.
echo [3/3] Instalacion completada. Esta PC reportara sola cada 4 horas.
echo ========================================================
pause
`;
}

export function buildUninstallerBat(): string {
  return `@echo off
net session >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
  powershell -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
schtasks /Delete /TN "IDI-IT-Agente" /F >nul 2>&1
schtasks /Delete /TN "IDI-IT-Agente-Boot" /F >nul 2>&1
rmdir /S /Q "C:\\ProgramData\\IDI-IT" >nul 2>&1
echo [OK] Agente IDI-IT desinstalado de este equipo.
pause
`;
}
