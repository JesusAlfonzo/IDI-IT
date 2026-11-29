import { NextRequest, NextResponse } from "next/server";

const SESSION_COOKIE_NAME = "idi_it_session";
const DEFAULT_DEV_JWT_SECRET =
  "idi-it-super-secret-jwt-key-change-in-production-2026";

function getEdgeJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET?.trim() || DEFAULT_DEV_JWT_SECRET;
  if (
    process.env.NODE_ENV === "production" &&
    secret === DEFAULT_DEV_JWT_SECRET &&
    process.env.ALLOW_DEFAULT_JWT !== "1"
  ) {
    throw new Error(
      "JWT_SECRET inseguro en producción. Define una clave aleatoria en .env antes de iniciar."
    );
  }
  return new TextEncoder().encode(secret);
}

function base64UrlToUint8Array(input: string): Uint8Array | null {
  try {
    const padLen = (4 - (input.length % 4)) % 4;
    const base64 = input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat(padLen);
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

export async function verifyHs256JwtEdge(
  token: string,
  secretBytes: Uint8Array
): Promise<boolean> {
  const parts = token.split(".");
  if (parts.length !== 3) return false;

  const [headerB64, payloadB64, sigB64] = parts;
  const headerBytes = base64UrlToUint8Array(headerB64);
  const payloadBytes = base64UrlToUint8Array(payloadB64);
  const sigBytes = base64UrlToUint8Array(sigB64);
  if (!headerBytes || !payloadBytes || !sigBytes) return false;

  try {
    const header = JSON.parse(new TextDecoder().decode(headerBytes)) as {
      alg?: string;
    };
    if (header.alg !== "HS256") return false;

    const key = await crypto.subtle.importKey(
      "raw",
      secretBytes as BufferSource,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    const data = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes as BufferSource,
      data
    );
    if (!valid) return false;

    const payload = JSON.parse(new TextDecoder().decode(payloadBytes)) as {
      exp?: number;
    };
    if (typeof payload.exp === "number") {
      const nowSec = Math.floor(Date.now() / 1000);
      if (nowSec >= payload.exp) return false;
    }

    return true;
  } catch {
    return false;
  }
}

function applySecurityHeaders(res: NextResponse): NextResponse {
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("X-Frame-Options", "SAMEORIGIN");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  return res;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Endpoints API validan sesión/roles y revocación Redis mediante withApiHandler / requireAuth
  if (
    pathname.startsWith("/api/") ||
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.ico"
  ) {
    return applySecurityHeaders(NextResponse.next());
  }

  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const secret = getEdgeJwtSecret();

  if (pathname === "/login") {
    if (req.nextUrl.searchParams.get("expired") === "1") {
      const res = NextResponse.next();
      res.cookies.delete(SESSION_COOKIE_NAME);
      return applySecurityHeaders(res);
    }
    if (token && (await verifyHs256JwtEdge(token, secret))) {
      return applySecurityHeaders(NextResponse.redirect(new URL("/", req.url)));
    }
    const res = NextResponse.next();
    if (token) {
      res.cookies.delete(SESSION_COOKIE_NAME);
    }
    return applySecurityHeaders(res);
  }

  if (!token) {
    return applySecurityHeaders(NextResponse.redirect(new URL("/login", req.url)));
  }

  const valid = await verifyHs256JwtEdge(token, secret);
  if (!valid) {
    const res = NextResponse.redirect(new URL("/login", req.url));
    res.cookies.delete(SESSION_COOKIE_NAME);
    return applySecurityHeaders(res);
  }

  return applySecurityHeaders(NextResponse.next());
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
