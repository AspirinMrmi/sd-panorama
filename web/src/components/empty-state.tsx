import { cn } from "@/lib/utils";

/**
 * 页面级空状态：插画 + 标题 + 可选描述 + 可选操作。
 * 用于列表/页面"无数据"时的占位展示。
 */
export function EmptyState({
  title,
  description,
  children,
  className,
  illustrationSrc = "/illustrations/no-data.svg",
  illustrationClassName,
}: {
  title: string;
  description?: string;
  children?: React.ReactNode;
  className?: string;
  illustrationSrc?: string;
  illustrationClassName?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-1 flex-col items-center justify-center px-6 py-10 text-center",
        className,
      )}
    >
      <img
        src={illustrationSrc}
        alt=""
        aria-hidden="true"
        className={cn(
          "mb-6 h-40 w-40 select-none dark:brightness-[0.72] dark:contrast-[0.88]",
          illustrationClassName,
        )}
      />
      <p className="mb-2 text-sm font-medium text-muted-foreground">{title}</p>
      {description ? (
        <p className="mb-4 max-w-sm text-xs text-muted-foreground">{description}</p>
      ) : null}
      {children ? <div className="mt-2">{children}</div> : null}
    </div>
  );
}
