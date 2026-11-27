export const ASSET_CATEGORIES = [
  {
    value: "COMPUTADORA",
    label: "Computadora",
    prefix: "IT-PC",
    subcategories: ["Laptop", "Desktop / Torre", "All-in-One", "Workstation", "Mini PC"],
  },
  {
    value: "SERVIDOR",
    label: "Servidor",
    prefix: "IT-SRV",
    subcategories: ["Servidor Rack", "Servidor Torre", "Servidor Virtual (VM)", "NAS / Almacenamiento"],
  },
  {
    value: "RED",
    label: "Equipo de Red",
    prefix: "IT-RED",
    subcategories: ["Switch Administrable", "Switch No Administrable", "Router", "Access Point Wi-Fi", "Firewall", "Patch Panel", "Modem"],
  },
  {
    value: "PERIFERICO",
    label: "Periférico",
    prefix: "IT-PER",
    subcategories: ["Monitor", "Ratón (Mouse)", "Teclado", "Ratón / Teclado", "Impresora", "Escáner", "UPS / Regulador", "Cámara Web", "Diadema / Audio"],
  },
  {
    value: "TELEFONIA_IP",
    label: "Telefonía IP",
    prefix: "IT-TEL",
    subcategories: ["Teléfono IP de Escritorio", "Teléfono Inalámbrico DECT", "Central PBX", "Gateway VoIP", "Conferencia IP"],
  },
  {
    value: "OTRO",
    label: "Otro Equipo TI",
    prefix: "IT-OTR",
    subcategories: ["Proyector", "Tablet", "Celular Corporativo", "Lector Código de Barras", "Herramienta TI", "Otro"],
  },
] as const;

export const ASSET_STATUSES = [
  { value: "OPERATIVO", label: "Operativo", color: "bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30" },
  { value: "EN_MANTENIMIENTO", label: "En Mantenimiento", color: "bg-amber-500/10 text-amber-700 border-amber-500/20 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/30" },
  { value: "EN_ALMACEN", label: "En Almacén", color: "bg-sky-500/10 text-sky-700 border-sky-500/20 dark:bg-sky-500/15 dark:text-sky-400 dark:border-sky-500/30" },
  { value: "DANADO", label: "Dañado", color: "bg-rose-500/10 text-rose-700 border-rose-500/20 dark:bg-rose-500/15 dark:text-rose-400 dark:border-rose-500/30" },
  { value: "DADO_DE_BAJA", label: "Dado de Baja", color: "bg-zinc-500/10 text-zinc-700 border-zinc-500/20 dark:bg-zinc-500/15 dark:text-zinc-400 dark:border-zinc-500/30" },
] as const;

export const MAINTENANCE_TYPES = [
  { value: "PREVENTIVO", label: "Preventivo" },
  { value: "CORRECTIVO", label: "Correctivo" },
  { value: "ACTUALIZACION", label: "Actualización / Upgrade" },
  { value: "LIMPIEZA", label: "Limpieza Física" },
  { value: "RESPALDO", label: "Respaldo / Backup" },
] as const;

export const MAINTENANCE_STATUSES = [
  { value: "PROGRAMADO", label: "Programado", color: "bg-sky-500/10 text-sky-700 border-sky-500/20 dark:bg-sky-500/15 dark:text-sky-400 dark:border-sky-500/30" },
  { value: "EN_PROCESO", label: "En Proceso", color: "bg-amber-500/10 text-amber-700 border-amber-500/20 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/30" },
  { value: "COMPLETADO", label: "Completado", color: "bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30" },
] as const;

export const TICKET_PRIORITIES = [
  { value: "BAJA", label: "Baja", color: "bg-zinc-500/10 text-zinc-700 border-zinc-500/20 dark:bg-zinc-500/15 dark:text-zinc-400 dark:border-zinc-500/30" },
  { value: "MEDIA", label: "Media", color: "bg-sky-500/10 text-sky-700 border-sky-500/20 dark:bg-sky-500/15 dark:text-sky-400 dark:border-sky-500/30" },
  { value: "ALTA", label: "Alta", color: "bg-amber-500/10 text-amber-700 border-amber-500/20 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/30" },
  { value: "CRITICA", label: "Crítica", color: "bg-rose-500/10 text-rose-700 border-rose-500/20 dark:bg-rose-500/15 dark:text-rose-400 dark:border-rose-500/30" },
] as const;

export const TICKET_STATUSES = [
  { value: "ABIERTO", label: "Abierto", color: "bg-rose-500/10 text-rose-700 border-rose-500/20 dark:bg-rose-500/15 dark:text-rose-400 dark:border-rose-500/30" },
  { value: "EN_PROGRESO", label: "En Progreso", color: "bg-amber-500/10 text-amber-700 border-amber-500/20 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/30" },
  { value: "RESUELTO", label: "Resuelto", color: "bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30" },
  { value: "CERRADO", label: "Cerrado", color: "bg-zinc-500/10 text-zinc-700 border-zinc-500/20 dark:bg-zinc-500/15 dark:text-zinc-400 dark:border-zinc-500/30" },
] as const;

