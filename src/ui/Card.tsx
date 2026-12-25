import type { HTMLAttributes } from "react";

/** The only card style: white, one hairline, 12 px corners. */
export function Card({ className = "", ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div {...rest} className={`card ${className}`} />;
}
