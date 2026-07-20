import React from "react";

export interface LogoMarkProps extends React.SVGProps<SVGSVGElement> {
  size?: number;
}

/**
 * SafariCharge V2 Logo Mark (dual overlapping squircle loops: Ink + Moss Green).
 */
export function LogoMark({ size = 28, className = "", ...props }: LogoMarkProps) {
  return (
    <svg
      className={`logo-mark ${className}`}
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      {...props}
    >
      <g transform="translate(50, 50)">
        {/* Ink Loop */}
        <rect
          x="-30"
          y="-17"
          width="60"
          height="34"
          rx="17"
          ry="17"
          transform="rotate(-35)"
          fill="none"
          stroke="var(--ink, #13241F)"
          strokeWidth="7.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Moss Green Loop */}
        <rect
          x="-30"
          y="-17"
          width="60"
          height="34"
          rx="17"
          ry="17"
          transform="rotate(35)"
          fill="none"
          stroke="var(--moss, #275D4A)"
          strokeWidth="7.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

/**
 * Legacy Mark helper rendering SVG logo
 */
export function Mark() {
  return <LogoMark size={28} className="mark" />;
}
