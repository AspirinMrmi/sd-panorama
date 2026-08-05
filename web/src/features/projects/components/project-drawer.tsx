"use client";

import { LoaderCircle, RefreshCw, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Tabs as TabsPrimitive } from "radix-ui";
import {
  isUnauthenticatedActionResult,
  redirectToLogin,
} from "@/features/auth/client/redirect-to-login";
import {
  loadProjectAuditAction,
  type LoadProjectAuditAction,
} from "@/features/audit/actions";
import { AuditList } from "@/features/audit/components/audit-list";
import type { ProjectAuditView } from "@/features/audit/server/audit-queries";
import { deleteProjectAction } from "@/features/projects/delete-actions";
import { Button } from "@/components/ui/button";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { ProjectTimelineView } from "@/features/projects/server/project-queries";
import { NodeEditor } from "./node-editor";
import { ProjectForm } from "./project-form";

type Tab = "metadata" | "nodes" | "audit";

const tabs: Array<{ id: Tab; label: string }> = [
  { id: "metadata", label: "项目资料" },
  { id: "nodes", label: "节点设置" },
  { id: "audit", label: "操作记录" },
];

type Props = {
  project: ProjectTimelineView;
  members: Array<{ id: string; name: string }>;
  canEdit?: boolean;
  canDelete?: boolean;
  loadAuditAction?: LoadProjectAuditAction;
  onProjectChanged: (project: ProjectTimelineView) => void;
};

type AuditState = {
  status: "idle" | "loading" | "loaded" | "error";
  events: ProjectAuditView[];
  loadedProjectVersion: number | null;
  message?: string;
};

