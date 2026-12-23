import { OnModuleInit } from '@nestjs/common';
import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { AgentBusService } from '@orchestration/agent-bus.service';
import { AgentEvent } from '@common/interfaces/agent.interface';
import { PrismaService } from '@common/prisma.service';

/**
 * Powers the "Agent Monitor" page: every running agent, its current
 * task, progress, and the live agent-to-agent conversation log. Clients
 * join a room per runId (one production run = one Agent Monitor view)
 * so multiple concurrent productions don't cross-talk.
 */
@WebSocketGateway({
  cors: { origin: process.env.WEB_ORIGIN ?? 'http://localhost:3000' },
  namespace: '/agent-monitor',
})
export class AgentMonitorGateway implements OnModuleInit {
  @WebSocketServer()
  server: Server;

  constructor(
    private readonly bus: AgentBusService,
    private readonly prisma: PrismaService,
  ) {}

  onModuleInit() {
    this.bus.onEvent((event: AgentEvent) => {
      this.server.to(event.runId).emit('agent-event', event);
    });
  }

  @SubscribeMessage('subscribe')
  async handleSubscribe(@MessageBody() runId: string, @ConnectedSocket() client: Socket) {
    client.join(runId);
    client.emit('subscribed', { runId });

    // Retrieve and stream the full execution history for this run to support refresh/reconnect
    try {
      const runs = await this.prisma.agentRun.findMany({
        where: { storyId: runId },
        include: { messages: { orderBy: { createdAt: 'asc' } } },
        orderBy: { createdAt: 'asc' },
      });

      for (const run of runs) {
        // Emit start state
        client.emit('agent-event', {
          runId,
          agentType: run.agentType,
          status: 'started',
          timestamp: run.startedAt?.toISOString() ?? run.createdAt.toISOString(),
        });

        // Emit all progress logs & dialogue proposals
        for (const msg of run.messages) {
          client.emit('agent-event', {
            runId,
            agentType: run.agentType,
            status: 'progress',
            kind: msg.kind,
            message: msg.content,
            timestamp: msg.createdAt.toISOString(),
          });
        }

        // Emit completion / failure state
        if (run.status === 'COMPLETED') {
          client.emit('agent-event', {
            runId,
            agentType: run.agentType,
            status: 'completed',
            timestamp: run.finishedAt?.toISOString() ?? new Date().toISOString(),
          });
        } else if (run.status === 'FAILED') {
          client.emit('agent-event', {
            runId,
            agentType: run.agentType,
            status: 'failed',
            message: run.error ?? undefined,
            timestamp: run.finishedAt?.toISOString() ?? new Date().toISOString(),
          });
        }
      }
    } catch (err) {
      console.error('Failed to stream historical agent runs to client:', err);
    }
  }

  @SubscribeMessage('unsubscribe')
  handleUnsubscribe(@MessageBody() runId: string, @ConnectedSocket() client: Socket) {
    client.leave(runId);
  }
}
