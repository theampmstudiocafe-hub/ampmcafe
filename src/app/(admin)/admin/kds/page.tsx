import { requirePageRole } from "@/lib/auth/session";
import { KDS_ROLES } from "@/lib/auth/roles";
import ClientPage from "./ClientPage";

export const dynamic = "force-dynamic";

export default async function ProtectedAdminPage() {
  await requirePageRole(KDS_ROLES, "/admin/kds");
  return <ClientPage />;
}
