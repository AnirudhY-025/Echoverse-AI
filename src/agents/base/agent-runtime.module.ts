import { Global, Module } from '@nestjs/common';
import { OpenAiAgentRuntimeService } from './openai-agent-runtime.service';

@Global()
@Module({
  providers: [OpenAiAgentRuntimeService],
  exports: [OpenAiAgentRuntimeService],
})
export class AgentRuntimeModule {}
