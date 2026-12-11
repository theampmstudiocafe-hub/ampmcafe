import { requirePageRole } from "@/lib/auth/session";
import { RECEPTION_ROLES } from "@/lib/auth/roles";
import ClientPage from "./ClientPage";

export const dynamic = "force-dynamic";

export default async function ProtectedAdminPage() {
  await requirePageRole(RECEPTION_ROLES, "/admin/bookings");
  return <ClientPage />;
}
