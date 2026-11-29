import { prisma } from "@server/db/prisma";

const GENERIC_LICENSE_WORDS = new Set([
  "licencia",
  "licencias",
  "license",
  "licenses",
  "suscripcion",
  "subscription",
  "anual",
  "annual",
  "mensual",
  "monthly",
  "trimestral",
  "perpetua",
  "perpetual",
  "volumen",
  "volume",
  "oem",
  "pro",
  "professional",
  "profesional",
  "enterprise",
  "empresarial",
  "corporativa",
  "corporativo",
  "corporate",
  "standard",
  "estandar",
  "business",
  "comercial",
  "plus",
  "edition",
  "edicion",
  "plan",
  "pack",
  "suite",
  "cloud",
  "desktop",
  "windows",
  "linux",
  "macos",
  "mac",
  "para",
  "for",
  "and",
  "con",
  "del",
  "los",
  "las",
  "por",
  "the",
  "puestos",
  "puesto",
  "usuarios",
  "usuario",
  "users",
  "user",
  "seats",
  "seat",
  "ltsc",
]);

const GENERIC_CATEGORY_WORDS = new Set([
  "endpoint",
  "antivirus",
  "security",
  "seguridad",
  "office",
  "server",
  "servidor",
  "client",
  "cliente",
  "studio",
  "manager",
  "viewer",
  "player",
  "tools",
  "tool",
  "backup",
  "remote",
]);

const NOISE_SOFTWARE_SUBSTRINGS = [
  "update for",
  "security update",
  "cumulative update",
  "hotfix for",
  "redistributable",
  "visual c++",
  ".net runtime",
  ".net desktop runtime",
  ".net framework",
  "edge webview2",
  "language pack",
  "service pack",
  "click-to-run extensibility",
  "click-to-run localization",
  "click-to-run licensing",
  "refresh manager",
];

const GENERIC_SYSTEM_USERS = new Set([
  "system",
  "nt authority",
  "local service",
  "localservice",
  "network service",
  "networkservice",
  "defaultaccount",
  "wdagutilityaccount",
  "administrador",
  "administrator",
  "admin",
  "sysadmin",
  "root",
  "ubuntu",
  "debian",
  "guest",
  "invitado",
  "it",
  "ti",
  "soporte",
  "support",
  "helpdesk",
  "sistemas",
  "informatica",
  "usuario",
  "user",
  "pc",
  "kiosko",
  "recepcion",
]);

const NAME_PARTICLES = new Set([
  "de",
  "del",
  "la",
  "las",
  "los",
  "el",
  "y",
  "e",
  "da",
  "das",
  "do",
  "dos",
  "san",
  "santa",
  "van",
  "von",
]);

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function splitAlphaNumWords(normalized: string): string[] {
  return normalized.split(/[^a-z0-9]+/).filter(Boolean);
}

function isYearToken(token: string): boolean {
  if (token.length !== 4) return false;
  const n = Number(token);
  return Number.isInteger(n) && n >= 2015 && n <= 2035;
}

function isNoiseSoftware(normSw: string, swWords: string[]): boolean {
  for (const sub of NOISE_SOFTWARE_SUBSTRINGS) {
    if (normSw.includes(sub)) return true;
  }
  for (const w of swWords) {
    if (w.length >= 6 && w.startsWith("kb") && /^\d+$/.test(w.slice(2))) {
      return true;
    }
  }
  return false;
}

function tokenMatchesSoftware(
  token: string,
  normSw: string,
  swWords: string[]
): boolean {
  if (token.length <= 4) {
    return swWords.includes(token);
  }
  return normSw.includes(token);
}

