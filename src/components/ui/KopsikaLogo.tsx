/**
 * Komponen logo vektor SVG resmi Kopsika UNSIKA dengan tema warna Warm Gold.
 */
import React from "react";

export function KopsikaLogo({
  sizeClass = "w-9 h-9",
  svgClass = "w-6 h-6",
}: {
  sizeClass?: string;
  svgClass?: string;
}) {
  return (
    <div
      className={`${sizeClass} rounded-lg bg-light-primary-container border border-light-primary flex items-center justify-center shrink-0`}
    >
      <svg
        viewBox="0 0 48 48"
        className={`${svgClass} text-light-on-primary-container`}
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M24 4L40 12V24C40 34 33 41.5 24 44C15 41.5 8 34 8 24V12L24 4Z"
          stroke="currentColor"
          strokeWidth="3"
          fill="#FEBB30"
        />
        <path
          d="M17 20V28C17 31.3 20.1 34 24 34C27.9 34 31 31.3 31 28V20"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}
