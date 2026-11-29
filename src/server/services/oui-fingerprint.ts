import net from "net";
import { isSafeMonitorHost } from "@server/jobs/monitor";

export type SuggestedAssetCategory =
  | "COMPUTADORA"
  | "SERVIDOR"
  | "RED"
  | "PERIFERICO"
  | "TELEFONIA_IP"
  | "OTRO";

export interface DeviceFingerprintResult {
  deviceType: string;
  suggestedCategory: SuggestedAssetCategory;
}

/**
 * Tabla curada de prefijos IEEE OUI empresariales (3 bytes XX:XX:XX).
 * Incluye hipervisores, networking, cómputo, impresión, CCTV, telefonía IP y NAS.
 */
const OUI_VENDOR_MAP: Record<string, string> = {
  // Hipervisores y contenedores virtuales
  "00:50:56": "VMware",
  "00:0C:29": "VMware",
  "00:05:69": "VMware",
  "00:1C:14": "VMware",
  "52:54:00": "QEMU / KVM / Proxmox",
  "BC:24:11": "Proxmox VE",
  "00:15:5D": "Microsoft Hyper-V",
  "08:00:27": "VirtualBox",
  "0A:00:27": "VirtualBox",
  "00:16:3E": "Xen / XCP-ng",
  "00:1C:42": "Parallels",

  // Cisco
  "00:00:0C": "Cisco",
  "00:01:42": "Cisco",
  "00:01:43": "Cisco",
  "00:03:6B": "Cisco",
  "00:09:B7": "Cisco",
  "00:0F:F7": "Cisco",
  "00:13:C4": "Cisco",
  "00:17:94": "Cisco",
  "00:1B:54": "Cisco",
  "00:1E:13": "Cisco",
  "00:21:D8": "Cisco",
  "00:24:14": "Cisco",
  "00:26:0B": "Cisco",
  "58:AC:78": "Cisco",
  "68:BC:0C": "Cisco",
  "B0:7D:47": "Cisco",
  "C0:62:6B": "Cisco",
  "F4:CF:E2": "Cisco",

  // Ubiquiti
  "00:15:6D": "Ubiquiti",
  "00:27:22": "Ubiquiti",
  "04:18:D6": "Ubiquiti",
  "18:E8:29": "Ubiquiti",
  "24:A4:3C": "Ubiquiti",
  "24:5A:4C": "Ubiquiti",
  "44:D9:E7": "Ubiquiti",
  "60:22:32": "Ubiquiti",
  "68:D7:9A": "Ubiquiti",
  "70:A7:41": "Ubiquiti",
  "74:83:C2": "Ubiquiti",
  "74:AC:B9": "Ubiquiti",
  "78:8A:20": "Ubiquiti",
  "80:2A:A8": "Ubiquiti",
  "B4:FB:E4": "Ubiquiti",
  "DC:9F:DB": "Ubiquiti",
  "E0:63:DA": "Ubiquiti",
  "F0:9F:C2": "Ubiquiti",
  "FC:EC:DA": "Ubiquiti",

  // MikroTik
  "00:0C:42": "MikroTik",
  "18:FD:74": "MikroTik",
  "2C:C8:1B": "MikroTik",
  "48:8F:5A": "MikroTik",
  "48:A9:8A": "MikroTik",
  "4C:5E:0C": "MikroTik",
  "64:D1:54": "MikroTik",
  "6C:3B:6B": "MikroTik",
  "74:4D:28": "MikroTik",
  "B8:69:F4": "MikroTik",
  "C4:AD:34": "MikroTik",
  "CC:2D:E0": "MikroTik",
  "D4:CA:6D": "MikroTik",
  "DC:2C:6E": "MikroTik",
  "E4:8D:8C": "MikroTik",

  // TP-Link
  "14:CC:20": "TP-Link",
  "18:A6:F7": "TP-Link",
  "30:B5:C2": "TP-Link",
  "50:C7:BF": "TP-Link",
  "54:AF:97": "TP-Link",
  "60:E3:27": "TP-Link",
  "70:4F:57": "TP-Link",
  "84:16:F9": "TP-Link",
  "98:DA:C4": "TP-Link",
  "A4:2B:B0": "TP-Link",
  "B0:4E:26": "TP-Link",
  "B0:BE:76": "TP-Link",
  "C0:25:E9": "TP-Link",
  "D8:07:B6": "TP-Link",
  "E8:DE:27": "TP-Link",
  "F4:F2:6D": "TP-Link",

  // Fortinet
  "00:09:0F": "Fortinet",
  "08:5B:0E": "Fortinet",
  "70:4C:A5": "Fortinet",
  "90:6C:AC": "Fortinet",
  "E8:1C:BA": "Fortinet",

  // Aruba / HPE
  "00:0B:86": "Aruba / HPE",
  "00:1A:1E": "Aruba / HPE",
  "18:64:72": "Aruba / HPE",
  "20:4C:03": "Aruba / HPE",
  "24:DE:C6": "Aruba / HPE",
  "6C:F3:7F": "Aruba / HPE",
  "94:B4:0F": "Aruba / HPE",
  "AC:A3:1E": "Aruba / HPE",
  "D8:C7:C8": "Aruba / HPE",

  // HP
  "00:11:0A": "HP",
  "00:14:38": "HP",
  "00:17:A4": "HP",
  "00:1B:78": "HP",
  "00:21:5A": "HP",
  "00:25:B3": "HP",
  "10:60:4B": "HP",
  "2C:44:FD": "HP",
  "3C:D9:2B": "HP",
  "64:51:06": "HP",
  "98:E7:F4": "HP",
  "A0:D3:C1": "HP",
  "EC:B1:D7": "HP",

  // Dell
  "00:06:5B": "Dell",
  "00:12:3F": "Dell",
  "00:14:22": "Dell",
  "00:18:8B": "Dell",
  "00:1D:09": "Dell",
  "00:21:9B": "Dell",
  "14:FE:B5": "Dell",
  "18:03:73": "Dell",
  "24:6E:96": "Dell",
  "34:17:EB": "Dell",
  "4C:76:25": "Dell",
  "54:9F:35": "Dell",
  "84:7B:EB": "Dell",
  "B8:CA:3A": "Dell",
  "D4:BE:D9": "Dell",
  "F8:B1:56": "Dell",

  // Lenovo
  "00:21:CC": "Lenovo",
  "08:9E:01": "Lenovo",
  "28:D2:44": "Lenovo",
  "3C:97:0E": "Lenovo",
  "50:7B:9D": "Lenovo",
  "54:EE:75": "Lenovo",
  "60:D8:19": "Lenovo",
  "68:F7:28": "Lenovo",
  "70:5A:0F": "Lenovo",
  "8C:16:45": "Lenovo",
  "98:FA:9B": "Lenovo",
  "C8:5B:76": "Lenovo",
  "E8:6A:64": "Lenovo",
  "F0:DE:F1": "Lenovo",

  // Apple
  "00:03:93": "Apple",
  "00:16:CB": "Apple",
  "00:1B:63": "Apple",
  "00:1F:F3": "Apple",
  "00:25:00": "Apple",
  "14:10:9F": "Apple",
  "28:CF:E9": "Apple",
  "3C:07:54": "Apple",
  "40:6C:8F": "Apple",
  "60:03:08": "Apple",
  "78:31:C1": "Apple",
  "88:66:A5": "Apple",
  "A4:5E:60": "Apple",
  "BC:52:B7": "Apple",
  "DC:A9:04": "Apple",
  "F0:18:98": "Apple",

  // Intel
  "00:02:B3": "Intel",
  "00:13:E8": "Intel",
  "00:15:17": "Intel",
  "00:1B:21": "Intel",
  "00:1E:67": "Intel",
  "3C:FD:FE": "Intel",
  "48:51:B7": "Intel",
  "68:05:CA": "Intel",
  "80:86:F2": "Intel",
  "8C:EC:4B": "Intel",
  "A0:36:9F": "Intel",
  "B4:96:91": "Intel",
  "DC:71:96": "Intel",
  "F8:63:3F": "Intel",

  // Realtek
  "00:E0:4C": "Realtek",
  "00:0A:CD": "Realtek",
  "10:63:4B": "Realtek",

  // Hikvision
  "18:68:CB": "Hikvision",
  "28:57:BE": "Hikvision",
  "44:19:B6": "Hikvision",
  "4C:BD:8F": "Hikvision",
  "54:C4:15": "Hikvision",
  "64:DB:8B": "Hikvision",
  "8C:E7:48": "Hikvision",
  "A4:14:37": "Hikvision",
  "BC:AD:28": "Hikvision",
  "C0:56:E3": "Hikvision",
  "C4:2F:90": "Hikvision",

  // Dahua
  "14:A7:8B": "Dahua",
  "38:AF:29": "Dahua",
  "3C:EF:8C": "Dahua",
  "4C:11:BF": "Dahua",
  "90:02:A9": "Dahua",
  "A0:BD:1D": "Dahua",
  "E0:50:8B": "Dahua",

  // Axis
  "00:40:8C": "Axis",
  "AC:CC:8E": "Axis",
  "B8:A4:4F": "Axis",
  "E8:27:25": "Axis",

  // Brother
  "00:1B:A9": "Brother",
  "00:80:77": "Brother",
  "30:05:5C": "Brother",
  "3C:2A:F4": "Brother",
  "6C:B3:11": "Brother",
  "B4:22:00": "Brother",

  // Epson
  "00:00:48": "Epson",
  "00:26:AB": "Epson",
  "44:D2:44": "Epson",
  "64:EB:8C": "Epson",
  "AC:18:26": "Epson",
  "DC:CD:2F": "Epson",

  // Canon
  "00:00:85": "Canon",
  "00:1E:8F": "Canon",
  "18:0C:AC": "Canon",
  "2C:9E:FC": "Canon",
  "60:12:8B": "Canon",
  "84:BA:3B": "Canon",
  "F8:0D:60": "Canon",

  // Zebra
  "00:07:4D": "Zebra",
  "00:A0:F8": "Zebra",
  "48:A4:93": "Zebra",
  "84:24:8D": "Zebra",
  "AC:3F:A4": "Zebra",
  "D4:F5:47": "Zebra",

  // Grandstream
  "00:0B:82": "Grandstream",
  "C0:74:AD": "Grandstream",
  "EC:74:D7": "Grandstream",

  // Yealink
  "00:15:65": "Yealink",
  "80:5E:0C": "Yealink",
  "80:5E:C0": "Yealink",
  "24:9A:D8": "Yealink",

  // Fanvil
  "0C:38:3E": "Fanvil",
  "00:A8:59": "Fanvil",

  // Synology
  "00:11:32": "Synology",
  "90:09:D0": "Synology",

  // QNAP
  "00:08:9B": "QNAP",
  "24:5E:BE": "QNAP",

  // Raspberry Pi
  "B8:27:EB": "Raspberry Pi",
  "DC:A6:32": "Raspberry Pi",
  "E4:5F:01": "Raspberry Pi",
  "28:CD:C1": "Raspberry Pi",
  "D8:3A:DD": "Raspberry Pi",
  "2C:CF:67": "Raspberry Pi",
};

