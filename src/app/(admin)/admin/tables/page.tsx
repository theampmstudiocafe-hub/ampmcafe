import { requirePageRole } from "@/lib/auth/session";
import { POS_ROLES } from "@/lib/auth/roles";
import ClientPage from "./ClientPage";

export const dynamic = "force-dynamic";

export default async function ProtectedAdminPage() {
  await requirePageRole(POS_ROLES, "/admin/tables");
  return <ClientPage />;
}
