import { requirePageRole } from "@/lib/auth/session";
import ClientPage from "./ClientPage";

export const dynamic = "force-dynamic";

export default async function ProtectedAdminPage() {
  await requirePageRole(["owner", "admin", "manager", "kitchen_staff", "inventory_staff"], "/admin/recipes");
  return <ClientPage />;
}
