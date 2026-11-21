import { requirePageRole } from "@/lib/auth/session";
import ClientPage from "./ClientPage";

export const dynamic = "force-dynamic";

export default async function ProtectedAdminPage() {
  await requirePageRole(["owner", "admin", "manager", "inventory_staff"], "/admin/suppliers");
  return <ClientPage />;
}
