import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { isVaultUnlocked } from "@/lib/vault";
import { decryptSecret } from "@/lib/crypto";
import { logAudit } from "@/lib/audit";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const unlocked = await isVaultUnlocked(session);
  if (!unlocked) {
    return NextResponse.json(
      { error: "Bóveda bloqueada. Confirma tu contraseña para ver claves.", locked: true },
      { status: 423 }
    );
  }

  const { id } = await context.params;
  const licenseId = Number(id);
  if (Number.isNaN(licenseId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const lic = await prisma.license.findUnique({ where: { id: licenseId } });
  if (!lic || !lic.licenseKeyEnc) {
    return NextResponse.json({ error: "Esta licencia no tiene clave guardada." }, { status: 404 });
  }

  const licenseKey = decryptSecret(lic.licenseKeyEnc);

  await logAudit({
    session,
    action: "VIEW_SECRET",
    entity: "License",
    entityId: lic.id,
    entityLabel: `Clave de licencia: ${lic.name}`,
    req,
  });

  return NextResponse.json({ licenseKey });
}
