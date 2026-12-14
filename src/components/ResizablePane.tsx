import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

export default function ResizablePane({ name, className, children }: {
  name: string; className: string; children: ReactNode;
}) {
  const key = "alter.paneWidth." + name;
  const pane = useRef<HTMLElement>(null);
  const drag = useRef<{ x: number; width: number }>();
  const [preferred, setPreferred] = useState(() => Number(localStorage.getItem(key)) || 0);
  const [available, setAvailable] = useState(window.innerWidth);
  useLayoutEffect(() => {
    const panel = pane.current!;
    const main = panel.parentElement!.querySelector("main")!;
    const measure = () => setAvailable(Math.round(panel.getBoundingClientRect().right - main.getBoundingClientRect().left));
    const observer = new ResizeObserver(measure);
    observer.observe(main);
    observer.observe(panel);
    measure();
    return () => observer.disconnect();
  }, []);
  const min = Math.min(300, Math.floor(available * 0.45));
  const max = Math.max(min, available - 340);
  const clamp = (n: number) => Math.max(min, Math.min(max, Math.round(n)));
  const width = clamp(preferred || available * 0.5);
  const save = (value: number) => {
    setPreferred(value);
    if (value) localStorage.setItem(key, String(value));
    else localStorage.removeItem(key);
  };

  return (
    <aside ref={pane} className={`relative shrink-0 ${className}`} style={{ width }}>
      <div
        role="separator" aria-orientation="vertical" aria-label={`Resize ${name}`}
        aria-valuenow={width} aria-valuemin={min} aria-valuemax={max} aria-valuetext={`${width} pixels`}
        tabIndex={0} title="Drag to resize. Double-click to reset."
        className="group absolute inset-y-0 -left-1.5 z-20 flex w-3 cursor-col-resize touch-none select-none items-center justify-center focus-visible:outline-none"
        onPointerDown={e => {
          if (e.button !== 0 || !e.isPrimary) return;
          drag.current = { x: e.clientX, width };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={e => {
          if (drag.current && e.currentTarget.hasPointerCapture(e.pointerId))
            setPreferred(clamp(drag.current.width + drag.current.x - e.clientX));
        }}
        onPointerUp={e => {
          if (drag.current && drag.current.x !== e.clientX) save(clamp(drag.current.width + drag.current.x - e.clientX));
          drag.current = undefined;
        }}
        onLostPointerCapture={() => { drag.current = undefined; }}
        onDoubleClick={() => save(0)}
        onKeyDown={e => {
          const delta = e.shiftKey ? 48 : 16;
          if (e.key === "ArrowLeft") save(clamp(width + delta));
          else if (e.key === "ArrowRight") save(clamp(width - delta));
          else if (e.key === "Home") save(min);
          else if (e.key === "End") save(max);
          else if (e.key === "Enter") save(0);
          else return;
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        <span className="h-10 w-1 rounded-full bg-[var(--bd)] group-hover:bg-indigo-400 group-focus-visible:bg-indigo-400 group-active:bg-indigo-400" />
      </div>
      {children}
    </aside>
  );
}
