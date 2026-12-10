import { useEffect, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";

export function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : ((JSON.parse(raw) as T) ?? fallback);
  } catch {
    return fallback;
  }
}

/**
 * useState backed by localStorage. Starts from `fallback` on both server and first client render
 * (so hydration matches), then loads the stored value after mount and persists every change.
 * The third value is false until the stored value has been read.
 */
export function useStoredState<T>(
  key: string,
  fallback: T,
): [T, Dispatch<SetStateAction<T>>, boolean] {
  const initial = useRef(fallback);
  const [value, setValue] = useState<T>(fallback);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    setValue(readJson<T>(key, initial.current));
    setLoaded(true);
  }, [key]);
  useEffect(() => {
    if (loaded) localStorage.setItem(key, JSON.stringify(value));
  }, [key, value, loaded]);
  return [value, setValue, loaded];
}
