'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Button } from './ui/Button';
import { createStory } from '@/lib/api';

const SAMPLE_PROMPTS = [
  'A retired astronaut discovers an alien civilization beneath the ocean.',
  'A memory thief in 1920s Shanghai falls for the one mind she cannot read.',
  'The last librarian on Earth guards a book that rewrites reality when read aloud.',
];

export function PromptForm() {
  const router = useRouter();
  const [prompt, setPrompt] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (prompt.trim().length < 10) {
      setError('Give the CEO agent a bit more to work with (10+ characters).');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const result = await createStory(prompt.trim());
      if (!result.approved) {
        setError(result.error ?? 'The CEO agent passed on this pitch — try rephrasing the premise.');
        setSubmitting(false);
        return;
      }
      router.push(`/monitor/${result.runId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong reaching the studio.');
      setSubmitting(false);
    }
  }

  return (
    <motion.form
      onSubmit={handleSubmit}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.15, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
      className="glass w-full max-w-2xl rounded-2xl p-6 shadow-glass sm:p-8"
    >
      <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-4">
        <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-faint">Scene 01 · Take 01</span>
        <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-gold">Pitch the premise</span>
      </div>

      <label htmlFor="prompt" className="sr-only">
        Your story premise
      </label>
      <textarea
        id="prompt"
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        rows={3}
        placeholder="A retired astronaut discovers an alien civilization beneath the ocean."
        className="w-full resize-none rounded-xl border border-white/10 bg-void/60 p-4 font-body text-base text-ink placeholder:text-ink-faint focus:border-gold/50"
      />

      <div className="mt-3 flex flex-wrap gap-2">
        {SAMPLE_PROMPTS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setPrompt(s)}
            className="rounded-full border border-white/10 px-3 py-1 font-mono text-[11px] text-ink-muted transition-colors hover:border-gold/40 hover:text-gold"
          >
            {s.length > 40 ? `${s.slice(0, 40)}…` : s}
          </button>
        ))}
      </div>

      {error && <p className="mt-3 font-mono text-xs text-crimson">{error}</p>}

      <div className="mt-6 flex items-center justify-between">
        <p className="max-w-xs text-xs text-ink-faint">
          The CEO, Story Architect, Character Architect, and Dialogue agents run live — watch them work on the next screen.
        </p>
        <Button type="submit" disabled={submitting}>
          {submitting ? 'Rolling…' : 'Action'}
        </Button>
      </div>
    </motion.form>
  );
}
