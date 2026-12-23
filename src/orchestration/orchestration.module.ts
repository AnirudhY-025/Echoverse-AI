import { Module } from '@nestjs/common';
import { AgentBusService } from './agent-bus.service';
import { OrchestratorService } from './orchestrator.service';
import { CeoAgent } from '@agents/ceo/ceo.agent';
import { StoryArchitectAgent } from '@agents/story-architect/story-architect.agent';
import { ScriptwriterAgent } from '@agents/scriptwriter/scriptwriter.agent';
import { ProductionDirectorAgent } from '@agents/production-director/production-director.agent';
import { MarketingAnalystAgent } from '@agents/marketing-analyst/marketing-analyst.agent';
import { CharacterMemoryModule } from '@character-memory/character-memory.module';
import { AnalyticsModule } from '../analytics/analytics.module';

@Module({
  imports: [CharacterMemoryModule, AnalyticsModule],
  providers: [
    AgentBusService,
    OrchestratorService,
    CeoAgent,
    StoryArchitectAgent,
    ScriptwriterAgent,
    ProductionDirectorAgent,
    MarketingAnalystAgent,
  ],
  exports: [AgentBusService, OrchestratorService],
})
export class OrchestrationModule {}
