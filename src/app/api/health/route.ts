import { NextResponse } from "next/server";
import { prisma } from "@server/db/prisma";
import { redis } from "@server/db/redis";

export async function GET() {
  let postgres = "error";
  let redisStatus = "error";

  try {
    await prisma.$queryRaw`SELECT 1`;
    postgres = "ok";
  } catch {
    postgres = "error";
  }

  try {
    const pong = await redis.ping();
    if (pong === "PONG") redisStatus = "ok";
  } catch {
    redisStatus = "error";
  }

  const ok = postgres === "ok" && redisStatus === "ok";
  return NextResponse.json(
    { status: ok ? "ok" : "degraded", postgres, redis: redisStatus },
    { status: ok ? 200 : 503 }
  );
}
