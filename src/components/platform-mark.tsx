"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { Mark } from "./mark";

/** Replaceable platform logo file (EX-00). Absent file: the built-in mark stays. */
export const PLATFORM_LOGO_SRC = "/brand/logo-plateforme.png";

export function PlatformMark({ className }: { className?: string }) {
  const ref = useRef<HTMLImageElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const img = ref.current;
    if (img?.complete && img.naturalWidth > 0) setReady(true);
  }, []);
  return (
    <>
      <img
        ref={ref}
        src={PLATFORM_LOGO_SRC}
        alt=""
        onLoad={() => setReady(true)}
        onError={() => setReady(false)}
        className={cn("shrink-0 rounded-md bg-white object-contain", className, ready ? "" : "hidden")}
      />
      {ready ? null : <Mark className={className} />}
    </>
  );
}
