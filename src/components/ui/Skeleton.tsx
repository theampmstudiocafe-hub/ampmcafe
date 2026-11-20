import React from "react";

export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`rounded-studio-md bg-studio-linen-dark/80 animate-pulse ${className}`}
    />
  );
}

export function ScheduleSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading schedule">
      <div className="flex gap-2 overflow-hidden pb-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <Skeleton key={n} className="h-[68px] min-w-[92px] rounded-studio-md shrink-0" />
        ))}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            className="bg-white rounded-studio-lg border border-studio-linen-border p-5 space-y-4 min-h-[228px]"
          >
            <div className="flex items-start justify-between">
              <div className="space-y-2 w-2/3">
                <Skeleton className="h-5 w-24 rounded-full" />
                <Skeleton className="h-6 w-44" />
              </div>
              <Skeleton className="h-6 w-20 rounded-full" />
            </div>
            <Skeleton className="h-9 w-full" />
            <div className="grid grid-cols-2 gap-2">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-4 w-28" />
            </div>
            <Skeleton className="h-11 w-full rounded-studio-md" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function MenuSkeleton() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" aria-busy="true" aria-label="Loading menu">
      {[1, 2, 3, 4, 5, 6].map((n) => (
        <div
          key={n}
          className="bg-white rounded-studio-lg overflow-hidden border border-studio-linen-border flex flex-col"
        >
          <Skeleton className="h-52 w-full rounded-none" />
          <div className="p-5 space-y-3">
            <div className="flex justify-between gap-3">
              <Skeleton className="h-6 w-40" />
              <Skeleton className="h-6 w-14" />
            </div>
            <Skeleton className="h-10 w-full" />
            <div className="flex gap-2">
              <Skeleton className="h-5 w-16 rounded-full" />
              <Skeleton className="h-5 w-20 rounded-full" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
