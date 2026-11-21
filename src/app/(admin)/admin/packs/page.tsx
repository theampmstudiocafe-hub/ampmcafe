import { requirePageRole } from "@/lib/auth/session";
import ClientPage from "./ClientPage";

export const dynamic = "force-dynamic";

export default async function ProtectedAdminPage() {
  const { user } = await requirePageRole(
    ["owner", "admin", "manager", "front_desk"],
    "/admin/packs"
  );
  return <ClientPage callerRole={user.role} callerRoles={user.roles} />;
}
