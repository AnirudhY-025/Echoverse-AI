import { Module } from '@nestjs/common';
import { CharacterMemoryService } from './character-memory.service';

@Module({
  providers: [CharacterMemoryService],
  exports: [CharacterMemoryService],
})
export class CharacterMemoryModule {}
