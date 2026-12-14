import { useState, type PointerEvent } from "react";
import { startColumnDrag } from "./columnDrag";

export function useSideWidth(key: string, initial: number, min: number, max: number) {
  const [width, setWidth] = useState(() => {
    const saved = Number(localStorage.getItem(key));
    return saved >= min && saved <= max ? saved : initial;
  });
  const at = (x: number) => Math.min(max, Math.max(min, window.innerWidth - x));
  const startDrag = (e: PointerEvent<HTMLElement>) =>
    startColumnDrag(e, x => setWidth(at(x)), x => localStorage.setItem(key, String(at(x))));
  return { width, startDrag };
}
