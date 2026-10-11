import React from "react";

export interface LogoMarkProps extends React.SVGProps<SVGSVGElement> {
  size?: number;
}

/**
 * StimaPulse S monogram with an integrated energy pulse.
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
      <path
        d="M74 18H43C15 18 14 53 35 53L44 42L69 61C89 77 73 82 60 82H24"
        stroke={props.stroke ?? "var(--moss, #275D4A)"}
        strokeWidth="14"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Legacy Mark helper rendering SVG logo
 */
export function Mark() {
  return <LogoMark size={28} className="mark" />;
}
