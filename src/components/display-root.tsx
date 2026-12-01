"use client";

import { useEffect } from "react";

export function DisplayRoot({ textSize, density }: { textSize: string; density: string }) {
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.text = textSize;
    root.dataset.density = density;
    return () => {
      delete root.dataset.text;
      delete root.dataset.density;
    };
  }, [textSize, density]);
  return null;
}
