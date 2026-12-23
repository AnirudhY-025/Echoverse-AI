'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { GlassPanel } from '@/components/ui/GlassPanel';
import { FilmStrip, toPhase, AgentPhase } from '@/components/FilmStrip';
import { LiveLog } from '@/components/LiveLog';
import { AgentDetailPanel } from '@/components/AgentCard';
import { watchRun } from '@/lib/socket';
import { AgentEvent, AgentType } from '@/lib/types';
import { AGENT_ORDER } from '@/lib/agents';

export default function AgentMonitorPage() {
  const params = useParams<{ runId: string }>();
  const runId = params.runId;

  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [connected, setConnected] = useState(false);
  const [selected, setSelected] = useState<AgentType | null>(null);

  useEffect(() => {
    if (!runId) return;
    setConnected(true);
    const unsubscribe = watchRun(runId, (event) => {
      setEvents((prev) => [...prev, event]);
    });
    return () => {
      unsubscribe();
      setConnected(false);
    };
  }, [runId]);

  const phases = useMemo(() => {
    const map: Partial<Record<AgentType, AgentPhase>> = {};
    for (const e of events) {
      map[e.agentType] = toPhase(e.status);
    }
    return map;
  }, [events]);

  const wrappedCount = Object.values(phases).filter((p) => p === 'done').length;

  return (
    <main className="min-h-screen px-6 py-10 sm:px-10">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-white/8 pb-6">
        <div>
          <Link href="/" className="font-mono text-[11px] uppercase tracking-widest text-ink-faint hover:text-gold">
            ← New pitch
          </Link>
          <h1 className="mt-2 font-display text-2xl font-medium text-ink">Agent Monitor</h1>
          <p className="font-mono text-[11px] text-ink-faint">Run {runId}</p>
        </div>
        <div className="flex items-center gap-4">
          {wrappedCount >= 2 && (
            <Link
              href={`/universe/${runId}`}
              className="px-4.5 py-2.5 bg-gold text-void rounded-lg text-xs font-semibold font-display hover:bg-gold/90 transition-all shadow-lg shadow-gold/5 animate-pulse"
            >
              Enter Universe Portal →
            </Link>
          )}
          <div className="flex items-center gap-2">
            <span className={`h-2 w-2 rounded-full ${connected ? 'bg-gold' : 'bg-crimson'}`} />
            <span className="font-mono text-[11px] uppercase tracking-widest text-ink-muted">
              {connected ? 'Live' : 'Disconnected'}
            </span>
          </div>
          <span className="font-mono text-[11px] text-ink-faint">
            {wrappedCount}/{AGENT_ORDER.length} agents wrapped
          </span>
        </div>
      </header>

      <section className="mb-8">
        <FilmStrip phases={phases} selected={selected} onSelect={setSelected} />
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
        <GlassPanel className="h-[480px] p-5">
          <LiveLog events={events} />
        </GlassPanel>
        <GlassPanel className="h-[480px] p-5">
          <AgentDetailPanel agent={selected} phase={selected ? phases[selected] ?? 'idle' : 'idle'} events={events} />
        </GlassPanel>
      </section>
    </main>
  );
}
