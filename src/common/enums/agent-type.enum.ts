// Mirrors prisma/schema.prisma `AgentType` — kept as a plain TS enum too
// so agent classes don't need to import the generated Prisma client just
// to reference their own identity.
export enum AgentType {
  CEO = 'CEO',
  STORY_ARCHITECT = 'STORY_ARCHITECT',
  CHARACTER_ARCHITECT = 'CHARACTER_ARCHITECT',
  DIALOGUE = 'DIALOGUE',
  VOICE_DIRECTOR = 'VOICE_DIRECTOR',
  MUSIC_DIRECTOR = 'MUSIC_DIRECTOR',
  SOUND_DESIGN = 'SOUND_DESIGN',
  TRAILER_GENERATOR = 'TRAILER_GENERATOR',
  STORY_GENOME = 'STORY_GENOME',
  AUDIENCE_SIMULATOR = 'AUDIENCE_SIMULATOR',
}

export enum AgentMessageKind {
  PROPOSAL = 'PROPOSAL',
  CRITIQUE = 'CRITIQUE',
  REVISION = 'REVISION',
  APPROVAL = 'APPROVAL',
  REJECTION = 'REJECTION',
  LOG = 'LOG',
}

export enum AgentRunStatus {
  QUEUED = 'QUEUED',
  RUNNING = 'RUNNING',
  WAITING_ON_DEPENDENCY = 'WAITING_ON_DEPENDENCY',
  CRITIQUING = 'CRITIQUING',
  REVISING = 'REVISING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}
