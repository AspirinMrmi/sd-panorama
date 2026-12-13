import { cn } from "@/lib/utils";
import { getAvatarSrc } from "../avatar-catalog";

const sizeClasses = {
  sm: "size-7 text-[11px]",
  md: "size-9 text-xs",
  lg: "size-14 text-lg",
} as const;

export function UserAvatar({
  name,
  avatar,
  size = "sm",
  className,
}: {
  name?: string | null;
  avatar?: string | null;
  size?: keyof typeof sizeClasses;
  className?: string;
}) {
  const displayName = name ?? "当前用户";
  const initial = name?.slice(0, 1) ?? "我";
  const src = getAvatarSrc(avatar);

  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden rounded-full bg-brand-muted font-bold text-brand",
        sizeClasses[size],
        className,
      )}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={displayName}
          className="size-full object-cover"
        />
      ) : (
        initial
      )}
    </span>
  );
}