export const REPORT_TYPES = [
  { value: "EJECUTIVO", label: "Informe Ejecutivo para Jefatura" },
  { value: "INVENTARIO", label: "Reporte de Inventario" },
  { value: "MANTENIMIENTO", label: "Reporte de Mantenimientos" },
  { value: "INCIDENCIAS", label: "Reporte de Incidencias / Tickets" },
  { value: "PERSONALIZADO", label: "Informe Personalizado" },
] as const;

export const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Administrador IT",
  TECH: "Técnico IT",
  VIEWER: "Jefatura (Solo Lectura)",
};

export interface SpecFieldDef {
  key: string;
  label: string;
  placeholder: string;
  help: string;
}

export const CATEGORY_SPEC_FIELDS: Record<string, SpecFieldDef[]> = {
  COMPUTADORA: [
    { key: "cpu", label: "Procesador (CPU)", placeholder: "Ej: Intel Core i5-12400 / Ryzen 5", help: "El cerebro de la computadora. Lo ves en Configuración > Sistema > Acerca de." },
    { key: "ram", label: "Memoria RAM", placeholder: "Ej: 16 GB DDR4", help: "Cantidad de memoria de trabajo (8 GB, 16 GB, 32 GB)." },
    { key: "storage", label: "Almacenamiento (Disco)", placeholder: "Ej: 512 GB SSD NVMe", help: "Capacidad y tipo de disco duro (SSD es más rápido que HDD)." },
    { key: "os", label: "Sistema Operativo", placeholder: "Ej: Windows 11 Pro", help: "Versión de Windows, Linux o macOS instalada." },
    { key: "osLicense", label: "Licencia de SO", placeholder: "Ej: OEM Digital / Clave Volumen", help: "Tipo o referencia de licencia del sistema operativo." },
    { key: "ipAddress", label: "Dirección IP", placeholder: "Ej: 192.168.1.45 o DHCP", help: "Número que identifica al equipo en la red local (comando 'ipconfig')." },
    { key: "macAddress", label: "Dirección MAC", placeholder: "Ej: A4:5E:60:C1:22:10", help: "Identificador físico único de la tarjeta de red." },
    { key: "gpu", label: "Tarjeta Gráfica (Opcional)", placeholder: "Ej: Integrada / NVIDIA RTX 3060", help: "Solo si el equipo tiene tarjeta de video dedicada." },
  ],
  SERVIDOR: [
    { key: "cpu", label: "Procesador(es) (CPU)", placeholder: "Ej: 2x Intel Xeon Silver", help: "Procesadores físicos o vCPUs asignados." },
    { key: "ram", label: "Memoria RAM", placeholder: "Ej: 64 GB ECC DDR4", help: "Memoria instalada en el servidor." },
    { key: "storage", label: "Discos y RAID", placeholder: "Ej: 4x 2TB SAS RAID-10", help: "Cantidad de discos y configuración de respaldo RAID." },
    { key: "os", label: "Sistema Operativo / Hipervisor", placeholder: "Ej: Ubuntu Server 24.04 / Windows Server 2022 / Proxmox", help: "Sistema principal que corre el servidor." },
    { key: "ipAddress", label: "Dirección IP Fija", placeholder: "Ej: 192.168.1.10", help: "IP fija asignada al servidor en la red." },
    { key: "macAddress", label: "Dirección MAC", placeholder: "Ej: 3C:D9:2B:00:88:AA", help: "MAC de la interfaz principal de red." },
    { key: "iloIdrac", label: "IP de Gestión (iLO / iDRAC)", placeholder: "Ej: 192.168.100.10", help: "IP de administración remota del hardware (si aplica)." },
  ],
  RED: [
    { key: "ipAddress", label: "IP de Administración", placeholder: "Ej: 192.168.1.2", help: "IP para entrar a configurar el router, switch o access point." },
    { key: "macAddress", label: "Dirección MAC", placeholder: "Ej: 74:AC:B9:11:44:02", help: "Viene impresa en la etiqueta trasera del equipo." },
    { key: "ports", label: "Puertos / Capacidad", placeholder: "Ej: 24 puertos Gigabit PoE + 2 SFP", help: "Cantidad de puertos de red y si entrega energía PoE." },
    { key: "vlan", label: "VLANs / Redes", placeholder: "Ej: VLAN 10 Datos, VLAN 20 Voz", help: "Segmentos de red configurados en este dispositivo." },
    { key: "firmware", label: "Versión de Firmware", placeholder: "Ej: v7.0.50", help: "Versión del software interno del equipo de red." },
  ],
  TELEFONIA_IP: [
    { key: "extension", label: "Número de Extensión", placeholder: "Ej: Ext. 101", help: "Número interno al que llaman en la oficina." },
    { key: "ipAddress", label: "Dirección IP", placeholder: "Ej: 192.168.20.15", help: "IP del teléfono (usualmente visible presionando OK en el teléfono)." },
    { key: "macAddress", label: "Dirección MAC", placeholder: "Ej: 80:5E:C0:99:12:34", help: "Etiqueta trasera del teléfono IP; clave para aprovisionamiento." },
    { key: "pbxServer", label: "Central PBX / Servidor SIP", placeholder: "Ej: 192.168.20.5 (Issabel / Asterisk)", help: "Servidor telefónico al que se conecta." },
    { key: "powerType", label: "Alimentación", placeholder: "Ej: PoE / Adaptador 5V", help: "Si se alimenta por cable de red (PoE) o cargador." },
  ],
  PERIFERICO: [
    { key: "connection", label: "Tipo de Conexión", placeholder: "Ej: USB, Inalámbrico, HDMI, DisplayPort", help: "Cómo se conecta a la computadora o red." },
    { key: "screenSize", label: "Tamaño / Capacidad (si aplica)", placeholder: "Ej: 24 pulgadas / 1000 VA (para UPS)", help: "Pulgadas para monitores o capacidad VA para UPS." },
    { key: "ipAddress", label: "IP de Red (solo impresoras en red)", placeholder: "Ej: 192.168.1.200", help: "Déjalo vacío para ratones, teclados o monitores." },
  ],
  OTRO: [
    { key: "details", label: "Especificaciones Técnicas", placeholder: "Ej: Capacidad, voltaje, resolución...", help: "Cualquier dato técnico importante de este equipo." },
    { key: "ipAddress", label: "Dirección IP (si aplica)", placeholder: "Ej: 192.168.1.x", help: "Solo si el equipo se conecta a la red." },
  ],
};