function normalizeMacBytes(mac?: string | null): string[] | null {
  if (!mac || typeof mac !== "string") return null;
  const trimmed = mac.trim();
  if (!trimmed) return null;

  const parts = trimmed.split(/[:-]/);
  if (parts.length === 6 && parts.every((p) => /^[0-9a-fA-F]{1,2}$/.test(p))) {
    return parts.map((p) => p.toUpperCase().padStart(2, "0"));
  }

  const rawHex = trimmed.replace(/[:\-.\s]/g, "").toUpperCase();
  if (/^[0-9A-F]{12}$/.test(rawHex)) {
    return [
      rawHex.slice(0, 2),
      rawHex.slice(2, 4),
      rawHex.slice(4, 6),
      rawHex.slice(6, 8),
      rawHex.slice(8, 10),
      rawHex.slice(10, 12),
    ];
  }

  return null;
}

export function lookupMacVendor(mac?: string | null): string | null {
  const bytes = normalizeMacBytes(mac);
  if (!bytes) return null;

  const full = bytes.join(":");
  if (full === "FF:FF:FF:FF:FF:FF" || full === "00:00:00:00:00:00") {
    return null;
  }

  const oui = `${bytes[0]}:${bytes[1]}:${bytes[2]}`;
  const mappedVendor = OUI_VENDOR_MAP[oui];
  if (mappedVendor) {
    return mappedVendor;
  }

  const firstByte = parseInt(bytes[0], 16);
  if ((firstByte & 0x02) !== 0) {
    return "MAC Aleatoria / Privada";
  }

  return null;
}

