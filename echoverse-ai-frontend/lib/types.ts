export type AgentType =
  | 'CEO'
  | 'STORY_ARCHITECT'
  | 'CHARACTER_ARCHITECT'
  | 'DIALOGUE'
  | 'VOICE_DIRECTOR'
  | 'MUSIC_DIRECTOR'
  | 'SOUND_DESIGN'
  | 'TRAILER_GENERATOR'
  | 'STORY_GENOME'
  | 'AUDIENCE_SIMULATOR';

export type AgentMessageKind = 'PROPOSAL' | 'CRITIQUE' | 'REVISION' | 'APPROVAL' | 'REJECTION' | 'LOG';

export type AgentEventStatus = 'started' | 'progress' | 'completed' | 'failed';

export interface AgentEvent {
  runId: string;
  agentType: AgentType;
  status: AgentEventStatus;
  kind?: AgentMessageKind;
  message?: string;
  progressPct?: number;
  timestamp: string;
}

export interface StoryCreationResponse {
  runId: string;
  universeId: string;
  storyId: string;
  approved: boolean;
  error?: string;
  blackboard?: Record<string, unknown>;
}
