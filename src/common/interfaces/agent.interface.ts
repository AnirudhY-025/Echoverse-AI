import { AgentType, AgentMessageKind } from '@common/enums/agent-type.enum';

/**
 * Everything an agent needs to do its job, plus everything it needs to
 * know about the universe it's working inside of (for continuity).
 */
export interface AgentJobContext {
  universeId: string;
  storyId?: string;
  /** Free-form working memory the orchestrator threads through the pipeline
   *  — each agent reads what upstream agents produced and writes its own
   *  output back in under its own key. */
  blackboard: Record<string, unknown>;
}

export interface AgentResult<TOutput = unknown> {
  agentType: AgentType;
  output: TOutput;
  /** Agent's own confidence / self-assessment, used by the CEO agent to
   *  decide whether to approve, request a critique pass, or reject. */
  confidence: number; // 0..1
  notes?: string;
}

/**
 * Emitted on every state change so the Agent Monitor (WebSocket gateway)
 * can stream it straight to the frontend without polling the DB.
 */
export interface AgentEvent {
  runId: string;
  agentType: AgentType;
  status: 'started' | 'progress' | 'completed' | 'failed';
  kind?: AgentMessageKind;
  message?: string;
  progressPct?: number;
  timestamp: string;
}

/**
 * Contract every concrete agent (CeoAgent, StoryArchitectAgent, ...) implements.
 * Kept deliberately small — orchestration, retries, and persistence all live
 * in OrchestratorService, not in the agents themselves.
 */
export interface IAgent<TOutput = unknown> {
  readonly type: AgentType;
  run(context: AgentJobContext): Promise<AgentResult<TOutput>>;
}
