import "server-only";

export function sanitizeAgentServerUrl(raw: string): string {
  if (!raw || typeof raw !== "string") {
    throw new Error("URL del servidor inválida.");
  }

  if (/['"`$;\r\n\s]/.test(raw)) {
    throw new Error("URL del servidor contiene caracteres no permitidos.");
  }

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error("URL del servidor mal formada.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("URL del servidor debe usar http:// o https://.");
  }

  if (parsed.username || parsed.password) {
    throw new Error("URL del servidor no debe incluir credenciales.");
  }

  parsed.search = "";
  parsed.hash = "";

  const cleanPath = parsed.pathname.replace(/\/+$/, "");
  const normalized = `${parsed.origin}${cleanPath}`;

  if (/['"`$;\r\n\s]|%27|%22|%60|%24|%3b/i.test(normalized)) {
    throw new Error("URL del servidor contiene caracteres peligrosos.");
  }

  return normalized;
}

export function buildAgentPowerShellScript(serverUrl: string, agentToken: string): string {
  const cleanUrl = sanitizeAgentServerUrl(serverUrl);
  if (!agentToken || /['\r\n]/.test(agentToken)) {
    throw new Error("Token de agente inválido.");
  }
  return `# =====================================================================
# Agente de Inventario y Salud Automatico — IDI-IT v2.0 (Windows 10/11)
# Solo envia telemetria de hardware/salud al servidor local de TI.
# =====================================================================
$ErrorActionPreference = "SilentlyContinue"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$ServerUrl = '${cleanUrl}/api/agent/checkin'
$AgentToken = '${agentToken}'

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

export function buildLinuxAgentShellScript(serverUrl: string, agentToken: string): string {
  const cleanUrl = sanitizeAgentServerUrl(serverUrl);
  if (!agentToken || /['\r\n]/.test(agentToken)) {
    throw new Error("Token de agente inválido.");
  }

  const lines = [
    "#!/usr/bin/env bash",
    "# =====================================================================",
    "# Instalador Idempotente Agente Autónomo IDI-IT v3.0 (Linux + systemd)",
    "# Protege el token con permisos 0700 (solo root) y reporta cada 4 horas.",
    "# =====================================================================",
    "set -euo pipefail",
    "",
    'if [ "$(id -u)" -ne 0 ]; then',
    '  echo "[ERROR] Debe ejecutar este instalador como root (ej: sudo bash instalar-agente-idi-it-linux.sh)" >&2',
    "  exit 1",
    "fi",
    "",
    'AGENT_DIR="/opt/idi-it-agent"',
    'AGENT_BIN="${AGENT_DIR}/agent.sh"',
    'SERVICE_FILE="/etc/systemd/system/idi-it-agent.service"',
    'TIMER_FILE="/etc/systemd/system/idi-it-agent.timer"',
    "",
    "umask 077",
    'install -d -m 0700 -o root -g root "${AGENT_DIR}"',
    "",
    'cat <<\'EOF_IDI_AGENT_HEADER\' > "${AGENT_BIN}"',
    "#!/usr/bin/env bash",
    "set -euo pipefail",
    "",
    "EOF_IDI_AGENT_HEADER",
    "",
    'cat <<EOF_IDI_AGENT_CONFIG >> "${AGENT_BIN}"',
    `SERVER_URL='${cleanUrl}/api/agent/checkin'`,
    `AGENT_TOKEN='${agentToken}'`,
    "EOF_IDI_AGENT_CONFIG",
    "",
    'cat <<\'EOF_IDI_AGENT_BODY\' >> "${AGENT_BIN}"',
    "",
    "read_dmi() {",
    '  local f="/sys/class/dmi/id/$1"',
    '  if [ -r "$f" ]; then',
    "    tr -d '\\000\\r\\n' < \"$f\" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//'",
    "  fi",
    "}",
    "",
    'HOSTNAME_VAL="$(hostname -s 2>/dev/null || hostname 2>/dev/null || uname -n)"',
    'BRAND_VAL="$(read_dmi sys_vendor)"',
    'MODEL_VAL="$(read_dmi product_name)"',
    'SERIAL_VAL="$(read_dmi product_serial)"',
    'CHASSIS_CODE="$(read_dmi chassis_type)"',
    "",
    'case "${SERIAL_VAL,,}" in',
    '  ""|"none"|"to be filled by o.e.m."|"default string"|"system serial number"|"not specified"|"0")',
    '    SERIAL_VAL=""',
    "    ;;",
    "esac",
    "",
    'CHASSIS_LABEL="Desktop"',
    'case "${CHASSIS_CODE}" in',
    '  8|9|10|11|14|30|31|32) CHASSIS_LABEL="Laptop" ;;',
    '  17|23|25|28|29) CHASSIS_LABEL="Server" ;;',
    "esac",
    "",
    'OS_PRETTY=""',
    "if [ -r /etc/os-release ]; then",
    '  OS_PRETTY="$(awk -F= \'$1=="PRETTY_NAME"{gsub(/^"|"$/,"",$2); print $2; exit}\' /etc/os-release)"',
    "fi",
    '[ -z "${OS_PRETTY}" ] && OS_PRETTY="$(uname -sr)"',
    "",
    'CPU_MODEL="$(awk -F: \'/^model name|^Hardware|^Processor/{gsub(/^[[:space:]]+/,"",$2); print $2; exit}\' /proc/cpuinfo 2>/dev/null || true)"',
    '[ -z "${CPU_MODEL}" ] && CPU_MODEL="$(uname -m)"',
    'CPU_CORES="$(nproc 2>/dev/null || grep -c \'^processor\' /proc/cpuinfo 2>/dev/null || echo 1)"',
    'CPU_SUMMARY="${CPU_MODEL} (${CPU_CORES} cores)"',
    "",
    'MEM_KB="$(awk \'/^MemTotal:/{print $2; exit}\' /proc/meminfo 2>/dev/null || echo 0)"',
    'RAM_GB="$(awk -v kb="${MEM_KB}" \'BEGIN { printf "%.1f", (kb / 1048576.0) }\')"',
    "",
    'UPTIME_SEC="$(awk \'{print $1; exit}\' /proc/uptime 2>/dev/null || echo 0)"',
    'UPTIME_DAYS="$(awk -v s="${UPTIME_SEC}" \'BEGIN { printf "%.1f", (s / 86400.0) }\')"',
    "",
    'PRIMARY_IFACE=""',
    'IP_ADDR=""',
    "if command -v ip >/dev/null 2>&1; then",
    '  ROUTE_LINE="$(ip -4 route get 1.1.1.1 2>/dev/null | head -n 1 || true)"',
    '  if [ -z "${ROUTE_LINE}" ]; then',
    '    ROUTE_LINE="$(ip -4 route show default 2>/dev/null | head -n 1 || true)"',
    "  fi",
    '  PRIMARY_IFACE="$(printf \'%s\\n\' "${ROUTE_LINE}" | awk \'{for(i=1;i<=NF;i++) if($i=="dev"){print $(i+1); exit}}\')"',
    '  IP_ADDR="$(printf \'%s\\n\' "${ROUTE_LINE}" | awk \'{for(i=1;i<=NF;i++) if($i=="src"){print $(i+1); exit}}\')"',
    '  if [ -z "${IP_ADDR}" ] && [ -n "${PRIMARY_IFACE}" ]; then',
    '    IP_ADDR="$(ip -4 -o addr show dev "${PRIMARY_IFACE}" 2>/dev/null | awk \'{split($4,a,"/"); print a[1]; exit}\')"',
    "  fi",
    "fi",
    "",
    'MAC_ADDR=""',
    'if [ -n "${PRIMARY_IFACE}" ] && [ -r "/sys/class/net/${PRIMARY_IFACE}/address" ]; then',
    '  MAC_ADDR="$(tr -d \'\\r\\n\' < "/sys/class/net/${PRIMARY_IFACE}/address")"',
    "fi",
    "",
    'LOGGED_USER="$(who 2>/dev/null | awk \'NR==1{print $1; exit}\' || true)"',
    'if [ -z "${LOGGED_USER}" ] && command -v loginctl >/dev/null 2>&1; then',
    '  LOGGED_USER="$(loginctl list-users --no-legend 2>/dev/null | awk \'$1 >= 1000 && $2 != "linger" {print $2; exit}\' || true)"',
    "fi",
    "",
    'LUKS_OK="false"',
    "if command -v lsblk >/dev/null 2>&1 && lsblk -no TYPE 2>/dev/null | grep -q '^crypt$'; then",
    '  LUKS_OK="true"',
    "elif [ -s /etc/crypttab ] && grep -Eqv '^[[:space:]]*(#|$)' /etc/crypttab 2>/dev/null; then",
    '  LUKS_OK="true"',
    "fi",
    "",
    'AV_NAME="Linux Security"',
    'AV_ACTIVE="true"',
    "if systemctl is-active --quiet clamav-daemon 2>/dev/null || systemctl is-active --quiet clamd 2>/dev/null; then",
    '  AV_NAME="ClamAV"',
    '  AV_ACTIVE="true"',
    "elif systemctl is-active --quiet falcon-sensor 2>/dev/null; then",
    '  AV_NAME="CrowdStrike Falcon"',
    '  AV_ACTIVE="true"',
    "fi",
    "",
    'DISKS_TSV="$(df -BG -P -x tmpfs -x devtmpfs -x squashfs -x overlay -x efivarfs 2>/dev/null | awk \'NR>1 && $2+0 > 0 {',
    '  tot = $2; gsub(/G/, "", tot);',
    '  free = $4; gsub(/G/, "", free);',
    "  mount = $6;",
    "  if (tot+0 > 0) {",
    "    pct = (free / tot) * 100.0;",
    '    printf "%s\\t%.1f\\t%.1f\\t%.1f\\n", mount, tot+0, free+0, pct;',
    "  }",
    "}' | head -n 16 || true)\"",
    "",
    'SW_TSV=""',
    "if command -v dpkg-query >/dev/null 2>&1; then",
    '  SW_TSV="$(dpkg-query -W -f=\'${Package}\\t${Version}\\n\' 2>/dev/null | grep -Ev \'^(lib|linux-image|linux-headers|linux-modules|fonts-|gir1\\.2-)\' | sort -u | head -n 150 || true)"',
    "elif command -v rpm >/dev/null 2>&1; then",
    '  SW_TSV="$(rpm -qa --qf \'%{NAME}\\t%{VERSION}-%{RELEASE}\\n\' 2>/dev/null | grep -Ev \'^(lib|kernel-modules|glibc-|fonts-)\' | sort -u | head -n 150 || true)"',
    "fi",
    "",
    "export HOSTNAME_VAL BRAND_VAL MODEL_VAL SERIAL_VAL CHASSIS_LABEL CPU_SUMMARY RAM_GB OS_PRETTY",
    "export IP_ADDR MAC_ADDR LOGGED_USER UPTIME_DAYS AV_NAME AV_ACTIVE LUKS_OK DISKS_TSV SW_TSV",
    "",
    "if command -v python3 >/dev/null 2>&1; then",
    "  JSON_PAYLOAD=\"$(python3 - <<'PY_EOF'",
    "import json, os",
    "",
    "def opt_str(k):",
    '    v = os.environ.get(k, "").strip()',
    "    return v if v else None",
    "",
    "disks = []",
    'for line in os.environ.get("DISKS_TSV", "").splitlines():',
    '    parts = line.split("\\t")',
    "    if len(parts) >= 4:",
    "        try:",
    "            disks.append({",
    '                "drive": parts[0],',
    '                "totalGb": round(float(parts[1]), 1),',
    '                "freeGb": round(float(parts[2]), 1),',
    '                "freePct": round(float(parts[3]), 1),',
    '                "smartStatus": "OK",',
    "            })",
    "        except ValueError:",
    "            pass",
    "",
    "software = []",
    'for line in os.environ.get("SW_TSV", "").splitlines():',
    '    parts = line.split("\\t")',
    "    if parts and parts[0].strip():",
    "        software.append({",
    '            "name": parts[0].strip(),',
    '            "version": parts[1].strip() if len(parts) > 1 and parts[1].strip() else None,',
    "        })",
    "",
    "payload = {",
    '    "agentVersion": "3.0-linux",',
    '    "hostname": opt_str("HOSTNAME_VAL") or "linux-host",',
    '    "brand": opt_str("BRAND_VAL"),',
    '    "model": opt_str("MODEL_VAL"),',
    '    "serialNumber": opt_str("SERIAL_VAL"),',
    '    "chassisType": opt_str("CHASSIS_LABEL") or "Desktop",',
    '    "cpu": opt_str("CPU_SUMMARY"),',
    '    "ramGb": round(float(os.environ.get("RAM_GB", "0") or 0), 1),',
    '    "os": opt_str("OS_PRETTY") or "Linux",',
    '    "osActivated": True,',
    '    "ipAddress": opt_str("IP_ADDR"),',
    '    "macAddress": opt_str("MAC_ADDR"),',
    '    "loggedUser": opt_str("LOGGED_USER"),',
    '    "uptimeDays": round(float(os.environ.get("UPTIME_DAYS", "0") or 0), 1),',
    '    "avName": opt_str("AV_NAME") or "Linux Security",',
    '    "avActive": os.environ.get("AV_ACTIVE", "true") == "true",',
    '    "bitlockerProtected": os.environ.get("LUKS_OK", "false") == "true",',
    '    "disks": disks,',
    '    "software": software[:150],',
    "}",
    "print(json.dumps(payload, ensure_ascii=False))",
    "PY_EOF",
    ')"',
    "elif command -v jq >/dev/null 2>&1; then",
    '  DISKS_JSON="$(printf \'%s\\n\' "${DISKS_TSV}" | jq -R -s \'split("\\n") | map(select(length > 0) | split("\\t") | {drive: .[0], totalGb: (.[1]|tonumber), freeGb: (.[2]|tonumber), freePct: (.[3]|tonumber), smartStatus: "OK"})\')"',
    '  SW_JSON="$(printf \'%s\\n\' "${SW_TSV}" | jq -R -s \'split("\\n") | map(select(length > 0) | split("\\t") | {name: .[0], version: (.[1] // null)}) | .[:150]\')"',
    '  JSON_PAYLOAD="$(jq -n \\',
    '    --arg hostname "${HOSTNAME_VAL:-linux-host}" \\',
    '    --arg brand "${BRAND_VAL}" \\',
    '    --arg model "${MODEL_VAL}" \\',
    '    --arg serial "${SERIAL_VAL}" \\',
    '    --arg chassis "${CHASSIS_LABEL:-Desktop}" \\',
    '    --arg cpu "${CPU_SUMMARY}" \\',
    '    --argjson ramGb "${RAM_GB:-0}" \\',
    '    --arg os "${OS_PRETTY:-Linux}" \\',
    '    --arg ip "${IP_ADDR}" \\',
    '    --arg mac "${MAC_ADDR}" \\',
    '    --arg user "${LOGGED_USER}" \\',
    '    --argjson uptime "${UPTIME_DAYS:-0}" \\',
    '    --arg avName "${AV_NAME:-Linux Security}" \\',
    '    --argjson avActive "${AV_ACTIVE:-true}" \\',
    '    --argjson luks "${LUKS_OK:-false}" \\',
    '    --argjson disks "${DISKS_JSON}" \\',
    '    --argjson software "${SW_JSON}" \\',
    "    '{",
    '      agentVersion: "3.0-linux",',
    "      hostname: $hostname,",
    '      brand: (if $brand == "" then null else $brand end),',
    '      model: (if $model == "" then null else $model end),',
    '      serialNumber: (if $serial == "" then null else $serial end),',
    "      chassisType: $chassis,",
    '      cpu: (if $cpu == "" then null else $cpu end),',
    "      ramGb: $ramGb,",
    "      os: $os,",
    "      osActivated: true,",
    '      ipAddress: (if $ip == "" then null else $ip end),',
    '      macAddress: (if $mac == "" then null else $mac end),',
    '      loggedUser: (if $user == "" then null else $user end),',
    "      uptimeDays: $uptime,",
    "      avName: $avName,",
    "      avActive: $avActive,",
    "      bitlockerProtected: $luks,",
    "      disks: $disks,",
    "      software: $software",
    "    }')\"",
    "else",
    "  JSON_PAYLOAD=\"$(awk '",
    "    function jesc(s) {",
    '      gsub(/\\\\/, "\\\\\\\\", s);',
    '      gsub(/"/, "\\\\\\"", s);',
    '      gsub(/\\r/, "", s);',
    '      gsub(/\\t/, "\\\\t", s);',
    '      gsub(/\\n/, "\\\\n", s);',
    "      return s;",
    "    }",
    "    function jstr(s) {",
    '      if (s == "") return "null";',
    '      return "\\"" jesc(s) "\\"";',
    "    }",
    "    BEGIN {",
    '      disks_json = "";',
    '      n_d = split(ENVIRON["DISKS_TSV"], d_lines, "\\n");',
    "      for (i = 1; i <= n_d; i++) {",
    '        if (d_lines[i] == "") continue;',
    '        split(d_lines[i], dp, "\\t");',
    '        item = "{\\"drive\\":" jstr(dp[1]) ",\\"totalGb\\":" (dp[2]+0) ",\\"freeGb\\":" (dp[3]+0) ",\\"freePct\\":" (dp[4]+0) ",\\"smartStatus\\":\\"OK\\"}";',
    '        disks_json = (disks_json == "" ? item : disks_json "," item);',
    "      }",
    '      sw_json = "";',
    "      sw_count = 0;",
    '      n_s = split(ENVIRON["SW_TSV"], s_lines, "\\n");',
    "      for (i = 1; i <= n_s && sw_count < 150; i++) {",
    '        if (s_lines[i] == "") continue;',
    '        split(s_lines[i], sp, "\\t");',
    '        if (sp[1] == "") continue;',
    '        item = "{\\"name\\":" jstr(sp[1]) ",\\"version\\":" jstr(sp[2]) "}";',
    '        sw_json = (sw_json == "" ? item : sw_json "," item);',
    "        sw_count++;",
    "      }",
    '      hn = ENVIRON["HOSTNAME_VAL"]; if (hn == "") hn = "linux-host";',
    '      osv = ENVIRON["OS_PRETTY"]; if (osv == "") osv = "Linux";',
    '      ch = ENVIRON["CHASSIS_LABEL"]; if (ch == "") ch = "Desktop";',
    '      av = ENVIRON["AV_NAME"]; if (av == "") av = "Linux Security";',
    '      ava = (ENVIRON["AV_ACTIVE"] == "true" ? "true" : "false");',
    '      luks = (ENVIRON["LUKS_OK"] == "true" ? "true" : "false");',
    '      printf "{\\"agentVersion\\":\\"3.0-linux\\",\\"hostname\\":%s,\\"brand\\":%s,\\"model\\":%s,\\"serialNumber\\":%s,\\"chassisType\\":%s,\\"cpu\\":%s,\\"ramGb\\":%.1f,\\"os\\":%s,\\"osActivated\\":true,\\"ipAddress\\":%s,\\"macAddress\\":%s,\\"loggedUser\\":%s,\\"uptimeDays\\":%.1f,\\"avName\\":%s,\\"avActive\\":%s,\\"bitlockerProtected\\":%s,\\"disks\\":[%s],\\"software\\":[%s]}",',
    '        jstr(hn), jstr(ENVIRON["BRAND_VAL"]), jstr(ENVIRON["MODEL_VAL"]), jstr(ENVIRON["SERIAL_VAL"]),',
    '        jstr(ch), jstr(ENVIRON["CPU_SUMMARY"]), ENVIRON["RAM_GB"]+0, jstr(osv),',
    '        jstr(ENVIRON["IP_ADDR"]), jstr(ENVIRON["MAC_ADDR"]), jstr(ENVIRON["LOGGED_USER"]),',
    '        ENVIRON["UPTIME_DAYS"]+0, jstr(av), ava, luks, disks_json, sw_json;',
    "    }')\"",
    "fi",
    "",
    'curl -fsSL -X POST "${SERVER_URL}" \\',
    '  -H "X-Agent-Token: ${AGENT_TOKEN}" \\',
    '  -H "Content-Type: application/json; charset=utf-8" \\',
    "  --max-time 25 \\",
    "  --retry 2 \\",
    '  --data-raw "${JSON_PAYLOAD}" >/dev/null',
    "",
    'echo "[OK] Equipo Linux (${HOSTNAME_VAL}) sincronizado con IDI-IT."',
    "EOF_IDI_AGENT_BODY",
    "",
    'chown root:root "${AGENT_BIN}"',
    'chmod 0700 "${AGENT_BIN}"',
    "",
    'cat <<\'EOF_IDI_SERVICE\' > "${SERVICE_FILE}"',
    "[Unit]",
    "Description=Agente Autonomo de Inventario y Salud IDI-IT",
    "After=network-online.target",
    "Wants=network-online.target",
    "",
    "[Service]",
    "Type=oneshot",
    "User=root",
    "ExecStart=/opt/idi-it-agent/agent.sh",
    "Nice=10",
    "ProtectHome=true",
    "EOF_IDI_SERVICE",
    'chmod 0644 "${SERVICE_FILE}"',
    "",
    'cat <<\'EOF_IDI_TIMER\' > "${TIMER_FILE}"',
    "[Unit]",
    "Description=Temporizador Agente IDI-IT (cada 4 horas)",
    "",
    "[Timer]",
    "OnBootSec=2min",
    "OnUnitActiveSec=4h",
    "Persistent=true",
    "",
    "[Install]",
    "WantedBy=timers.target",
    "EOF_IDI_TIMER",
    'chmod 0644 "${TIMER_FILE}"',
    "",
    'echo "[1/3] Activando servicio systemd (idi-it-agent.timer)..."',
    "systemctl daemon-reload",
    "systemctl enable --now idi-it-agent.timer",
    "",
    'echo "[2/3] Enviando primer reporte inmediato a IDI-IT..."',
    '"${AGENT_BIN}"',
    "",
    'echo "[3/3] Instalacion completada. Permisos 0700 verificados en ${AGENT_BIN}."',
    "",
  ];

  return lines.join("\n");
}
