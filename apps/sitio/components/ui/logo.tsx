import React from "react";
import { cn } from "@/lib/utils";

interface LogoProps {
  className?: string;
  markClassName?: string;
  wordmarkClassName?: string;
  showWordmark?: boolean;
}

/**
 * Yellow Data mark: an ascending staircase of squares (bar-chart / data motif)
 * with a rotated square as an accent, echoing the brand's existing icon.
 */
const Logo = ({ className, markClassName, wordmarkClassName, showWordmark = true }: LogoProps) => {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <svg
        viewBox="0 0 40 32"
        className={cn("h-8 w-10 text-primary", markClassName)}
        fill="currentColor"
        aria-hidden="true"
      >
        <rect x="2" y="20" width="7" height="7" rx="1.5" />
        <rect x="11" y="20" width="7" height="7" rx="1.5" />
        <rect x="11" y="11" width="7" height="7" rx="1.5" />
        <rect x="20" y="11" width="7" height="7" rx="1.5" />
        <rect x="20" y="2" width="7" height="7" rx="1.5" />
        <rect x="27.5" y="0.5" width="6" height="6" rx="1.2" transform="rotate(45 30.5 3.5)" />
      </svg>
      {showWordmark && (
        <span data-logotipo className={cn("text-lg font-bold tracking-tight text-foreground", wordmarkClassName)}>
          Yellow<span className="text-primary">Data</span>
        </span>
      )}
    </div>
  );
};

export default Logo;
