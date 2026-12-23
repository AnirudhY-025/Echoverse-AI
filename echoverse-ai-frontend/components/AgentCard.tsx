'use client';

import { AGENT_META } from '@/lib/agents';
import { AgentEvent, AgentType } from '@/lib/types';
import { AgentPhase } from './FilmStrip';

interface AgentDetailPanelProps {
  agent: AgentType | null;
  phase: AgentPhase;
  events: AgentEvent[];
}

const phaseCopy: Record<AgentPhase, { label: string; tone: string }> = {
  idle: { label: 'Not started yet', tone: 'text-ink-faint' },
  active: { label: 'Currently rolling', tone: 'text-violet' },
  done: { label: 'Wrapped — work approved downstream', tone: 'text-gold' },
  failed: { label: 'Hit an issue', tone: 'text-crimson' },
};

export function AgentDetailPanel({ agent, phase, events }: AgentDetailPanelProps) {
  if (!agent) {
    return (
      <div className="flex h-full flex-col items-center justify-center text-center">
        <p className="font-mono text-xs text-ink-faint">Select a frame on the filmstrip to inspect that agent.</p>
      </div>
    );
  }

  const meta = AGENT_META[agent];
  const own = events.filter((e) => e.agentType === agent);

  return (
    <div className="flex h-full flex-col">
      <span className="font-mono text-[10px] uppercase tracking-widest text-ink-faint">{meta.department}</span>
      <h3 className="mt-1 font-display text-lg font-medium text-ink">{meta.label}</h3>
      <p className={`mt-1 font-mono text-xs ${phaseCopy[phase].tone}`}>{phaseCopy[phase].label}</p>

      <div className="mt-4 flex-1 space-y-2 overflow-y-auto border-t border-white/8 pt-4">
        {own.length === 0 && <p className="font-mono text-xs text-ink-faint">No activity logged yet.</p>}
        {own.map((e, i) => (
          <div key={i} className="text-[13px] leading-snug text-ink-muted">
            <span className="mr-2 font-mono text-[10px] text-ink-faint">
              {new Date(e.timestamp).toLocaleTimeString([], { hour12: false })}
            </span>
            {e.message ?? e.status}
          </div>
        ))}
      </div>
    </div>
  );
}