export function doesSoftwareMatchLicense(
  softwareName: string,
  license: {
    name: string;
    vendor?: string | null;
    matchPattern?: string | null;
  }
): boolean {
  if (!softwareName || typeof softwareName !== "string") return false;
  if (!license || typeof license.name !== "string") return false;

  const normSw = normalizeText(softwareName);
  if (!normSw) return false;
  const swWords = splitAlphaNumWords(normSw);

  const rawPattern = license.matchPattern?.trim() ?? "";
  if (rawPattern.length > 0) {
    const phrases = rawPattern
      .split(/[|,]/)
      .map((p) => normalizeText(p))
      .filter((p) => p.length > 0);

    if (phrases.length > 0) {
      return phrases.some((phrase) => {
        if (phrase.length <= 3) {
          return swWords.includes(phrase);
        }
        return normSw.includes(phrase);
      });
    }
  }

  if (isNoiseSoftware(normSw, swWords)) {
    return false;
  }

  const normLicName = normalizeText(license.name);
  if (!normLicName) return false;

  // Avoid matching free "Acrobat Reader" against paid "Adobe Acrobat Pro" unless license specifies Reader
  if (
    (normSw.includes("acrobat reader") || normSw.includes("adobe reader")) &&
    !normLicName.includes("reader")
  ) {
    return false;
  }

  const meaningfulTokens = splitAlphaNumWords(normLicName).filter(
    (tok) =>
      tok.length >= 3 &&
      !GENERIC_LICENSE_WORDS.has(tok) &&
      !isYearToken(tok)
  );

  if (meaningfulTokens.length === 0) return false;

  // Prevent vendor-only umbrella names like "Licencia Microsoft Anual" from matching every OS component
  if (meaningfulTokens.length === 1 && meaningfulTokens[0] === "microsoft") {
    return false;
  }

  const allTokensMatch = meaningfulTokens.every((tok) =>
    tokenMatchesSoftware(tok, normSw, swWords)
  );
  if (allTokensMatch) return true;

  // Fallback when license.name prefixes vendor (e.g. "JetBrains WebStorm") while DisplayName omits vendor ("WebStorm 2024.3")
  if (license.vendor) {
    const vendorWords = new Set(splitAlphaNumWords(normalizeText(license.vendor)));
    if (vendorWords.size > 0) {
      const productOnlyTokens = meaningfulTokens.filter((t) => !vendorWords.has(t));
      const hasSpecificProductToken =
        productOnlyTokens.length >= 2
          ? productOnlyTokens.some((t) => !GENERIC_CATEGORY_WORDS.has(t))
          : productOnlyTokens.length === 1 &&
            productOnlyTokens[0].length >= 5 &&
            !/^\d+$/.test(productOnlyTokens[0]) &&
            !GENERIC_CATEGORY_WORDS.has(productOnlyTokens[0]);

      if (
        hasSpecificProductToken &&
        productOnlyTokens.every((tok) => tokenMatchesSoftware(tok, normSw, swWords))
      ) {
        return true;
      }
    }
  }

  return false;
}

