'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PromptForm } from '@/components/PromptForm';
import { FilmStrip } from '@/components/FilmStrip';
import { getStories } from '@/lib/api';

export default function StoryStudioPage() {
  const [stories, setStories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadStoriesList();
  }, []);

  const loadStoriesList = async () => {
    try {
      const list = await getStories();
      setStories(list);
    } catch (err) {
      console.error('Failed to load active universes:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="relative flex min-h-screen flex-col items-center px-6 py-16 sm:py-24">
      {/* Decorative ambient background glows */}
      <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-gold/5 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-10 right-1/4 w-[600px] h-[600px] bg-violet/5 rounded-full blur-[140px] pointer-events-none" />

      <div className="flex flex-col items-center text-center relative z-10">
        <span className="font-mono text-xs uppercase tracking-[0.4em] text-gold animate-pulse">EchoVerse — Living Story Universe</span>
        <h1 className="mt-5 max-w-3xl font-display text-4xl font-medium leading-[1.1] text-ink sm:text-6xl">
          Stories should never end. <br />
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-gold via-violet to-gold">They should become worlds.</span>
        </h1>
        <p className="mt-6 max-w-xl text-balance text-base text-ink-muted sm:text-lg">
          Pocket FM Evolution: Pitch a premise. Our multi-agent studio builds a persistent universe with location maps, branching timeline trees, relationships, and characters who remember you forever.
        </p>
      </div>

      <div className="mt-12 w-full relative z-10">
        <div className="mx-auto flex justify-center">
          <PromptForm />
        </div>
      </div>

      {/* Active Living Universes Gallery */}
      <section className="mt-20 w-full max-w-5xl relative z-10">
        <div className="mb-6 flex items-center justify-between border-b border-white/5 pb-4">
          <div>
            <h2 className="font-display text-lg font-medium text-ink">Active Living Universes</h2>
            <p className="text-xs text-ink-muted mt-1">Jump directly into persistent, interactive franchises created by the community</p>
          </div>
          <span className="font-mono text-[11px] text-ink-faint">
            {stories.length} universe(s) online
          </span>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[1, 2].map((i) => (
              <div key={i} className="glass h-40 rounded-xl animate-pulse p-5 flex flex-col justify-between">
                <div className="h-4 w-1/3 bg-white/10 rounded" />
                <div className="h-6 w-3/4 bg-white/10 rounded" />
                <div className="h-8 w-full bg-white/10 rounded" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {stories.map((story) => (
              <div
                key={story.id}
                className="glass rounded-xl p-5 border border-white/8 hover:border-gold/30 transition-all duration-300 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase text-violet tracking-widest">
                      {story.universe?.genre || 'Sci-Fi'}
                    </span>
                    <span className="text-[9px] font-mono text-ink-faint">
                      {new Date(story.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <h3 className="font-display font-medium text-base mt-2 text-ink line-clamp-1">
                    {story.title}
                  </h3>
                  <p className="text-xs text-ink-muted mt-2 line-clamp-2 leading-relaxed">
                    "{story.universe?.originPrompt}"
                  </p>
                </div>

                <div className="mt-6 flex gap-3">
                  <Link
                    href={`/universe/${story.id}`}
                    className="flex-1 py-2 bg-gold/15 hover:bg-gold/25 border border-gold/30 rounded-lg text-xs font-semibold text-gold text-center transition-all"
                  >
                    Enter Universe Portal
                  </Link>
                  <Link
                    href={`/monitor/${story.id}`}
                    className="px-4 py-2 bg-white/3 hover:bg-white/6 border border-white/10 rounded-lg text-xs font-semibold text-ink-muted text-center transition-all"
                  >
                    View Agent Log
                  </Link>
                </div>
              </div>
            ))}

            {stories.length === 0 && (
              <div className="col-span-2 text-center py-10 glass rounded-xl border border-white/5">
                <svg className="w-12 h-12 text-ink-faint mx-auto" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                </svg>
                <p className="font-mono text-xs text-ink-faint mt-4">
                  No active universes created yet. Pitch a story premise above to build the first one!
                </p>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Production line footer */}
      <section className="mt-24 w-full max-w-5xl relative z-10 border-t border-white/5 pt-12">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-sm font-medium tracking-wide text-ink-muted">Behind the Scenes: Collaborative AI Studio</h2>
          <span className="font-mono text-[11px] text-ink-faint">10 agents running live</span>
        </div>
        <FilmStrip phases={{}} />
      </section>
    </main>
  );
}
