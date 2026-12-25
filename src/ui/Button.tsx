"use client";

import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";
import { SquareFill } from "./SquareFill";

interface Look {
  variant?: "primary" | "ink" | "secondary" | "quiet";
  size?: "m" | "l";
  children: ReactNode;
}

type AsButton = Look & ButtonHTMLAttributes<HTMLButtonElement> & { href?: undefined };
type AsLink = Look & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { href: string; prefetch?: boolean };

export function Button(props: AsButton | AsLink) {
  const variant = props.variant ?? "primary";
  const size = props.size ?? "l";
  const className = `btn btn-${variant} pixel-btn press ${props.className ?? ""}`;
  const content = (
    <>
      <SquareFill />
      <span className="inline-flex items-center justify-center gap-2">{props.children}</span>
    </>
  );

  if (props.href !== undefined) {
    const { variant: _v, size: _s, children: _c, className: _n, href, ...rest } = props;
    return (
      <Link {...rest} href={href} className={className} data-size={size}>
        {content}
      </Link>
    );
  }
  const { variant: _v, size: _s, children: _c, className: _n, href: _h, ...rest } = props;
  return (
    <button type="button" {...rest} className={className} data-size={size}>
      {content}
    </button>
  );
}

/** Any other button: the same pixel shape and hover, with its own layout. */
export function PixelButton({ className = "", children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...rest} className={`pixel-btn press ${className}`}>
      <SquareFill />
      {children}
    </button>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  children: ReactNode;
}

export function IconButton({ label, children, className = "", ...rest }: IconButtonProps) {
  return (
    <PixelButton aria-label={label} title={label} {...rest} className={`icon-btn ${className}`}>
      {children}
    </PixelButton>
  );
}
