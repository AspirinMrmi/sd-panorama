"use client";

import { LoaderCircle, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import {
  isUnauthenticatedActionResult,
  redirectToLogin,
} from "@/features/auth/client/redirect-to-login";
import {
  createProjectAction,
  type CreateProjectAction,
} from "@/features/projects/actions";
import { createProjectSchema } from "@/features/projects/schemas";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { TemplateOption } from "@/features/projects/server/project-queries";

type ProjectField = "code" | "name" | "customer" | "description" | "templateId";
type FieldErrors = Partial<Record<ProjectField, string>>;

const requiredMessages: Partial<Record<ProjectField, string>> = {
  code: "请输入项目编号",
  name: "请输入项目名称",
  customer: "请输入客户名称",
  templateId: "请选择节点模板",
};

const fallbackMessages: Record<ProjectField, string> = {
  code: "项目编号不能超过 50 个字符",
  name: "项目名称不能超过 120 个字符",
  customer: "客户名称不能超过 120 个字符",
  description: "项目描述不能超过 1000 个字符",
  templateId: "请选择有效的节点模板",
};

export type NewProjectDialogProps = {
  templates: TemplateOption[];
  action?: CreateProjectAction;
};

function validate(formData: FormData): FieldErrors {
  const templateId = formData.get("templateId");
  const parsed = createProjectSchema.safeParse({
    code: formData.get("code"),
    name: formData.get("name"),
    customer: formData.get("customer"),
    description: formData.get("description"),
    templateId: templateId === "" ? null : templateId,
  });

  if (parsed.success) return {};

  return parsed.error.issues.reduce<FieldErrors>((errors, issue) => {
    const field = issue.path[0];
    if (typeof field !== "string" || !(field in fallbackMessages) || errors[field as ProjectField]) {
      return errors;
    }

    const projectField = field as ProjectField;
    const value = formData.get(projectField);
    errors[projectField] =
      (value == null || (typeof value === "string" && value.trim() === "")) &&
      requiredMessages[projectField]
        ? requiredMessages[projectField]
        : fallbackMessages[projectField];
    return errors;
  }, {});
}

export function NewProjectDialog({
  templates,
  action = createProjectAction,
}: NewProjectDialogProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string>();
  const [templateId, setTemplateId] = useState("");

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen) {
      setErrors({});
      setMessage(undefined);
      setTemplateId("");
      formRef.current?.reset();
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const nextErrors = validate(formData);
    setErrors(nextErrors);
    setMessage(undefined);

    if (Object.keys(nextErrors).length > 0) return;

    setPending(true);
    try {
      const result = await action(undefined, formData);
      if (!result.ok) {
        if (isUnauthenticatedActionResult(result)) {
          redirectToLogin();
          return;
        }
        setMessage(result.message);
        return;
      }

      handleOpenChange(false);
      router.push(`/projects?open=${encodeURIComponent(result.projectId)}`);
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button>
          <Plus data-icon="inline-start" />
          新建项目
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>新建项目</DialogTitle>
          <DialogDescription className="sr-only">
            创建项目并选择需要复制的节点模板
          </DialogDescription>
        </DialogHeader>

        <form ref={formRef} className="grid gap-4" noValidate onSubmit={handleSubmit}>
          <div className="grid gap-1.5">
            <Label htmlFor="new-project-code">项目编号</Label>
            <Input
              id="new-project-code"
              name="code"
              maxLength={50}
              aria-invalid={Boolean(errors.code)}
              aria-describedby={errors.code ? "new-project-code-error" : undefined}
            />
            {errors.code && (
              <p id="new-project-code-error" className="text-xs text-destructive">
                {errors.code}
              </p>
            )}
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="new-project-name">项目名称</Label>
            <Input
              id="new-project-name"
              name="name"
              maxLength={120}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? "new-project-name-error" : undefined}
            />
            {errors.name && (
              <p id="new-project-name-error" className="text-xs text-destructive">
                {errors.name}
              </p>
            )}
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="new-project-customer">客户</Label>
            <Input
              id="new-project-customer"
              name="customer"
              maxLength={120}
              aria-invalid={Boolean(errors.customer)}
              aria-describedby={errors.customer ? "new-project-customer-error" : undefined}
            />
            {errors.customer && (
              <p id="new-project-customer-error" className="text-xs text-destructive">
                {errors.customer}
              </p>
            )}
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="new-project-description">项目描述</Label>
            <Textarea
              id="new-project-description"
              name="description"
              maxLength={1000}
              rows={3}
              aria-invalid={Boolean(errors.description)}
              aria-describedby={
                errors.description ? "new-project-description-error" : undefined
              }
              className="w-full resize-y rounded-lg px-2.5 py-2 text-sm placeholder:text-muted-foreground"
            />
            {errors.description && (
              <p id="new-project-description-error" className="text-xs text-destructive">
                {errors.description}
              </p>
            )}
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="new-project-template">节点模板</Label>
            <Select value={templateId} onValueChange={setTemplateId}>
              <SelectTrigger
                type="button"
                id="new-project-template"
                aria-invalid={Boolean(errors.templateId)}
                aria-describedby={
                  errors.templateId ? "new-project-template-error" : undefined
                }
                className="h-8 w-full"
              >
                <SelectValue placeholder="请选择节点模板" />
              </SelectTrigger>
              <SelectContent>
                {(() => {
                  const forkTemplates = templates.filter(
                    (template) => template.visibility === "PRIVATE",
                  );
                  const libraryTemplates = templates.filter(
                    (template) => template.visibility !== "PRIVATE",
                  );
                  const libraryNames = new Set(
                    libraryTemplates.map((template) => template.name),
                  );
                  const formatForkLabel = (template: TemplateOption) =>
                    libraryNames.has(template.name)
                      ? `${template.name}（我的 Fork）`
                      : template.name;

                  if (forkTemplates.length > 0 && libraryTemplates.length > 0) {
                    return (
                      <>
                        <SelectGroup>
                          <SelectLabel>我的 Fork 模板</SelectLabel>
                          {forkTemplates.map((template) => (
                            <SelectItem key={template.id} value={template.id}>
                              {formatForkLabel(template)}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                        <SelectGroup>
                          <SelectLabel>模板库</SelectLabel>
                          {libraryTemplates.map((template) => (
                            <SelectItem key={template.id} value={template.id}>
                              {template.name}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </>
                    );
                  }

                  return templates.map((template) => (
                    <SelectItem key={template.id} value={template.id}>
                      {template.name}
                    </SelectItem>
                  ));
                })()}
              </SelectContent>
            </Select>
            <input type="hidden" name="templateId" value={templateId} />
            {errors.templateId && (
              <p id="new-project-template-error" className="text-xs text-destructive">
                {errors.templateId}
              </p>
            )}
          </div>

          {message && (
            <p role="alert" className="text-sm text-destructive">
              {message}
            </p>
          )}

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={pending}>
                取消
              </Button>
            </DialogClose>
            <Button type="submit" disabled={pending}>
              {pending && <LoaderCircle className="animate-spin" data-icon="inline-start" />}
              创建项目
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
