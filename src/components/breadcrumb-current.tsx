"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

const BreadcrumbCtx = createContext<{
  title: string | null;
  setTitle: (title: string | null) => void;
}>({ title: null, setTitle: () => {} });

export function BreadcrumbProvider({ children }: { children: ReactNode }) {
  const [title, setTitleState] = useState<string | null>(null);
  const setTitle = useCallback((value: string | null) => {
    setTitleState(value);
  }, []);
  const value = useMemo(() => ({ title, setTitle }), [title, setTitle]);
  return <BreadcrumbCtx.Provider value={value}>{children}</BreadcrumbCtx.Provider>;
}

export function useBreadcrumbTitle() {
  return useContext(BreadcrumbCtx).title;
}

/** Registers the current page title as the third breadcrumb (detail files). */
export function BreadcrumbCurrent({ title }: { title: string }) {
  const { setTitle } = useContext(BreadcrumbCtx);
  useEffect(() => {
    setTitle(title);
    return () => setTitle(null);
  }, [title, setTitle]);
  return null;
}
