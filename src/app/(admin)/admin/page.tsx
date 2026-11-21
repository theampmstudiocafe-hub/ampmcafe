import { requirePageRole } from "@/lib/auth/session";
import { STAFF_ROLES } from "@/lib/auth/roles";
import ClientPage from "./ClientPage";

export const dynamic = "force-dynamic";

export default async function ProtectedAdminPage() {
  await requirePageRole(STAFF_ROLES, "/admin");
  return <ClientPage />;
}
