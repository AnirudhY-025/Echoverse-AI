'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { AGENT_META } from '@/lib/agents';
import { AgentEvent, AgentMessageKind } from '@/lib/types';

const kindLabel: Record<AgentMessageKind, string> = {
  PROPOSAL: 'PROPOSES',
  CRITIQUE: 'CRITIQUES',
  REVISION: 'REVISES',
  APPROVAL: 'APPROVES',
  REJECTION: 'REJECTS',
  LOG: 'NOTES',
};

const kindColor: Record<AgentMessageKind, string> = {
  PROPOSAL: 'text-violet',
  CRITIQUE: 'text-crimson',
  REVISION: 'text-violet',
  APPROVAL: 'text-gold',
  REJECTION: 'text-crimson',
  LOG: 'text-ink-muted',
};

interface LiveLogProps {
  events: AgentEvent[];
}

export function LiveLog({ events }: LiveLogProps) {
  const withMessages = events.filter((e) => e.message);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-white/8 pb-3">
        <h3 className="font-display text-sm font-medium tracking-wide text-ink">Call Sheet — Live Notes</h3>
        <span className="font-mono text-[10px] uppercase tracking-widest text-ink-faint">{withMessages.length} entries</span>
      </div>

      <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto pr-1">
        {withMessages.length === 0 && (
          <p className="pt-10 text-center font-mono text-xs text-ink-faint">Waiting for the first agent to speak up…</p>
        )}
        <AnimatePresence initial={false}>
          {withMessages.map((e, i) => (
            <motion.div
              key={`${e.runId}-${i}-${e.timestamp}`}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0 }}
              className="rounded-lg border border-white/6 bg-void-raised/60 px-3 py-2.5"
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-display text-xs font-medium text-ink">{AGENT_META[e.agentType].label}</span>
                <span className="font-mono text-[10px] text-ink-faint">
                  {new Date(e.timestamp).toLocaleTimeString([], { hour12: false })}
                </span>
              </div>
              {e.kind && (
                <span className={`font-mono text-[10px] uppercase tracking-widest ${kindColor[e.kind]}`}>
                  {kindLabel[e.kind]}
                </span>
              )}
              <p className="mt-1 text-[13px] leading-snug text-ink-muted">{e.message}</p>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
