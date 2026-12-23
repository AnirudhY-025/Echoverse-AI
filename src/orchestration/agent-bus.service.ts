import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AgentType, AgentMessageKind } from '@common/enums/agent-type.enum';
import { AgentEvent } from '@common/interfaces/agent.interface';
import { PrismaService } from '@common/prisma.service';

export const AGENT_EVENT = 'agent.event';

@Injectable()
export class AgentBusService {
  constructor(
    private readonly emitter: EventEmitter2,
    private readonly prisma: PrismaService,
  ) {}

  publish(event: AgentEvent): void {
    this.emitter.emit(AGENT_EVENT, event);

    // Persist to database asynchronously
    this.persistEvent(event).catch((err) => {
      console.error('Failed to persist agent event to database:', err);
    });
  }

  onEvent(handler: (event: AgentEvent) => void): void {
    this.emitter.on(AGENT_EVENT, handler);
  }

  message(params: {
    runId: string;
    agentType: AgentType;
    kind: AgentMessageKind;
    message: string;
  }): void {
    this.publish({
      runId: params.runId,
      agentType: params.agentType,
      status: 'progress',
      kind: params.kind,
      message: params.message,
      timestamp: new Date().toISOString(),
    });
  }

  private async persistEvent(event: AgentEvent): Promise<void> {
    const { runId, agentType, status, kind, message } = event;

    if (!runId || runId === 'unknown-run' || !agentType) return;

    // Map starting/progressing statuses
    const statusMap: Record<string, 'RUNNING' | 'COMPLETED' | 'FAILED'> = {
      started: 'RUNNING',
      progress: 'RUNNING',
      completed: 'COMPLETED',
      failed: 'FAILED',
    };

    const runStatus = statusMap[status] ?? 'RUNNING';

    // Find the AgentRun record for this story run (storyId = runId) and agentType
    let agentRun = await this.prisma.agentRun.findFirst({
      where: { storyId: runId, agentType: agentType as any },
    });

    if (!agentRun) {
      // Create new AgentRun
      agentRun = await this.prisma.agentRun.create({
        data: {
          storyId: runId,
          agentType: agentType as any,
          status: runStatus,
          input: {},
          startedAt: status === 'started' ? new Date() : null,
          finishedAt: (status === 'completed' || status === 'failed') ? new Date() : null,
          error: status === 'failed' ? message : null,
        },
      });
    } else {
      // Update existing AgentRun
      agentRun = await this.prisma.agentRun.update({
        where: { id: agentRun.id },
        data: {
          status: runStatus,
          finishedAt: (status === 'completed' || status === 'failed') ? new Date() : agentRun.finishedAt,
          error: status === 'failed' ? message : agentRun.error,
        },
      });
    }

    // Save message logs if any
    if (message) {
      await this.prisma.agentMessage.create({
        data: {
          runId: agentRun.id,
          fromAgent: agentType as any,
          kind: (kind ?? 'LOG') as any,
          content: message,
        },
      });
    }
  }
}
