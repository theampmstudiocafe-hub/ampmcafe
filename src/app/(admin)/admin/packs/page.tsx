import { requirePageRole } from "@/lib/auth/session";
import { OWNER_ONLY_ROLES } from "@/lib/auth/roles";
import ClientPage from "./ClientPage";

export const dynamic = "force-dynamic";

export default async function ProtectedAdminPage() {
  const { user } = await requirePageRole(
    OWNER_ONLY_ROLES,
    "/admin/packs"
  );
  return <ClientPage callerRole={user.role} callerRoles={user.roles} />;
}
