import { useLayoutEffect, useRef } from "react";
import type { UsageReading } from "../lib/api";
import PanelClose from "./PanelClose";

const timestamp = (time: number) => new Date(time).toLocaleString(undefined, {
  month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
});

type Provider = { name: string; reading?: UsageReading };

function ProviderLimits({ name, reading }: Provider) {
  return (
    <section className="pt-4">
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

export default function UsageDialog({ provider, onClose }: { provider?: Provider; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => { dialog.current?.showModal(); }, []);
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
        {provider ? (
          <>
            <ProviderLimits {...provider} />
            <p className="mt-3 text-xs leading-5 text-[var(--txt-dim)]">Limits update during chats. Alter shows the last reading until the next one.</p>
          </>
        ) : (
          <p className="mt-3 text-sm text-[var(--txt-dim)]">Usage limits are unavailable for this connection.</p>
        )}
      </div>
    </dialog>
  );
}
