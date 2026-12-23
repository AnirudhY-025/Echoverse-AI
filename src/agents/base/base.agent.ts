import { AgentType } from '@common/enums/agent-type.enum';
import { AgentJobContext, AgentResult, IAgent } from '@common/interfaces/agent.interface';
import { AgentBusService } from '@orchestration/agent-bus.service';

/**
 * Every concrete agent (CeoAgent, StoryArchitectAgent, DialogueAgent, ...)
 * extends this. It standardizes the "started -> progress -> completed/failed"
 * event lifecycle so the Agent Monitor page gets a consistent feed no
 * matter which agent is running, and gives subclasses a `say()` helper
 * for the inter-agent conversation log.
 */
export abstract class BaseAgent<TOutput = unknown> implements IAgent<TOutput> {
  abstract readonly type: AgentType;

  constructor(protected readonly bus: AgentBusService) {}

  async run(context: AgentJobContext): Promise<AgentResult<TOutput>> {
    const runId = (context.blackboard.__runId as string) ?? 'unknown-run';

    this.bus.publish({
      runId,
      agentType: this.type,
      status: 'started',
      timestamp: new Date().toISOString(),
    });

    try {
      const result = await this.execute(context);

      this.bus.publish({
        runId,
        agentType: this.type,
        status: 'completed',
        timestamp: new Date().toISOString(),
      });

      return result;
    } catch (err) {
      this.bus.publish({
        runId,
        agentType: this.type,
        status: 'failed',
        message: err instanceof Error ? err.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      });
      throw err;
    }
  }

  /** Subclasses implement their actual work here. */
  protected abstract execute(context: AgentJobContext): Promise<AgentResult<TOutput>>;

  /** Announce a proposal/critique/etc. to the shared agent conversation log. */
  protected say(
    runId: string,
    kind: Parameters<AgentBusService['message']>[0]['kind'],
    message: string,
    customType?: AgentType,
  ): void {
    this.bus.message({ runId, agentType: customType ?? this.type, kind, message });
  }
}
