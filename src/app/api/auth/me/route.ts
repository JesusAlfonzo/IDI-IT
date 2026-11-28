import { NextResponse } from "next/server";
import { getCurrentSession } from "@server/security/auth";
import { withApiHandler } from "@/server/http/api-handler";

export const GET = withApiHandler(
  { name: "auth.me", auth: false },
  async () => {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ user: null }, { status: 401 });
    }
    return NextResponse.json({
      user: {
        id: session.userId,
        name: session.name,
        email: session.email,
        role: session.role,
      },
    });
  }
);
