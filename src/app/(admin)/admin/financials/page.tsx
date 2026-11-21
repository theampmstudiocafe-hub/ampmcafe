import { requirePageRole } from "@/lib/auth/session";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";
import ClientPage from "./ClientPage";

export const dynamic = "force-dynamic";

export default async function ProtectedAdminPage() {
  await requirePageRole(MANAGEMENT_ROLES, "/admin/financials");
  return <ClientPage />;
}
