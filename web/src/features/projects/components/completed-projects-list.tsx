"use client";

import { RotateCcw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  isUnauthenticatedActionResult,
  redirectToLogin,
} from "@/features/auth/client/redirect-to-login";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";
import { restoreProjectAction } from "@/features/projects/complete-actions";
import { deleteProjectAction } from "@/features/projects/delete-actions";
import type { CompletedProjectView } from "@/features/projects/server/completed-project-queries";
import { ProjectDrawer } from "@/features/projects/components/project-drawer";

function formatCompletedAt(value: string) {
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function CompletedProjectsList({
  projects,
  canRestore,
  canDelete,
  members,
}: {
  projects: CompletedProjectView[];
  canRestore: boolean;
  canDelete: boolean;
  members: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const [hiddenProjectIds, setHiddenProjectIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [restoreTarget, setRestoreTarget] = useState<CompletedProjectView | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] = useState<CompletedProjectView | null>(
    null,
  );
  const [pending, setPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const visibleProjects = projects.filter(
    (project) => !hiddenProjectIds.has(project.id),
  );

  async function confirmRestore() {
    if (!restoreTarget || pending) return;
    setPending(true);
    setErrorMessage(null);

    try {
      const response = await restoreProjectAction({
        projectId: restoreTarget.id,
        expectedVersion: restoreTarget.version,
      });
      if (!response.ok) {
        if (isUnauthenticatedActionResult(response)) {
          redirectToLogin();
          return;
        }
        setErrorMessage(response.message);
        return;
      }

      const restoredProjectId = restoreTarget.id;
      setHiddenProjectIds((current) => {
        const next = new Set(current);
        next.add(restoredProjectId);
        return next;
      });
      setRestoreTarget(null);
      router.refresh();
    } catch {
      setErrorMessage("操作失败，请重试");
    } finally {
      setPending(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || pending) return;
    setPending(true);
    setErrorMessage(null);

    try {
      const response = await deleteProjectAction({
        projectId: deleteTarget.id,
        expectedVersion: deleteTarget.version,
      });
      if (!response.ok) {
        if (isUnauthenticatedActionResult(response)) {
          redirectToLogin();
          return;
        }
        setErrorMessage(response.message);
        return;
      }

      const deletedProjectId = deleteTarget.id;
      setHiddenProjectIds((current) => {
        const next = new Set(current);
        next.add(deletedProjectId);
        return next;
      });
      setDeleteTarget(null);
      router.refresh();
    } catch {
      setErrorMessage("操作失败，请重试");
    } finally {
      setPending(false);
    }
  }

  if (visibleProjects.length === 0) {
    return (
      <EmptyState
        className="min-h-72 border-t border-border bg-surface-2"
        title="暂无已完成项目"
      />
    );
  }

  return (
    <>
      <div className="overflow-x-auto border-y border-border bg-surface-2">
        <table className="w-full min-w-[900px] table-fixed text-left">
          <thead className="bg-muted text-xs font-medium text-muted-foreground">
            <tr className="h-10 border-b border-border">
              <th className="w-[34%] px-5 font-medium">项目名称</th>
              <th className="w-[24%] px-4 font-medium">客户</th>
              <th className="w-[18%] px-4 font-medium">负责人</th>
              <th className="w-[16%] px-4 font-medium">完成日期</th>
              {canRestore || canDelete ? (
                <th className="w-[132px] px-4 text-right font-medium">操作</th>
              ) : null}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {visibleProjects.map((project) => (
              <tr key={project.id} className="h-14 text-sm text-foreground">
                <td className="px-5">
                  <ProjectDrawer
                    project={project}
                    members={members}
                    canEdit={false}
                    onProjectChanged={() => {}}
                  />
                </td>
                <td className="truncate px-4">{project.customer}</td>
                <td className="truncate px-4">{project.owner.name}</td>
                <td className="px-4 tabular-nums">
                  {formatCompletedAt(project.completedAt)}
                </td>
                {canRestore || canDelete ? (
                  <td className="px-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      {canRestore ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setErrorMessage(null);
                            setRestoreTarget(project);
                          }}
                        >
                          <RotateCcw className="size-3.5" aria-hidden="true" />
                          恢复为进行中
                        </Button>
                      ) : null}
                      {canDelete ? (
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={() => {
                            setErrorMessage(null);
                            setDeleteTarget(project);
                          }}
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                          删除
                        </Button>
                      ) : null}
                    </div>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <AlertDialog
        open={restoreTarget !== null}
        onOpenChange={(open) => {
          if (!open && !pending) {
            setRestoreTarget(null);
            setErrorMessage(null);
          }
        }}
      >
        <AlertDialogContent className="rounded-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>恢复项目？</AlertDialogTitle>
            <AlertDialogDescription>
              项目将重新回到团队在行项目中。
            </AlertDialogDescription>
          </AlertDialogHeader>
          {errorMessage ? (
            <p role="alert" className="text-sm text-red-700">
              {errorMessage}
            </p>
          ) : null}
          <AlertDialogFooter className="rounded-b-lg">
            <AlertDialogCancel disabled={pending}>取消</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={(event) => {
                event.preventDefault();
                void confirmRestore();
              }}
            >
              {pending ? "正在恢复" : "确认恢复"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !pending) {
            setDeleteTarget(null);
            setErrorMessage(null);
          }
        }}
      >
        <AlertDialogContent className="rounded-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>彻底删除项目？</AlertDialogTitle>
            <AlertDialogDescription>
              项目「{deleteTarget?.name}」及其全部节点、审计记录将被永久删除，此操作不可恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          {errorMessage ? (
            <p role="alert" className="text-sm text-red-700">
              {errorMessage}
            </p>
          ) : null}
          <AlertDialogFooter className="rounded-b-lg">
            <AlertDialogCancel disabled={pending}>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={pending}
              onClick={(event) => {
                event.preventDefault();
                void confirmDelete();
              }}
            >
              {pending ? "正在删除" : "确认删除"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
