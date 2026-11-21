import React from "react";
import { requirePageRole } from "@/lib/auth/session";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { AdminShell } from "@/components/admin/AdminShell";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = await requirePageRole(STAFF_ROLES, "/admin");
  return <AdminShell user={user}>{children}</AdminShell>;
}
