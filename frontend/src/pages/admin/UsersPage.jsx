import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { listUsers, setUserRole } from "../../api";
import { EmptyState, ErrorState, LoadingState } from "../../components/common/StateViews";
import { useAuth } from "../../context/AuthContext";
import { titleCase } from "../../lib/constants";

const ROLES = ["farmer", "officer", "cooperative", "admin"];

export default function UsersPage() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const [role, setRole] = useState("");
  const query = useQuery({ queryKey: ["admin-users", role], queryFn: () => listUsers(role || undefined) });
  const change = useMutation({
    mutationFn: ({ id, role: r }) => setUserRole(id, r),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-users"] }),
  });

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Users and roles</h1>
        <p className="text-sm text-gray-500 mt-1">Give officers and cooperatives their access. You cannot change your own role.</p>
      </div>
      <select value={role} onChange={(e) => setRole(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
        <option value="">All roles</option>
        {ROLES.map((r) => <option key={r} value={r}>{titleCase(r)}</option>)}
      </select>
      {change.isError && <ErrorState message={change.error.message} />}
      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState message={query.error.message} onRetry={query.refetch} />}
      {query.isSuccess && query.data.users.length === 0 && <EmptyState title="No users" />}
      {query.isSuccess && query.data.users.length > 0 && (
        <div className="bg-white border border-gray-200 rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-gray-500">
              <tr><th className="p-3">Name</th><th className="p-3">District</th><th className="p-3">Category</th><th className="p-3">Role</th></tr>
            </thead>
            <tbody>
              {query.data.users.map((u) => (
                <tr key={u.id} className="border-t border-gray-100">
                  <td className="p-3">{u.name || "Unnamed"}<span className="block text-xs text-gray-400">{u.email}</span></td>
                  <td className="p-3">{u.district || "-"}</td>
                  <td className="p-3">{u.farmer_category ? titleCase(u.farmer_category) : "-"}</td>
                  <td className="p-3">
                    <select value={u.role} disabled={u.id === session?.user?.id || change.isPending}
                      onChange={(e) => change.mutate({ id: u.id, role: e.target.value })}
                      className="rounded-lg border border-gray-300 px-2 py-1">
                      {ROLES.map((r) => <option key={r} value={r}>{titleCase(r)}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
