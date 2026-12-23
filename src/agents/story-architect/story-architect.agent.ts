import { Injectable } from '@nestjs/common';
import { AgentType, AgentMessageKind } from '@common/enums/agent-type.enum';
import { AgentJobContext, AgentResult } from '@common/interfaces/agent.interface';
import { AgentBusService } from '@orchestration/agent-bus.service';
import { BaseAgent } from '@agents/base/base.agent';
import { OpenAiAgentRuntimeService } from '@agents/base/openai-agent-runtime.service';

export interface StoryBlueprint {
  title: string;
  logline: string;
  worldRules: string[];
  seasons: Array<{
    seasonNumber: number;
    premise: string;
    episodeBeats: string[]; // one short beat per planned episode
  }>;
  endingPossibilities: string[];
}

const INSTRUCTIONS = `
You are the Story Architect at EchoVerse Studios. Given a greenlit
creative brief (genre, tone, target audience, original prompt), you
design the full story universe: world rules, season structure, a beat
per episode, and multiple possible endings to keep future flexibility
(the platform supports rewriting history via a "Story Time Machine").
Favor internal consistency over cleverness — every rule you invent must
hold for the life of the universe.
`.trim();

@Injectable()
export class StoryArchitectAgent extends BaseAgent<StoryBlueprint> {
  readonly type = AgentType.STORY_ARCHITECT;

  constructor(bus: AgentBusService, private readonly runtime: OpenAiAgentRuntimeService) {
    super(bus);
  }

  protected async execute(context: AgentJobContext): Promise<AgentResult<StoryBlueprint>> {
    const runId = context.blackboard.__runId as string;
    const ceoDecision = context.blackboard.ceoDecision as Record<string, unknown>;
    const prompt = context.blackboard.userPrompt as string;

    this.say(runId, AgentMessageKind.LOG, 'Drafting universe blueprint...');

    const blueprint = await this.runtime.runAgentJson<StoryBlueprint>(
      { name: 'Story Architect', instructions: INSTRUCTIONS },
      JSON.stringify({ originalPrompt: prompt, ceoDecision }) +
        `\n\nReturn JSON: { title, logline, worldRules: string[], seasons: [{ seasonNumber, premise, episodeBeats: string[] }], endingPossibilities: string[] }`,
      this.runtime.getModel('ultra'),
    );

    this.say(runId, AgentMessageKind.PROPOSAL, `Proposed universe "${blueprint.title}" — ${blueprint.seasons.length} season(s)`);

    context.blackboard.storyBlueprint = blueprint;

    return {
      agentType: this.type,
      output: blueprint,
      confidence: 0.85,
    };
  }
}
