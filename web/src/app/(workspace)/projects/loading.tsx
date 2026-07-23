import { Skeleton } from "@/components/ui/skeleton";

export default function ProjectsLoading() {
  return (
    <div className="min-h-full bg-slate-100">
      <div className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-8 w-24" />
      </div>
      <div className="h-9 border-b border-slate-200 bg-slate-50" />
      <div className="grid min-w-[1180px] grid-cols-[240px_minmax(960px,1fr)] bg-white">
        <div className="border-r border-slate-200">
          <div className="h-12 border-b border-slate-200 bg-slate-50" />
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-36 border-b border-slate-200 p-4">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="mt-3 h-3 w-28" />
              <Skeleton className="mt-2 h-3 w-24" />
            </div>
          ))}
        </div>
        <div>
          <div className="h-12 border-b border-slate-200 bg-slate-50" />
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="flex h-36 items-center gap-8 border-b border-slate-200 px-10">
              {Array.from({ length: 5 }).map((__, nodeIndex) => (
                <Skeleton key={nodeIndex} className="size-7 rounded-full" />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
