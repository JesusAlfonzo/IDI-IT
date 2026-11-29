import { NextResponse } from "next/server";
import { ensureAgentToken } from "@server/services/agent";
import {
  buildAgentPowerShellScript,
  buildLinuxAgentShellScript,
  buildOneClickInstallerBat,
  buildUninstallerBat,
  sanitizeAgentServerUrl,
} from "@server/services/agent-template";
import { withApiHandler } from "@/server/http/api-handler";

export const GET = withApiHandler(
  { name: "agent.download", roles: ["ADMIN", "TECH"] },
  async ({ req }) => {
    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type") || "installer";
    const os = searchParams.get("os")?.trim().toLowerCase() || "windows";
    const rawServerUrl =
      searchParams.get("serverUrl")?.trim() ||
      process.env.APP_PUBLIC_URL?.trim() ||
      "http://localhost:3000";

    let serverUrl: string;
    try {
      serverUrl = sanitizeAgentServerUrl(rawServerUrl);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Parámetro serverUrl inválido.";
      return NextResponse.json(
        { error: message, code: "BAD_REQUEST" },
        { status: 400 }
      );
    }

    if (type === "uninstaller" && os !== "linux") {
      return new NextResponse(buildUninstallerBat(), {
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Content-Disposition":
            'attachment; filename="Desinstalar-Agente-IDI-IT.bat"',
        },
      });
    }

    const { token } = await ensureAgentToken();

    if (os === "linux") {
      return new NextResponse(buildLinuxAgentShellScript(serverUrl, token), {
        headers: {
          "Content-Type": "text/x-shellscript; charset=utf-8",
          "Content-Disposition":
            'attachment; filename="instalar-agente-idi-it-linux.sh"',
        },
      });
    }

    if (type === "script" || type === "ps1") {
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
