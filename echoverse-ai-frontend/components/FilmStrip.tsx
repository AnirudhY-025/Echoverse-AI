'use client';

import { clsx } from 'clsx';
import { motion } from 'framer-motion';
import { AGENT_ORDER, AGENT_META } from '@/lib/agents';
import { AgentType, AgentEventStatus } from '@/lib/types';

export type AgentPhase = 'idle' | 'active' | 'done' | 'failed';

interface FilmStripProps {
  phases: Partial<Record<AgentType, AgentPhase>>;
  onSelect?: (agent: AgentType) => void;
  selected?: AgentType | null;
}

const phaseRing: Record<AgentPhase, string> = {
  idle: 'border-white/10 text-ink-faint',
  active: 'border-violet text-violet animate-pulse-ring',
  done: 'border-gold text-gold',
  failed: 'border-crimson text-crimson',
};

export function FilmStrip({ phases, onSelect, selected }: FilmStripProps) {
  return (
    <div className="relative w-full overflow-x-auto pb-2">
      <div className="sprocket-rail rounded-t-md" aria-hidden="true" />
      <div className="film-frame flex min-w-max gap-3 border-y border-white/5 bg-void-soft/60 px-4 py-5">
        {AGENT_ORDER.map((agent, i) => {
          const phase = phases[agent] ?? 'idle';
          const meta = AGENT_META[agent];
          return (
            <motion.button
              key={agent}
              onClick={() => onSelect?.(agent)}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04 }}
              className={clsx(
                'group flex w-[132px] shrink-0 flex-col items-start gap-2 rounded-lg border bg-void-raised/80 p-3 text-left transition-colors',
                phaseRing[phase],
                selected === agent && 'ring-2 ring-gold/60',
              )}
              aria-pressed={selected === agent}
            >
              <span className="font-mono text-[10px] uppercase tracking-widest text-ink-faint">
                Frame {String(i + 1).padStart(2, '0')}
              </span>
              <span className="font-display text-sm font-medium leading-tight text-ink">{meta.label}</span>
              <span className="text-[11px] text-ink-muted">{meta.department}</span>
              <PhaseTag phase={phase} />
            </motion.button>
          );
        })}
      </div>
      <div className="sprocket-rail rounded-b-md" aria-hidden="true" />
    </div>
  );
}

function PhaseTag({ phase }: { phase: AgentPhase }) {
  const label = { idle: 'Standing by', active: 'Rolling', done: 'Wrapped', failed: 'Cut — issue' }[phase];
  return <span className="font-mono text-[10px] uppercase tracking-wider">{label}</span>;
}

/** Maps a raw agent-event status into the coarser phase FilmStrip renders. */
export function toPhase(status: AgentEventStatus): AgentPhase {
  if (status === 'started' || status === 'progress') return 'active';
  if (status === 'completed') return 'done';
  if (status === 'failed') return 'failed';
  return 'idle';
}
