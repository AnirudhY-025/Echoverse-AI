import { Module } from '@nestjs/common';
import { StoryController } from './story.controller';
import { OrchestrationModule } from '@orchestration/orchestration.module';

import { CharacterMemoryModule } from '../character-memory/character-memory.module';
import { AnalyticsModule } from '../analytics/analytics.module';

@Module({
  imports: [OrchestrationModule, CharacterMemoryModule, AnalyticsModule],
  controllers: [StoryController],
})
export class StoryModule {}