export function ProjectDrawer({
  project,
  members,
  canEdit = true,
  canDelete = false,
  loadAuditAction = loadProjectAuditAction,
  onProjectChanged,
}: Props) {
  const router = useRouter();
  const [auditState, setAuditState] = useState<AuditState>({
    status: "idle",
    events: [],
    loadedProjectVersion: null,
  });
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("metadata");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletePending, setDeletePending] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const auditRequestPending = useRef(false);
  const autoLoadAttemptedVersion = useRef<number | null>(null);

  const loadAudits = useCallback(async (
    targetProjectVersion: number,
    force = false,
  ) => {
    if (auditRequestPending.current) return;
    if (
      !force &&
      auditState.status === "loaded" &&
      auditState.loadedProjectVersion === targetProjectVersion
    ) {
      return;
    }

    auditRequestPending.current = true;
    setAuditState((current) => ({
      status: "loading",
      events: current.events,
      loadedProjectVersion: current.loadedProjectVersion,
    }));
    try {
      const result = await loadAuditAction(project.id);
      if (!result.ok) {
        if (isUnauthenticatedActionResult(result)) {
          redirectToLogin();
          return;
        }
        setAuditState((current) => ({
          status: "error",
          events: current.events,
          loadedProjectVersion: current.loadedProjectVersion,
          message: result.message,
        }));
        return;
      }
      setAuditState({
        status: "loaded",
        events: result.events,
        loadedProjectVersion: targetProjectVersion,
      });
    } catch {
      setAuditState((current) => ({
        status: "error",
        events: current.events,
        loadedProjectVersion: current.loadedProjectVersion,
        message: "操作记录加载失败，请重试",
      }));
    } finally {
      auditRequestPending.current = false;
    }
  }, [
    auditState.loadedProjectVersion,
    auditState.status,
    loadAuditAction,
    project.id,
  ]);

  useEffect(() => {
    if (
      !open ||
      tab !== "audit" ||
      auditState.status === "loading" ||
      auditState.loadedProjectVersion === project.version ||
      autoLoadAttemptedVersion.current === project.version
    ) {
      return;
    }

    autoLoadAttemptedVersion.current = project.version;
    void loadAudits(project.version);
  }, [
    auditState.loadedProjectVersion,
    auditState.status,
    loadAudits,
    open,
    project.version,
    tab,
  ]);

  function commitProject(nextProject: ProjectTimelineView) {
    onProjectChanged(nextProject);
    if (auditState.status === "loaded") {
      autoLoadAttemptedVersion.current = nextProject.version;
      void loadAudits(nextProject.version, true);
    }
  }

  function selectTab(value: string) {
    setTab(value as Tab);
  }

  async function confirmDelete() {
    setDeletePending(true);
    setDeleteError(null);
    try {
      const result = await deleteProjectAction({
        projectId: project.id,
        expectedVersion: project.version,
      });
      if (!result.ok) {
        setDeleteError(result.message);
        setDeletePending(false);
        return;
      }
      setDeleteDialogOpen(false);
      setOpen(false);
      router.refresh();
    } catch {
      setDeleteError("操作失败，请重试");
      setDeletePending(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          aria-label={`打开项目详情：${project.code} ${project.name}`}
          className="block max-w-full truncate text-left text-[13px] font-semibold text-foreground outline-none hover:text-brand hover:underline focus-visible:ring-2 focus-visible:ring-brand"
        >
          {project.code} {project.name}
        </button>
      </SheetTrigger>
      <SheetContent
        side="right"
        aria-label={project.name}
        className="w-[680px]! max-w-[calc(100vw-24px)]! gap-0 sm:max-w-[680px]!"
      >
        <SheetHeader className="border-b border-border px-5 py-4">
          <SheetTitle>{project.name}</SheetTitle>
          <SheetDescription>
            {project.code} · {project.customer} · 负责人 {project.owner.name}
          </SheetDescription>
        </SheetHeader>
        <TabsPrimitive.Root
          value={tab}
          onValueChange={selectTab}
          className="contents"
        >
          <TabsPrimitive.List className="flex h-10 border-b border-border px-5">
            {tabs.map((item) => {
              const tabId = `project-drawer-tab-${project.id}-${item.id}`;
              const panelId = `project-drawer-panel-${project.id}-${item.id}`;
              return (
                <TabsPrimitive.Trigger
                  key={item.id}
                  id={tabId}
                  value={item.id}
                  aria-controls={panelId}
                  className="mr-6 border-b-2 border-transparent px-0 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand data-[state=active]:border-brand data-[state=active]:text-brand"
                >
                  {item.label}
                </TabsPrimitive.Trigger>
              );
            })}
          </TabsPrimitive.List>
          <div className="min-h-0 flex-1 overflow-y-auto p-5">
            <TabsPrimitive.Content
              id={`project-drawer-panel-${project.id}-metadata`}
              value="metadata"
              aria-labelledby={`project-drawer-tab-${project.id}-metadata`}
              className="outline-none"
            >
              <ProjectForm
                project={project}
                readOnly={!canEdit}
                onSaved={(result) => {
                  commitProject({
                    ...project,
                    ...result.project,
                    version: result.projectVersion,
                  });
                }}
              />
              {canDelete ? (
                <div className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4">
                  <p className="text-xs font-semibold text-red-700">危险操作</p>
                  <p className="mt-1 text-[11px] text-red-600">
                    删除项目「{project.name}」及其全部节点、审计记录，此操作不可恢复。
                  </p>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    className="mt-3"
                    onClick={() => {
                      setDeleteError(null);
                      setDeleteDialogOpen(true);
                    }}
                  >
                    <Trash2 aria-hidden="true" />
                    删除项目
                  </Button>
                </div>
              ) : null}
            </TabsPrimitive.Content>
            <TabsPrimitive.Content
              id={`project-drawer-panel-${project.id}-nodes`}
              value="nodes"
              aria-labelledby={`project-drawer-tab-${project.id}-nodes`}
              className="outline-none"
            >
              <NodeEditor
                projectId={project.id}
                projectVersion={project.version}
                nodes={project.nodes}
                members={members}
                readOnly={!canEdit}
                onCommitted={(projectVersion, nodes) => {
                  commitProject({ ...project, version: projectVersion, nodes });
                }}
              />
            </TabsPrimitive.Content>
            <TabsPrimitive.Content
              id={`project-drawer-panel-${project.id}-audit`}
              value="audit"
              aria-labelledby={`project-drawer-tab-${project.id}-audit`}
              className="outline-none"
            >
              {auditState.status === "loading" ? (
                <div
                  role="status"
                  className="flex h-44 items-center justify-center gap-2 text-xs text-muted-foreground"
                >
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                  正在加载操作记录
                </div>
              ) : null}
              {auditState.status === "error" ? (
                <div className="mb-3 flex items-center justify-between gap-3 border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  <p role="alert">{auditState.message}</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label="重试加载操作记录"
                    onClick={() => {
                      autoLoadAttemptedVersion.current = project.version;
                      void loadAudits(project.version, true);
                    }}
                  >
                    <RefreshCw aria-hidden="true" />
                    重试
                  </Button>
                </div>
              ) : null}
              {auditState.status === "loaded" ||
              (auditState.status === "error" && auditState.events.length > 0) ? (
                <AuditList events={auditState.events} />
              ) : null}
            </TabsPrimitive.Content>
          </div>
        </TabsPrimitive.Root>
      </SheetContent>
      <AlertDialog
        open={deleteDialogOpen}
        onOpenChange={(open) => {
          if (!open && !deletePending) {
            setDeleteDialogOpen(false);
            setDeleteError(null);
          }
        }}
      >
        <AlertDialogContent className="rounded-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>彻底删除项目？</AlertDialogTitle>
            <AlertDialogDescription>
              项目「{project.name}」及其全部节点、审计记录将被永久删除，此操作不可恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError ? (
            <p role="alert" className="text-sm text-red-700">
              {deleteError}
            </p>
          ) : null}
          <AlertDialogFooter className="rounded-b-lg">
            <AlertDialogCancel disabled={deletePending}>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deletePending}
              onClick={(event) => {
                event.preventDefault();
                void confirmDelete();
              }}
            >
              {deletePending ? "正在删除" : "确认删除"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Sheet>
  );
}
