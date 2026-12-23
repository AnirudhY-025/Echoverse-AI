import { Module } from '@nestjs/common';
import { AgentMonitorGateway } from './agent-monitor.gateway';
import { OrchestrationModule } from '@orchestration/orchestration.module';

@Module({
  imports: [OrchestrationModule],
  providers: [AgentMonitorGateway],
})
export class AgentMonitorModule {}
