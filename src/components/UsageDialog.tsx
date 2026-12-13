import { useLayoutEffect, useRef } from "react";
import type { UsageReading } from "../lib/api";
import type { Conversation } from "../lib/store";
import PanelClose from "./PanelClose";

const timestamp = (time: number) => new Date(time).toLocaleString(undefined, {
  month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
});
const money = (n: number) => `$${n.toFixed(n < 1 ? 4 : 2)}`;

function ProviderLimits({ name, reading }: { name: string; reading?: UsageReading }) {
  return (
    <section className="border-b border-[var(--bd-soft)] py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="text-sm font-medium">{name}</h3>
        <span className="text-xs text-[var(--txt-dim)]">{reading ? `Read ${timestamp(reading.readAt)}` : "No reading yet"}</span>
      </div>
      {reading && (
        <dl className="mt-2 space-y-2 text-[0.8125rem]">
          {(["session", "weekly"] as const).map(key => {
            const limit = reading[key];
            return (
              <div key={key} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <dt className="text-[var(--txt-dim)]">{key === "session" ? "5 hours" : "Weekly"}</dt>
                <dd className="text-right tabular-nums">
                  {limit ? `${limit.percent}% used` : "No reading yet"}
                  {limit?.resetsAt && (
                    <span className="text-[var(--txt-dim)]"> · {limit.resetsAt <= Date.now() ? "Reset time passed" : `Resets ${timestamp(limit.resetsAt)}`}</span>
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      )}
    </section>
  );
}

export default function UsageDialog({ claude, codex, chats, active, onClose }: {
  claude?: UsageReading;
  codex?: UsageReading;
  chats: Conversation[];
  active?: Conversation | null;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => { dialog.current?.showModal(); }, []);
  const priced = chats.filter(c => c.costUsd != null);
  const total = priced.reduce((sum, c) => sum + (c.costUsd ?? 0), 0);
  return (
    <dialog
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-labelledby="usage-title"
      onKeyDown={e => e.stopPropagation()}
      onClose={onClose}
      onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}
      className="m-auto max-h-[88vh] w-[28rem] max-w-[92vw] overflow-y-auto rounded-2xl border border-[var(--bd)] bg-[var(--modal)] p-0 text-[var(--txt)] shadow-2xl backdrop:bg-black/50"
    >
      <div className="p-5">
        <div className="flex items-center justify-between">
          <h2 id="usage-title" className="font-semibold">Usage</h2>
          <PanelClose label="Close usage" onClose={() => dialog.current?.close()} />
        </div>
        <p className="mt-1 text-xs leading-5 text-[var(--txt-dim)]">Limits update when the providers report them during chats. Readings clear when Alter restarts.</p>
        <ProviderLimits name="Claude Code" reading={claude} />
        <ProviderLimits name="Codex" reading={codex} />
        <div className="mt-4 space-y-1 text-[0.8125rem] text-[var(--txt-dim)] empty:mt-0">
          {active?.lastTokens != null && <p>This chat · {active.lastTokens.toLocaleString()} context tokens</p>}
          {priced.length > 0 && (
            <>
              <p className="font-medium text-[var(--txt)]">API-equivalent cost · {money(total)} across {priced.length} Claude Code {priced.length === 1 ? "chat" : "chats"}</p>
              {active?.costUsd != null && <p>This chat · {money(active.costUsd)}</p>}
              <p className="text-xs">Claude Code estimates this at API prices. Subscription billing differs.</p>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
