"use client";

import { useState } from "react";
import { Save } from "lucide-react";
import { toast } from "sonner";
import {
  isUnauthenticatedActionResult,
  redirectToLogin,
} from "@/features/auth/client/redirect-to-login";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  updateProjectMetadataAction,
  type UpdateProjectMetadataAction,
} from "@/features/projects/manage-actions";
import { projectMetadataSchema } from "@/features/projects/schemas";

type ProjectMetadata = {
  id: string;
  version: number;
  code: string;
  name: string;
  customer: string;
  description: string;
};

type Props = {
  project: ProjectMetadata;
  action?: UpdateProjectMetadataAction;
  readOnly?: boolean;
  onSaved: (
    result: {
      projectVersion: number;
      project: Omit<ProjectMetadata, "id" | "version">;
    },
  ) => void;
};

export function ProjectForm({
  project,
  action = updateProjectMetadataAction,
  readOnly = false,
  onSaved,
}: Props) {
  const [values, setValues] = useState({
    code: project.code,
    name: project.name,
    customer: project.customer,
    description: project.description,
  });
  const [pending, setPending] = useState(false);
  const [validationMessage, setValidationMessage] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (readOnly) return;
    const parsed = projectMetadataSchema.safeParse(values);
    if (!parsed.success) {
      setValidationMessage("请完整填写项目编号、名称和客户");
      return;
    }

    setPending(true);
    setValidationMessage("");
    try {
      const response = await action({
        projectId: project.id,
        expectedVersion: project.version,
        ...parsed.data,
      });
      if (!response.ok) {
        if (isUnauthenticatedActionResult(response)) {
          redirectToLogin();
          return;
        }
        toast.error(response.message);
        return;
      }
      onSaved(response.result);
      toast.success("项目资料已保存");
    } catch {
      toast.error("操作失败，请重试");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor={`${project.id}-code`}>项目编号</Label>
          <Input
            id={`${project.id}-code`}
            value={values.code}
            maxLength={50}
            disabled={readOnly}
            onChange={(event) =>
              setValues((current) => ({ ...current, code: event.target.value }))
            }
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${project.id}-name`}>项目名称</Label>
          <Input
            id={`${project.id}-name`}
            value={values.name}
            maxLength={120}
            disabled={readOnly}
            onChange={(event) =>
              setValues((current) => ({ ...current, name: event.target.value }))
            }
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${project.id}-customer`}>客户</Label>
        <Input
          id={`${project.id}-customer`}
          value={values.customer}
          maxLength={120}
          disabled={readOnly}
          onChange={(event) =>
            setValues((current) => ({ ...current, customer: event.target.value }))
          }
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${project.id}-description`}>项目说明</Label>
        <Textarea
          id={`${project.id}-description`}
          value={values.description}
          maxLength={1000}
          rows={5}
          disabled={readOnly}
          onChange={(event) =>
            setValues((current) => ({
              ...current,
              description: event.target.value,
            }))
          }
          className="w-full resize-y rounded-md px-3 py-2 text-sm"
        />
      </div>
      {validationMessage && (
        <p role="alert" className="text-xs text-red-600">
          {validationMessage}
        </p>
      )}
      <div className="flex items-center justify-end border-t border-border pt-4">
        {readOnly ? (
          <p className="text-xs text-muted-foreground">仅可查看，无编辑权限</p>
        ) : (
          <Button type="submit" disabled={pending} className="rounded-md">
            <Save aria-hidden="true" />
            {pending ? "保存中" : "保存项目资料"}
          </Button>
        )}
      </div>
    </form>
  );
}
