"use client";

import { useImperativeHandle, useLayoutEffect, useRef, type Ref, type TextareaHTMLAttributes } from "react";

type Props = TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: Ref<HTMLTextAreaElement> };

/** A text field that is always as tall as its words. */
export function GrowingText({ className = "", value, ref, ...rest }: Props) {
  const field = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(ref, () => field.current as HTMLTextAreaElement);

  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    let width = 0;
    const fit = () => {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    };
    const sizes = new ResizeObserver(([entry]) => {
      if (Math.abs(entry.contentRect.width - width) < 1) return;
      width = entry.contentRect.width;
      fit();
    });
    fit();
    sizes.observe(el);
    return () => sizes.disconnect();
  }, [value]);

  return <textarea ref={field} rows={1} value={value} {...rest} className={`block w-full resize-none ${className}`} />;
}
