/**
 * Skeleton loading state global saat transisi antar halaman utama.
 */
import React from "react";

export default function MobileLoading() {
  return (
    <div
      className="min-h-screen max-w-md mx-auto bg-light-surface px-gutter-lg py-gutter-lg flex flex-col gap-gutter-lg animate-pulse"
      aria-busy="true"
    >
      <div className="flex items-center justify-between">
        <div className="h-7 w-40 rounded-lg bg-light-surface-container-high" />
        <div className="w-10 h-10 rounded-full bg-light-surface-container" />
      </div>

      <div className="h-28 rounded-md bg-light-surface-variant border border-light-outline-variant" />

      <div className="grid grid-cols-2 gap-gutter-md">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-52 rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col justify-between"
          >
            <div className="h-24 rounded-lg bg-light-surface-container-low" />
            <div className="h-4 w-3/4 rounded bg-light-surface-container-high" />
            <div className="h-4 w-1/2 rounded bg-light-surface-container" />
          </div>
        ))}
      </div>
    </div>
  );
}
