import { createFileRoute } from "@tanstack/react-router";
import { AdminGate } from "@/components/admin/admin-gate";
import { UsernameAdmin } from "@/components/admin/username-admin";

export const Route = createFileRoute("/admin_/usernames")({ component: AdminUsernamesPage });

function AdminUsernamesPage() {
  return (
    <AdminGate>
      <UsernameAdmin />
    </AdminGate>
  );
}
