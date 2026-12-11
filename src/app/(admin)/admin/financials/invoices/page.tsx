import { requirePageRole } from "@/lib/auth/session";
import { OWNER_ONLY_ROLES } from "@/lib/auth/roles";
import ClientPage from "./ClientPage";

export const dynamic = "force-dynamic";

export default async function ProtectedAdminPage() {
  await requirePageRole(OWNER_ONLY_ROLES, "/admin/financials/invoices");
  return <ClientPage />;
}
