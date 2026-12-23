import { AgentType } from './types';

export interface AgentMeta {
  label: string;
  department: string;
  order: number;
  accent: 'gold' | 'violet';
}

// Order matches the actual pipeline sequence in OrchestratorService —
// this is what lets the filmstrip render agents left-to-right in the
// order they really run, not an arbitrary list.
export const AGENT_META: Record<AgentType, AgentMeta> = {
  CEO: { label: 'Entertainment CEO', department: 'Greenlight & Review', order: 0, accent: 'gold' },
  STORY_ARCHITECT: { label: 'Story Architect', department: 'World & Arc', order: 1, accent: 'violet' },
  CHARACTER_ARCHITECT: { label: 'Character Architect', department: 'Casting', order: 2, accent: 'violet' },
  DIALOGUE: { label: 'Dialogue Agent', department: 'Screenplay', order: 3, accent: 'violet' },
  VOICE_DIRECTOR: { label: 'Voice Director', department: 'Performance', order: 4, accent: 'violet' },
  MUSIC_DIRECTOR: { label: 'Music Director', department: 'Score', order: 5, accent: 'violet' },
  SOUND_DESIGN: { label: 'Sound Design', department: 'Foley & Ambience', order: 6, accent: 'violet' },
  TRAILER_GENERATOR: { label: 'Trailer Generator', department: 'Marketing', order: 7, accent: 'violet' },
  STORY_GENOME: { label: 'Story Genome', department: 'Analysis', order: 8, accent: 'violet' },
  AUDIENCE_SIMULATOR: { label: 'Audience Simulator', department: 'Test Screening', order: 9, accent: 'violet' },
};

export const AGENT_ORDER: AgentType[] = (Object.keys(AGENT_META) as AgentType[]).sort(
  (a, b) => AGENT_META[a].order - AGENT_META[b].order,
);
