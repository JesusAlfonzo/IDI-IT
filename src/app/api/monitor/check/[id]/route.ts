import { NextResponse } from "next/server";
import { checkSingleAsset } from "@server/jobs/monitor";
import {
  AppError,
  requireIntParam,
  withApiHandler,
} from "@/server/http/api-handler";

export const POST = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "monitor.check.post", roles: ["ADMIN", "TECH"] },
  async ({ context }) => {
    const { id } = await context.params;
    const assetId = requireIntParam(id, "ID de equipo");

    const res = await checkSingleAsset(assetId);
    if (!res) {
      throw new AppError(
        "Equipo no encontrado o sin dirección IP/host configurada.",
        400,
        "BAD_REQUEST"
      );
    }

    return NextResponse.json(res);
  }
);