function probeSingleTcpPort(
  ip: string,
  port: number,
  timeoutMs: number
): Promise<number | null> {
  return new Promise((resolve) => {
    let settled = false;
    const socket = new net.Socket();

    const finish = (result: number | null) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(result);
    };

    socket.setTimeout(timeoutMs);
    socket.once("connect", () => finish(port));
    socket.once("timeout", () => finish(null));
    socket.once("error", () => finish(null));
    socket.once("close", () => finish(null));

    try {
      socket.connect({ host: ip, port });
    } catch {
      finish(null);
    }
  });
}

export async function probeCommonPorts(
  ip: string,
  ports: number[] = [22, 80, 443, 554, 3389, 9100],
  timeoutMs = 350
): Promise<number[]> {
  if (!isSafeMonitorHost(ip)) {
    return [];
  }

  const validPorts = ports.filter(
    (p) => Number.isInteger(p) && p >= 1 && p <= 65535
  );
  const results = await Promise.all(
    validPorts.map((port) => probeSingleTcpPort(ip, port, timeoutMs))
  );

  return results
    .filter((p): p is number => p !== null)
    .sort((a, b) => a - b);
}

export function classifyDeviceFingerprint(input: {
  openPorts: number[];
  vendor?: string | null;
  hostname?: string | null;
}): DeviceFingerprintResult {
  const ports = new Set(input.openPorts || []);
  const vendor = (input.vendor || "").toLowerCase();
  const hostname = (input.hostname || "").toLowerCase();

  // Impresoras y etiquetadoras térmicas (JetDirect 9100 o fabricantes de impresión)
  if (
    ports.has(9100) ||
    /brother|epson|zebra|canon/.test(vendor) ||
    /\b(printer|impresora|laserjet|officejet)\b/.test(hostname)
  ) {
    return { deviceType: "IMPRESORA", suggestedCategory: "PERIFERICO" };
  }

  // Cámaras IP / NVR / DVR (RTSP 554 o fabricantes CCTV)
  if (
    ports.has(554) ||
    /hikvision|dahua|axis/.test(vendor) ||
    /\b(ipcam|camara|nvr|dvr|cctv)\b/.test(hostname)
  ) {
    return { deviceType: "CAMARA_NVR", suggestedCategory: "OTRO" };
  }

  // Telefonía IP (VoIP)
  if (
    /grandstream|yealink|fanvil/.test(vendor) ||
    ports.has(5060) ||
    /\b(yealink|grandstream|fanvil|voip)\b/.test(hostname)
  ) {
    return { deviceType: "TELEFONO_IP", suggestedCategory: "TELEFONIA_IP" };
  }

  // Switches, Routers, Firewalls y Access Points
  if (
    /ubiquiti|mikrotik|cisco|tp-link|fortinet|aruba/.test(vendor) ||
    /\b(switch|router|gateway|fortigate|mikrotik|unifi)\b/.test(hostname)
  ) {
    return { deviceType: "SWITCH_ROUTER", suggestedCategory: "RED" };
  }

  // Estaciones / hosts Windows (RDP 3389)
  if (ports.has(3389)) {
    return { deviceType: "WINDOWS_HOST", suggestedCategory: "COMPUTADORA" };
  }

  // Servidores Linux, hipervisores y almacenamiento NAS
  if (
    (ports.has(22) &&
      /vmware|qemu|kvm|proxmox|hyper-v|virtualbox|xen|synology|qnap|raspberry/.test(
        vendor
      )) ||
    /synology|qnap/.test(vendor) ||
    (ports.has(22) &&
      /\b(srv|server|ubuntu|debian|pve|proxmox|nas)\b/.test(hostname))
  ) {
    return { deviceType: "LINUX_SERVER", suggestedCategory: "SERVIDOR" };
  }

  return { deviceType: "HOST_GENERICO", suggestedCategory: "COMPUTADORA" };
}