export function isCustodyUserMismatch(
  loggedUser: string | null | undefined,
  employee: { fullName: string; email?: string | null }
): boolean {
  if (!loggedUser || typeof loggedUser !== "string") return false;
  if (!employee || !employee.fullName) return false;

  // Strip DOMAIN\username or host/username
  const slashParts = loggedUser.split(/[\\/]/).filter(Boolean);
  const rawLeaf = (slashParts[slashParts.length - 1] ?? "").trim();
  if (!rawLeaf || rawLeaf === "-") return false;

  // Strip @domain if UPN format (e.g. jperez@empresa.local)
  const localPart = rawLeaf.includes("@") ? rawLeaf.split("@")[0].trim() : rawLeaf;
  const normUser = normalizeText(localPart);

  if (!normUser || normUser.length < 2 || normUser.endsWith("$")) {
    return false;
  }

  if (GENERIC_SYSTEM_USERS.has(normUser)) {
    return false;
  }

  const normUserAlpha = normUser.replace(/[^a-z0-9]/g, "");
  if (!normUserAlpha || GENERIC_SYSTEM_USERS.has(normUserAlpha)) {
    return false;
  }
  const normUserNoDigits = normUserAlpha.replace(/\d+$/, "");
  if (normUserNoDigits && GENERIC_SYSTEM_USERS.has(normUserNoDigits)) {
    return false;
  }

  // 1. Check against employee email prefix (e.g. jperez@empresa.com -> jperez)
  if (employee.email && employee.email.includes("@")) {
    const emailPrefix = normalizeText(employee.email.split("@")[0]);
    const emailPrefixAlpha = emailPrefix.replace(/[^a-z0-9]/g, "");
    const emailPrefixNoDigits = emailPrefixAlpha.replace(/\d+$/, "");
    if (emailPrefixAlpha.length >= 2) {
      if (
        normUser === emailPrefix ||
        normUserAlpha === emailPrefixAlpha ||
        (normUserNoDigits.length >= 3 &&
          (normUserNoDigits === emailPrefixAlpha ||
            normUserNoDigits === emailPrefixNoDigits))
      ) {
        return false;
      }
    }
  }

  // 2. Check against employee name tokens & initials combinations
  const nameTokens = splitAlphaNumWords(normalizeText(employee.fullName)).filter(
    (t) => t.length >= 2 && !NAME_PARTICLES.has(t)
  );
  if (nameTokens.length === 0) return false;

  const candidates = new Set<string>();
  for (const t of nameTokens) {
    if (t.length >= 3) candidates.add(t);
  }

  for (let i = 0; i < nameTokens.length; i++) {
    const t1 = nameTokens[i];
    for (let j = 0; j < nameTokens.length; j++) {
      if (i === j) continue;
      const t2 = nameTokens[j];
      candidates.add(`${t1}${t2}`);
      candidates.add(`${t1[0]}${t2}`);
      candidates.add(`${t1}${t2[0]}`);
      if (t1.length >= 3) {
        candidates.add(`${t1.slice(0, 2)}${t2}`);
        candidates.add(`${t1.slice(0, 3)}${t2}`);
      }
      for (let k = 0; k < nameTokens.length; k++) {
        if (k === i || k === j) continue;
        const t3 = nameTokens[k];
        candidates.add(`${t1[0]}${t2[0]}${t3}`);
        candidates.add(`${t1[0]}${t2}${t3[0]}`);
        candidates.add(`${t1}${t2}${t3}`);
      }
    }
  }

  if (
    candidates.has(normUserAlpha) ||
    (normUserNoDigits.length >= 3 && candidates.has(normUserNoDigits))
  ) {
    return false;
  }

  // Handle dotted/underscored usernames like juan.perez or j.carlos.perez
  const userSubParts = normUser
    .split(/[._\-\s]+/)
    .map((p) => p.replace(/\d+$/, ""))
    .filter((p) => p.length > 0);

  if (userSubParts.length >= 2) {
    const allSubPartsMatchEmployee = userSubParts.every((part) => {
      if (part.length === 1) {
        return nameTokens.some((nt) => nt[0] === part);
      }
      return nameTokens.some((nt) => nt === part);
    });
    if (allSubPartsMatchEmployee) {
      return false;
    }
  }

  return true;
}

function isLaptopIndicator(value: unknown): boolean {
  if (typeof value !== "string" || !value.trim()) return false;
  const norm = normalizeText(value);
  return (
    norm.includes("laptop") ||
    norm.includes("portatil") ||
    norm.includes("notebook") ||
    norm.includes("ultrabook") ||
    norm.includes("macbook")
  );
}

export interface ReconciledAssetItem {
  id: number;
  assetCode: string;
  name: string;
  hostname: string | null;
  matchedSoftware: string;
  assignedEmployee: {
    id: number;
    fullName: string;
    email: string | null;
  } | null;
  agentLastSeenAt: string | null;
  hasActiveSeat: boolean;
}

export interface IdleSeatItem {
  seatId: number;
  assetId: number;
  assetCode: string;
  assetName: string;
  hostname: string | null;
  employeeName: string | null;
  agentLastSeenAt: string;
  reason: "INACTIVE_60D" | "SOFTWARE_NOT_DETECTED";
}

export interface LicenseReconciliationItem {
  licenseId: number;
  name: string;
  vendor: string | null;
  matchPattern: string | null;
  licenseType: string;
  seatsTotal: number;
  seatsAssigned: number;
  seatsAvailable: number;
  detectedAssets: ReconciledAssetItem[];
  unlicensedAssets: ReconciledAssetItem[];
  idleSeats: IdleSeatItem[];
}

