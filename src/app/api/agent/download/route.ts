import { NextResponse } from "next/server";
import { ensureAgentToken } from "@server/services/agent";
import {
  buildAgentPowerShellScript,
  buildOneClickInstallerBat,
  buildUninstallerBat,
} from "@server/services/agent-template";
import { withApiHandler } from "@/server/http/api-handler";

export const GET = withApiHandler(
  { name: "agent.download", roles: ["ADMIN", "TECH"] },
  async ({ req }) => {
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
          "Content-Disposition":
            'attachment; filename="Desinstalar-Agente-IDI-IT.bat"',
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
);
