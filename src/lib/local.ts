// Device-local state (works signed out and offline): lesson progress,
// library bookmarks and reading position.
import { useCallback, useEffect, useState } from "react";

function read<T>(key: string, fallback: T): T {
  try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
}

export function useLocal<T>(key: string, fallback: T): [T, (v: T | ((p: T) => T)) => void] {
  const [val, setVal] = useState<T>(() => read(key, fallback));
  useEffect(() => {
    const on = (e: StorageEvent) => { if (e.key === key) setVal(read(key, fallback)); };
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const set = useCallback((v: T | ((p: T) => T)) => {
    setVal((prev) => {
      const next = typeof v === "function" ? (v as (p: T) => T)(prev) : v;
      try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* quota */ }
      return next;
    });
  }, [key]);
  return [val, set];
}

export interface Bookmark { work: string; section: string; n: number; label: string; text: string; at: number }
export const useLessonsDone = () => useLocal<string[]>("stoic.lessonsDone", []);
export const useBookmarks = () => useLocal<Bookmark[]>("stoic.bookmarks", []);
export const useLastRead = () => useLocal<Record<string, string>>("stoic.lastRead", {});
