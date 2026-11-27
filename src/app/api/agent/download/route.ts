import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { ensureAgentToken } from "@/lib/agent";
import {
  buildAgentPowerShellScript,
  buildOneClickInstallerBat,
  buildUninstallerBat,
} from "@/lib/agent-template";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type") || "installer";
  const serverUrl =
    searchParams.get("serverUrl")?.trim() ||
    process.env.APP_PUBLIC_URL ||
    "http://localhost:3000";

  if (type === "uninstaller") {
    return new NextResponse(buildUninstallerBat(), {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": 'attachment; filename="Desinstalar-Agente-IDI-IT.bat"',
      },
    });
  }

  const { token } = await ensureAgentToken();

  if (type === "script") {
    return new NextResponse(buildAgentPowerShellScript(serverUrl, token), {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": 'attachment; filename="agente-idi-it.ps1"',
      },
    });
  }

  return new NextResponse(buildOneClickInstallerBat(serverUrl, token), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": 'attachment; filename="Instalar-Agente-IDI-IT.bat"',
    },
  });
}
