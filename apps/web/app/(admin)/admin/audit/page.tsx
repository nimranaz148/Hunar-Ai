"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { formatDateTime } from "@/lib/format";
import { AdminService, API_URL, ApiError, authHeaders } from "@/lib/api";
import { Download, Filter } from "lucide-react";

interface AuditRow {
  id: number;
  created_at: string;
  actor_id: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  ip_address: string | null;
  meta: Record<string, unknown> | null;
}

export default function AuditLogViewerPage() {
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [actionFilter, setActionFilter] = useState<string>("");
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const triggerRefresh = () => setRefreshKey((k) => k + 1);

  useEffect(() => {
    let ignore = false;
    AdminService.getAuditLogsApiV1AdminAuditGet({
      action: actionFilter || undefined,
      page: 1,
      pageSize: 50,
    })
      .then((resp) => {
        if (!ignore) {
          setLogs(resp.items as unknown as AuditRow[]);
          setError(null);
          setIsLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!ignore) {
          // Never show sample rows: an audit log that may be fake is worse than none.
          setLogs([]);
          setError(
            err instanceof ApiError && err.message
              ? err.message
              : "Could not reach the server to load the audit log.",
          );
          setIsLoading(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [actionFilter, refreshKey]);

  const handleExportCSV = async () => {
    setIsExporting(true);
    setExportError(null);
    try {
      // The server builds the file; exporting what is on screen could export stale or partial rows.
      const query = actionFilter ? `?action=${encodeURIComponent(actionFilter)}` : "";
      const res = await fetch(`${API_URL}/api/v1/admin/audit/export${query}`, {
        credentials: "include",
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      setExportError("Export failed. Nothing was downloaded. Check your connection and try again.");
    } finally {
      setIsExporting(false);
    }
  };

  const columns: Column<AuditRow>[] = [
    {
      key: "created_at",
      header: "Timestamp",
      render: (log) => (
        <span className="font-mono text-xs text-[var(--color-fg-muted)]">
          {formatDateTime(log.created_at)}
        </span>
      ),
    },
    {
      key: "action",
      header: "Action",
      render: (log) => (
        <span className="font-mono text-xs font-semibold text-[var(--color-accent)] bg-[var(--color-accent-subtle)] px-2 py-0.5 rounded-[var(--radius-sm)] border border-[var(--color-accent-border)]">
          {log.action}
        </span>
      ),
    },
    {
      key: "actor_id",
      header: "Actor",
      render: (log) => (
        <span className="text-xs text-[var(--color-fg)]">
          {log.actor_id ? log.actor_id.slice(0, 8) + "..." : "System"}
        </span>
      ),
    },
    {
      key: "target",
      header: "Target",
      render: (log) => (
        <span className="text-xs text-[var(--color-fg-muted)]">
          {log.target_type ? `${log.target_type}:${log.target_id?.slice(0, 8) || ""}` : "-"}
        </span>
      ),
    },
    {
      key: "ip_address",
      header: "IP Address",
      render: (log) => (
        <span className="font-mono text-xs text-[var(--color-fg-subtle)]">
          {log.ip_address || "-"}
        </span>
      ),
    },
  ];

  return (
    <AppShell
      role="super_admin"
      userName="Super Admin"
      pageTitle="Audit Log"
      actions={
        <button
          type="button"
          disabled={isExporting}
          onClick={handleExportCSV}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-fg)] text-xs font-medium hover:bg-[var(--color-surface-hover)] transition-colors shadow-[var(--shadow-sm)] cursor-pointer"
        >
          <Download className="w-4 h-4" />
          {isExporting ? "Exporting..." : "Export CSV"}
        </button>
      }
    >
      <div className="space-y-4">
        {exportError && (
          <p role="alert" className="rounded-[var(--radius-md)] border border-[var(--color-danger)] bg-[var(--color-danger-subtle)] px-4 py-3 text-sm text-[var(--color-danger)]">
            {exportError}
          </p>
        )}
        {/* Filter bar */}
        <div className="p-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] flex items-center justify-between gap-3 shadow-[var(--shadow-sm)]">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-[var(--color-fg-subtle)]" />
            <span className="text-xs font-medium text-[var(--color-fg-muted)]">
              Filter by Action:
            </span>
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="h-9 px-3 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] text-xs text-[var(--color-fg)] outline-none"
            >
              <option value="">All Actions</option>
              <option value="auth.login.success">auth.login.success</option>
              <option value="auth.login.failed">auth.login.failed</option>
              <option value="auth.logout">auth.logout</option>
              <option value="user.created">user.created</option>
              <option value="user.suspended">user.suspended</option>
              <option value="user.role_changed">user.role_changed</option>
              <option value="auth.password.changed">auth.password.changed</option>
              <option value="settings.changed">settings.changed</option>
              <option value="kill_switch.toggled">kill_switch.toggled</option>
            </select>
          </div>
          <span className="text-xs text-[var(--color-fg-subtle)]">
            Showing {logs.length} audit entries
          </span>
        </div>

        {/* Data Table */}
        <DataTable
          columns={columns}
          data={logs}
          keyExtractor={(l) => l.id}
          isLoading={isLoading}
          error={error}
          onRetry={triggerRefresh}
          emptyTitle="No audit records"
          emptyDescription="No events match your criteria."
        />
      </div>
    </AppShell>
  );
}
