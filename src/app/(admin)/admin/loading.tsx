/**
 * Skeleton loading state otomatis Next.js untuk seluruh halaman di bawah /admin/*.
 */
import React from "react";

export default function AdminLoading() {
  return (
    <div className="flex flex-col gap-gutter-xl animate-pulse" aria-busy="true">
      <div className="flex items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-2">
          <div className="h-8 w-64 rounded-lg bg-light-surface-container-high" />
          <div className="h-4 w-96 max-w-full rounded bg-light-surface-container" />
        </div>
        <div className="h-9 w-36 rounded-lg bg-light-surface-container-high" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-28 rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col justify-between"
          >
            <div className="h-3.5 w-28 rounded bg-light-surface-container" />
            <div className="h-6 w-32 rounded bg-light-surface-container-high" />
            <div className="h-3 w-24 rounded bg-light-surface-container-low" />
          </div>
        ))}
      </div>

      <div className="h-64 rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col justify-between">
        <div className="h-5 w-48 rounded bg-light-surface-container-high" />
        <div className="h-40 w-full rounded-lg bg-light-surface-container-low" />
      </div>
    </div>
  );
}
