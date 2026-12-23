import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import appConfig, { openaiConfig, redisConfig } from '@config/app.config';
import { PrismaModule } from '@common/prisma.module';
import { AgentRuntimeModule } from '@agents/base/agent-runtime.module';
import { OrchestrationModule } from '@orchestration/orchestration.module';
import { StoryModule } from './story/story.module';
import { AgentMonitorModule } from './agent-monitor/agent-monitor.module';
import { CharacterMemoryModule } from './character-memory/character-memory.module';
import { AnalyticsModule } from './analytics/analytics.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [appConfig, openaiConfig, redisConfig] }),
    EventEmitterModule.forRoot(),
    PrismaModule,
    AgentRuntimeModule,
    CharacterMemoryModule,
    OrchestrationModule,
    StoryModule,
    AgentMonitorModule,
    AnalyticsModule,
  ],
})
export class AppModule {}