export interface CustodyMismatchItem {
  assetId: number;
  assetCode: string;
  assetName: string;
  hostname: string | null;
  loggedUser: string;
  custodian: {
    id: number;
    fullName: string;
    email: string | null;
  };
  activeAssignmentId: number | null;
  agentLastSeenAt: string | null;
}

export interface UnencryptedLaptopItem {
  assetId: number;
  assetCode: string;
  assetName: string;
  hostname: string | null;
  subcategory: string | null;
  chassis: string;
  loggedUser: string | null;
  custodianName: string | null;
  os: string | null;
  agentLastSeenAt: string | null;
}

const SIXTY_DAYS_MS = 60 * 24 * 60 * 60 * 1000;

export async function reconcileFleetAndSecurity() {
  const [licenses, assets] = await Promise.all([
    prisma.license.findMany({
      include: {
        seats: {
          where: { releasedAt: null },
          include: {
            employee: { select: { id: true, fullName: true } },
          },
        },
      },
      orderBy: [{ name: "asc" }],
    }),
    prisma.asset.findMany({
      where: {
        status: { not: "DADO_DE_BAJA" },
      },
      include: {
        software: {
          select: { name: true, version: true },
        },
        assignedEmployee: {
          select: { id: true, fullName: true, email: true },
        },
        assignments: {
          where: { returnedDate: null },
          select: {
            id: true,
            employee: { select: { id: true, fullName: true, email: true } },
          },
          orderBy: { assignedDate: "desc" },
          take: 1,
        },
      },
      orderBy: [{ assetCode: "asc" }],
    }),
  ]);

  const nowMs = Date.now();
  const assetById = new Map(assets.map((a) => [a.id, a]));

  const licenseResults: LicenseReconciliationItem[] = licenses.map((lic) => {
    const activeSeats = lic.seats;
    const seatsAssigned = activeSeats.length;
    const seatsAvailable = Math.max(0, lic.seatsTotal - seatsAssigned);

    const seatedAssetIds = new Set<number>();
    const seatedEmployeeOnlyIds = new Set<number>();
    for (const seat of activeSeats) {
      if (seat.assetId != null) {
        seatedAssetIds.add(seat.assetId);
      } else if (seat.employeeId != null) {
        seatedEmployeeOnlyIds.add(seat.employeeId);
      }
    }

    const detectedAssets: ReconciledAssetItem[] = [];
    const unlicensedAssets: ReconciledAssetItem[] = [];
    const detectedAssetIds = new Set<number>();

    for (const asset of assets) {
      if (!asset.software || asset.software.length === 0) continue;
      const matched = asset.software.find((sw) =>
        doesSoftwareMatchLicense(sw.name, lic)
      );
      if (!matched) continue;

      detectedAssetIds.add(asset.id);
      const custodian =
        asset.assignedEmployee ?? asset.assignments[0]?.employee ?? null;
      const hasActiveSeat =
        seatedAssetIds.has(asset.id) ||
        (custodian != null && seatedEmployeeOnlyIds.has(custodian.id));

      const item: ReconciledAssetItem = {
        id: asset.id,
        assetCode: asset.assetCode,
        name: asset.name,
        hostname: asset.hostname,
        matchedSoftware: matched.version
          ? `${matched.name} (${matched.version})`
          : matched.name,
        assignedEmployee: custodian
          ? {
              id: custodian.id,
              fullName: custodian.fullName,
              email: custodian.email,
            }
          : null,
        agentLastSeenAt: asset.agentLastSeenAt
          ? asset.agentLastSeenAt.toISOString()
          : null,
        hasActiveSeat,
      };

      detectedAssets.push(item);
      if (!hasActiveSeat) {
        unlicensedAssets.push(item);
      }
    }

    const idleSeats: IdleSeatItem[] = [];
    for (const seat of activeSeats) {
      if (seat.assetId == null) continue;
      const asset = assetById.get(seat.assetId);
      if (!asset || !asset.agentLastSeenAt) continue;

      const staleAgent = nowMs - asset.agentLastSeenAt.getTime() > SIXTY_DAYS_MS;
      const notInstalled = !detectedAssetIds.has(asset.id);

      if (staleAgent || notInstalled) {
        idleSeats.push({
          seatId: seat.id,
          assetId: asset.id,
          assetCode: asset.assetCode,
          assetName: asset.name,
          hostname: asset.hostname,
          employeeName:
            seat.employee?.fullName ??
            asset.assignedEmployee?.fullName ??
            null,
          agentLastSeenAt: asset.agentLastSeenAt.toISOString(),
          reason: staleAgent ? "INACTIVE_60D" : "SOFTWARE_NOT_DETECTED",
        });
      }
    }

    return {
      licenseId: lic.id,
      name: lic.name,
      vendor: lic.vendor,
      matchPattern: lic.matchPattern,
      licenseType: lic.licenseType,
      seatsTotal: lic.seatsTotal,
      seatsAssigned,
      seatsAvailable,
      detectedAssets,
      unlicensedAssets,
      idleSeats,
    };
  });

  const custodyMismatches: CustodyMismatchItem[] = [];
  const unencryptedLaptops: UnencryptedLaptopItem[] = [];

  for (const asset of assets) {
    const snap = (asset.agentSnapshot ?? null) as Record<string, unknown> | null;
    const specs = (asset.specs ?? null) as Record<string, unknown> | null;
    const loggedUser =
      typeof snap?.loggedUser === "string" ? snap.loggedUser.trim() : "";

    const custodian =
      asset.assignedEmployee ?? asset.assignments[0]?.employee ?? null;

    if (custodian && loggedUser && isCustodyUserMismatch(loggedUser, custodian)) {
      custodyMismatches.push({
        assetId: asset.id,
        assetCode: asset.assetCode,
        assetName: asset.name,
        hostname: asset.hostname,
        loggedUser,
        custodian: {
          id: custodian.id,
          fullName: custodian.fullName,
          email: custodian.email,
        },
        activeAssignmentId: asset.assignments[0]?.id ?? null,
        agentLastSeenAt: asset.agentLastSeenAt
          ? asset.agentLastSeenAt.toISOString()
          : null,
      });
    }

    const isLaptop =
      isLaptopIndicator(asset.subcategory) ||
      isLaptopIndicator(asset.category) ||
      isLaptopIndicator(specs?.chassisType) ||
      isLaptopIndicator(specs?.chassis) ||
      isLaptopIndicator(snap?.chassis) ||
      isLaptopIndicator(snap?.chassisType);

    if (isLaptop && snap?.bitlockerProtected === false) {
      unencryptedLaptops.push({
        assetId: asset.id,
        assetCode: asset.assetCode,
        assetName: asset.name,
        hostname: asset.hostname,
        subcategory: asset.subcategory,
        chassis: String(
          snap?.chassis ??
            snap?.chassisType ??
            specs?.chassisType ??
            asset.subcategory ??
            "Laptop"
        ),
        loggedUser: loggedUser || null,
        custodianName: custodian?.fullName ?? null,
        os: typeof specs?.os === "string" ? specs.os : null,
        agentLastSeenAt: asset.agentLastSeenAt
          ? asset.agentLastSeenAt.toISOString()
          : null,
      });
    }
  }

  const totalDetectedInstalls = licenseResults.reduce(
    (acc, l) => acc + l.detectedAssets.length,
    0
  );
  const totalUnlicensedInstalls = licenseResults.reduce(
    (acc, l) => acc + l.unlicensedAssets.length,
    0
  );
  const totalIdleSeats = licenseResults.reduce(
    (acc, l) => acc + l.idleSeats.length,
    0
  );

  return {
    summary: {
      totalLicenses: licenseResults.length,
      totalDetectedInstalls,
      totalUnlicensedInstalls,
      totalIdleSeats,
      custodyMismatchCount: custodyMismatches.length,
      unencryptedLaptopCount: unencryptedLaptops.length,
    },
    licenses: licenseResults,
    custodyMismatches,
    unencryptedLaptops,
  };
}