export function getCategoryLabel(category: string): string {
  return ASSET_CATEGORIES.find((c) => c.value === category)?.label || category;
}

export function getStatusMeta(status: string) {
  return (
    ASSET_STATUSES.find((s) => s.value === status) || {
      value: status,
      label: status,
      color: "bg-slate-100 text-slate-700 border-slate-200",
    }
  );
}

export function formatDateES(value?: string | Date | null): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("es-ES", {
    year: "numeric",
    month: "short",
    day: "2-digit",
  });
}

export function formatInputDate(value?: string | Date | null): string {
  if (!value) return "";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

export const CURRENCIES = [
  { value: "USD", label: "USD ($)" },
  { value: "Bs", label: "Bolívares (Bs)" },
] as const;

export const LICENSE_TYPES = [
  { value: "SUSCRIPCION", label: "Suscripción (Renovable)" },
  { value: "PERPETUA", label: "Perpetua (Pago único)" },
  { value: "VOLUMEN", label: "Licencia por Volumen" },
  { value: "OEM", label: "OEM (Ligada al equipo)" },
  { value: "GRATUITA", label: "Gratuita / Open Source" },
] as const;

export const BILLING_CYCLES = [
  { value: "MENSUAL", label: "Mensual" },
  { value: "TRIMESTRAL", label: "Trimestral" },
  { value: "ANUAL", label: "Anual" },
  { value: "UNICO", label: "Pago Único" },
] as const;

export const CONTRACT_TYPES = [
  { value: "INTERNET", label: "Internet / Enlace de Datos" },
  { value: "TELEFONIA", label: "Telefonía / Móvil" },
  { value: "MANTENIMIENTO", label: "Mantenimiento Externo" },
  { value: "SOPORTE", label: "Soporte Técnico / Póliza" },
  { value: "RENTA_EQUIPOS", label: "Alquiler de Impresoras / Equipos" },
  { value: "HOSTING_CLOUD", label: "Hosting / Dominio / Cloud" },
  { value: "SEGURIDAD", label: "Seguridad / CCTV / Antivirus" },
  { value: "OTRO", label: "Otro Contrato" },
] as const;

export const STOCK_CATEGORIES = [
  { value: "TONER_TINTA", label: "Tóner y Tinta" },
  { value: "CABLE", label: "Cables y Adaptadores" },
  { value: "ALMACENAMIENTO", label: "Discos SSD / HDD / USB" },
  { value: "MEMORIA", label: "Memoria RAM" },
  { value: "PERIFERICO", label: "Teclados, Ratones y Periféricos" },
  { value: "REPUESTO", label: "Repuestos (Fuentes, Ventiladores, Baterías)" },
  { value: "RED", label: "Conectores RJ45, Patch Cords y Red" },
  { value: "ENERGIA", label: "Baterías UPS y Reguladores" },
  { value: "OTRO", label: "Otros Consumibles" },
] as const;

export const VAULT_KINDS = [
  { value: "LOGIN", label: "Usuario y Contraseña" },
  { value: "WIFI", label: "Red Wi-Fi (con QR)" },
  { value: "SERVIDOR", label: "Servidor / SSH / RDP" },
  { value: "CUENTA_CLOUD", label: "Cuenta Cloud / Correo" },
  { value: "API_KEY", label: "Token / API Key" },
  { value: "NOTA_SEGURA", label: "Nota Segura / PIN" },
] as const;

export const KB_CATEGORIES = [
  "Impresoras y Escáneres",
  "Red e Internet",
  "Windows y Escritorio",
  "Correo y Cuentas",
  "Telefonía IP",
  "Servidores y Respaldos",
  "Seguridad y Antivirus",
  "ERP / Sistemas Internos",
  "Otro",
] as const;
