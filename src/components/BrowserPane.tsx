import ResizablePane from "./ResizablePane";
import { IconChevronRight, IconReload } from "./Icons";
import PanelClose from "./PanelClose";
import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

interface Shot {
  url: string;
  title: string;
  image: string;
  width: number;
  height: number;
}

const KEYS = new Set(["Enter", "Backspace", "Tab", "Escape", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Delete", "PageUp", "PageDown", "Home", "End"]);

export default function BrowserPane({ onClose }: { onClose: () => void }) {
  const [shot, setShot] = useState<Shot | null>(null);
  const [state, setState] = useState<"loading" | "live" | "off" | "error">("loading");
  const [error, setError] = useState("");
  const [actError, setActError] = useState<{ message: string; address?: string } | null>(null);
  const addressRef = useRef<HTMLInputElement>(null);
  const [address, setAddress] = useState("");
  const [editing, setEditing] = useState(false);
  const [focused, setFocused] = useState(false);
  const [starting, setStarting] = useState(false);
  const afterInput = useRef<(() => void) | null>(null);
  const actions = useRef(Promise.resolve());
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    let timer: number | undefined;
    let busy = false;
    let pending = false;
    let closed = false;
    let activeUntil = 0;

    const refresh = async () => {
      window.clearTimeout(timer);
      if (closed || document.hidden) return;
      if (busy) {
        pending = true;
        return;
      }
      busy = true;
      try {
        const s = await invoke<Shot>("pane_snapshot");
        if (closed) return;
        setShot(s);
        setState("live");
        setError("");
      } catch (e) {
        if (closed || pending) return;
        const msg = String(e);
        if (msg.includes("not_running")) setState("off");
        else {
          setState("error");
          setError(msg);
        }
      } finally {
        busy = false;
        if (!closed && !document.hidden) {
          const delay = pending ? 0 : performance.now() < activeUntil ? 100 : 1000;
          pending = false;
          timer = window.setTimeout(refresh, delay);
        }
      }
    };

    afterInput.current = () => {
      activeUntil = performance.now() + 1000;
      void refresh();
    };
    document.addEventListener("visibilitychange", refresh);
    void refresh();
    return () => {
      closed = true;
      afterInput.current = null;
      document.removeEventListener("visibilitychange", refresh);
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!editing && shot) setAddress(shot.url === "about:blank" ? "" : shot.url);
  }, [shot, editing]);

  const act = (cmd: string, args: Record<string, unknown> = {}) => {
    const pending = actions.current.then(async () => {
      try {
        await invoke(cmd, args);
        setActError(null);
      } catch (e) {
        setActError({
          message: String(e).replace(/^Error:\s*/, ""),
          address: cmd === "pane_navigate" && args.action === "open" && typeof args.url === "string" ? args.url : undefined,
        });
      }
    });
    actions.current = pending;
    return pending.then(() => {
      if (actions.current === pending) afterInput.current?.();
    });
  };

  const point = (e: { clientX: number; clientY: number }) => {
    const r = imgRef.current?.getBoundingClientRect();
    if (!r?.width || !r.height || !shot?.width || !shot.height) return null;
    return { x: ((e.clientX - r.left) / r.width) * shot.width, y: ((e.clientY - r.top) / r.height) * shot.height };
  };

  const wheel = useRef<{ x: number; y: number; dy: number } | null>(null);
  const scrolling = useRef(false);
  const scroll = async (x: number, y: number, dy: number) => {
    wheel.current = { x, y, dy: dy + (wheel.current?.dy ?? 0) };
    if (scrolling.current) return;
    scrolling.current = true;
    while (wheel.current) {
      const delta = wheel.current;
      wheel.current = null;
      await act("pane_scroll", delta);
    }
    scrolling.current = false;
  };

  const onKey = async (e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "v") {
      e.preventDefault();
      const text = await navigator.clipboard.readText().catch(() => "");
      if (text) void act("pane_type", { text });
      return;
    }
    if (e.metaKey || e.ctrlKey || (e.shiftKey && e.key === "Tab")) return;
    if (KEYS.has(e.key)) {
      e.preventDefault();
      void act("pane_key", { key: e.key });
    } else if (e.key.length === 1) {
      e.preventDefault();
      void act("pane_type", { text: e.key });
    }
  };

  const nav = "flex [&_svg]:h-4 [&_svg]:w-4 h-7 w-7 items-center justify-center rounded-md text-[var(--txt-dim)] hover:bg-[var(--panel-2)] hover:text-[var(--txt)] disabled:opacity-30";

  return (
    <ResizablePane name="browser" className="browser-pane flex flex-col border-l border-[var(--bd-soft)] bg-[var(--bg)]">
      <div className="browser-controls flex h-12 shrink-0 items-center gap-1 border-b border-[var(--bd-soft)] px-2">
        <button className={nav} disabled={state !== "live"} onClick={() => void act("pane_navigate", { action: "back" })} title="Back" aria-label="Back">
          <span className="rotate-180"><IconChevronRight /></span>
        </button>
        <button className={nav} disabled={state !== "live"} onClick={() => void act("pane_navigate", { action: "forward" })} title="Forward" aria-label="Forward">
          <IconChevronRight />
        </button>
        <button className={nav} disabled={state !== "live"} onClick={() => void act("pane_navigate", { action: "reload" })} title="Reload" aria-label="Reload">
          <IconReload />
        </button>
        <input
          ref={addressRef}
          value={address}
          disabled={state !== "live"}
          onFocus={(e) => {
            setEditing(true);
            e.target.select();
          }}
          onBlur={() => setEditing(false)}
          onChange={(e) => setAddress(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              e.currentTarget.blur();
            } else if (e.key === "Enter" && address.trim()) {
              void act("pane_navigate", { action: "open", url: address });
              (e.target as HTMLInputElement).blur();
            }
          }}
          aria-label="Browser address"
          placeholder="Search or enter address"
          className="mx-1 h-7 min-w-0 flex-1 rounded-md border border-[var(--bd)] bg-[var(--input)] px-2 text-[0.8125rem] text-[var(--txt)] focus:border-[var(--txt-faint)] focus:outline-none"
        />
        <button
          disabled={!shot || !/^https?:/.test(shot.url)}
          onClick={() => shot && void act("open_external", { url: shot.url })}
          className="h-7 rounded-md px-2 text-[0.8125rem] text-[var(--txt-dim)] hover:bg-[var(--panel-2)] hover:text-[var(--txt)] disabled:opacity-50"
          title="Open this page in your default browser. The agent keeps using its own browser."
        >
          Open in browser
        </button>
        <PanelClose onClose={onClose} label="Close browser pane" hint="Close the browser. If a chat is still running, it closes when the chat is done." />
      </div>
      <div className="relative min-h-0 flex-1 overflow-auto bg-[var(--panel)]">
        {state === "live" && shot && (
          <div
            aria-label="Interactive browser page"
            tabIndex={0}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onKeyDown={(e) => void onKey(e)}
            onWheel={(e) => {
              const p = point(e);
              if (p) void scroll(p.x, p.y, e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? shot.height : 1));
            }}
            className={`outline-none ${focused ? "ring-1 ring-inset ring-[var(--txt-faint)]" : ""}`}
          >
            <img
              ref={imgRef}
              src={`data:image/jpeg;base64,${shot.image}`}
              alt={shot.title || "Agent browser"}
              draggable={false}
              onClick={(e) => {
                e.currentTarget.parentElement?.focus({ preventScroll: true });
                const p = point(e);
                if (p) void act("pane_click", p);
              }}
              className="block w-full cursor-default select-none"
            />
          </div>
        )}
        {state === "loading" && <p className="p-6 text-center text-sm text-[var(--txt-faint)]">Connecting to the agent browser…</p>}
        {state === "off" && (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
            <p className="text-sm text-[var(--txt)]">The agent browser is not running</p>
            <p className="max-w-xs text-sm text-[var(--txt-faint)]">Start browsing here, or ask Alter to open a site in chat.</p>
            <button
              disabled={starting}
              onClick={async () => {
                setStarting(true);
                await act("agent_browser_open", { embedded: true });
                setStarting(false);
              }}
              className="rounded-lg border border-[var(--bd)] bg-[var(--panel)] px-3 py-1.5 text-sm text-[var(--txt)] hover:bg-[var(--panel-2)] disabled:opacity-40"
            >
              {starting ? "Starting…" : "Start browser"}
            </button>
          </div>
        )}
        {state === "error" && <p className="p-6 text-center text-sm text-red-400">{error}</p>}
      </div>
      <p className={`shrink-0 border-t border-[var(--bd-soft)] px-3 py-1.5 text-xs ${actError ? "text-red-400" : "text-[var(--txt-faint)]"}`}>
        {actError?.message || (state === "live" ? "Click the page to type or scroll. Shift + Tab returns to the toolbar." : "Live view of the agent browser.")}
        {actError?.address && state === "live" && (
          <button
            className="ml-2 text-[var(--txt)] underline"
            onClick={() => {
              addressRef.current?.focus();
              setAddress(actError.address!);
              setActError(null);
            }}
          >
            Edit address
          </button>
        )}
      </p>
    </ResizablePane>
  );
}
