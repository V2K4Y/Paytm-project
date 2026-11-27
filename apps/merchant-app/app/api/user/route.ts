import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import prisma from "@repo/db/client";
import { authOptions } from "../../../lib/auth";

export const dynamic = "force-dynamic";

export const GET = async () => {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ success: false, message: "You are not logged in" }, { status: 401 });
  }

  const merchant = await prisma.merchant.findUnique({
    where: { email: session.user.email },
    select: { id: true, name: true, email: true, auth_type: true },
  });

  return NextResponse.json({
    success: true,
    data: { merchant },
  });
};
