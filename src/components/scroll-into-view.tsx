"use client";

import { useEffect, useRef } from "react";

/** 1.2.2a: brings its parent section into view once shown (the presence list sits below the cards on a phone). */
export function ScrollIntoView() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const target = ref.current?.parentElement;
    if (!target) return;
    const frame = requestAnimationFrame(() => target.scrollIntoView({ block: "start" }));
    return () => cancelAnimationFrame(frame);
  }, []);
  return <span ref={ref} hidden />;
}
