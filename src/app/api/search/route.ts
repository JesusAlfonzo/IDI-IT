import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";

export async function GET(req: Request) {
  const { error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();

  if (q.length < 2) {
    return NextResponse.json({
      assets: [],
      tickets: [],
      kb: [],
      suppliers: [],
      employees: [],
    });
  }

  const [assets, tickets, kb, suppliers, employees] = await Promise.all([
    prisma.asset.findMany({
      where: {
        OR: [
          { assetCode: { contains: q, mode: "insensitive" } },
          { name: { contains: q, mode: "insensitive" } },
          { serialNumber: { contains: q, mode: "insensitive" } },
          { brand: { contains: q, mode: "insensitive" } },
          { model: { contains: q, mode: "insensitive" } },
          { hostname: { contains: q, mode: "insensitive" } },
          { monitorHost: { contains: q, mode: "insensitive" } },
        ],
      },
      select: {
        id: true,
        assetCode: true,
        name: true,
        category: true,
        status: true,
        hostname: true,
      },
      take: 6,
      orderBy: { updatedAt: "desc" },
    }),
    prisma.ticket.findMany({
      where: {
        OR: [
          { ticketCode: { contains: q, mode: "insensitive" } },
          { title: { contains: q, mode: "insensitive" } },
          { reporterName: { contains: q, mode: "insensitive" } },
        ],
      },
      select: {
        id: true,
        ticketCode: true,
        title: true,
        status: true,
        priority: true,
      },
      take: 5,
      orderBy: { createdAt: "desc" },
    }),
    prisma.kbArticle.findMany({
      where: {
        OR: [
          { title: { contains: q, mode: "insensitive" } },
          { category: { contains: q, mode: "insensitive" } },
          { problem: { contains: q, mode: "insensitive" } },
        ],
      },
      select: {
        id: true,
        title: true,
        category: true,
      },
      take: 5,
      orderBy: { updatedAt: "desc" },
    }),
    prisma.supplier.findMany({
      where: {
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { category: { contains: q, mode: "insensitive" } },
          { contactName: { contains: q, mode: "insensitive" } },
        ],
      },
      select: {
        id: true,
        name: true,
        category: true,
      },
      take: 4,
      orderBy: { name: "asc" },
    }),
    prisma.employee.findMany({
      where: {
        OR: [
          { fullName: { contains: q, mode: "insensitive" } },
          { position: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
        ],
      },
      select: {
        id: true,
        fullName: true,
        position: true,
        department: { select: { name: true } },
      },
      take: 4,
      orderBy: { fullName: "asc" },
    }),
  ]);

  return NextResponse.json({
    assets,
    tickets,
    kb,
    suppliers,
    employees,
  });
}
