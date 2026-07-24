"use client";

import { useState } from "react";
import { toast } from "sonner";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { updateNodeAction } from "@/features/timeline/actions";
import type { NodeStatus } from "@/features/timeline/domain/types";
import type { UpdateNodeResult } from "@/features/timeline/server/update-node";
import { StatusIcon } from "./status-icon";

type Props = {
  projectId: string;
  projectVersion: number;
  nodeId: string;
  value: NodeStatus;
  showIcon?: boolean;
  readOnly?: boolean;
  onLocalValueChange?: (status: NodeStatus) => void;
  onCommitted: (result: UpdateNodeResult) => void;
};

const statusOptions: Array<{ value: NodeStatus; label: string }> = [
  { value: "NOT_STARTED", label: "未开始" },
  { value: "IN_PROGRESS", label: "进行中" },
  { value: "BLOCKED", label: "阻塞" },
  { value: "COMPLETED", label: "已完成" },
];

const statusLabels = Object.fromEntries(
  statusOptions.map((option) => [option.value, option.label]),
) as Record<NodeStatus, string>;

export function NodeStatusSelect({
  projectId,
  projectVersion,
  nodeId,
  value,
  showIcon = true,
  readOnly = false,
  onLocalValueChange,
  onCommitted,
}: Props) {
  const [statusOverride, setStatusOverride] = useState<{
    status: NodeStatus;
    sourceValue: NodeStatus;
  } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [reopenStatus, setReopenStatus] = useState<NodeStatus | null>(null);
  const status =
    statusOverride?.sourceValue === value ? statusOverride.status : value;

  async function commit(nextStatus: NodeStatus) {
    const previousStatus = status;
    setStatusOverride({ status: nextStatus, sourceValue: value });
    onLocalValueChange?.(nextStatus);
    setIsSaving(true);

    try {
      const response = await updateNodeAction({
        projectId,
        nodeId,
        expectedVersion: projectVersion,
        status: nextStatus,
      });

      if (!response.ok) {
        if (isUnauthenticatedActionResult(response)) {
          redirectToLogin();
          return;
        }
        setStatusOverride({ status: previousStatus, sourceValue: value });
        onLocalValueChange?.(previousStatus);
        toast.error(response.message);
        return;
      }

      const committedNode = response.result.changedNodes.find(
        (node) => node.id === nodeId,
      );
      setStatusOverride({
        status: committedNode?.status ?? nextStatus,
        sourceValue: value,
      });
      onLocalValueChange?.(committedNode?.status ?? nextStatus);
      onCommitted(response.result);
    } catch {
      setStatusOverride({ status: previousStatus, sourceValue: value });
      onLocalValueChange?.(previousStatus);
      toast.error("保存失败，请重试");
    } finally {
      setIsSaving(false);
    }
  }

  function selectStatus(nextValue: string) {
    const nextStatus = nextValue as NodeStatus;
    if (status === "COMPLETED" && nextStatus !== "COMPLETED") {
      setReopenStatus(nextStatus);
      return;
    }

    void commit(nextStatus);
  }

  return (
    <>
      <Select
        value={status}
        onValueChange={selectStatus}
        disabled={isSaving || readOnly}
      >
        <SelectTrigger
          size="sm"
          className="min-w-28 rounded-md"
          aria-label={`节点状态：${statusLabels[status]}`}
        >
          <SelectValue>
            <span className="flex items-center gap-2">
              {showIcon ? (
                <span
                  data-testid="node-status-icon"
                  data-status={status}
                  className="scale-75"
                >
                  <StatusIcon status={status} />
                </span>
              ) : null}
              {statusLabels[status]}
            </span>
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {statusOptions.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <AlertDialog
        open={reopenStatus !== null}
        onOpenChange={(open) => {
          if (!open) setReopenStatus(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>撤销节点完成状态？</AlertDialogTitle>
            <AlertDialogDescription>
              撤销后将清除该节点的实际完成时间。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const nextStatus = reopenStatus;
                setReopenStatus(null);
                if (nextStatus) void commit(nextStatus);
              }}
            >
              确认撤销完成
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
