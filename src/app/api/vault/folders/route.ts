import { NextResponse } from "next/server";
import { prisma } from "@server/db/prisma";
import { logAudit } from "@server/security/audit";
import { vaultFolderSchema } from "@/shared/schemas/vault";
import { parseJsonBody, withApiHandler } from "@/server/http/api-handler";

export const GET = withApiHandler(
  { name: "vault.folders.get", roles: ["ADMIN", "TECH"] },
  async ({ session }) => {
    const folders = await prisma.vaultFolder.findMany({
      include: {
        _count: {
          select: {
            items:
              session.role === "ADMIN"
                ? true
                : { where: { visibility: "COMPARTIDA" } },
          },
        },
      },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });

    return NextResponse.json({ folders });
  }
);

export const POST = withApiHandler(
  { name: "vault.folders.post", roles: ["ADMIN"] },
  async ({ req, session }) => {
    const data = await parseJsonBody(req, vaultFolderSchema);

    const folder = await prisma.vaultFolder.create({
      data: {
        name: data.name,
        icon: data.icon || null,
        sortOrder: data.sortOrder,
      },
    });

    await logAudit({
      session,
      action: "CREATE",
      entity: "VaultFolder",
      entityId: folder.id,
      entityLabel: folder.name,
      req,
    });

    return NextResponse.json({ folder }, { status: 201 });
  }
);
