import { Injectable } from '@nestjs/common';
import { AgentType, AgentMessageKind } from '@common/enums/agent-type.enum';
import { AgentJobContext, AgentResult } from '@common/interfaces/agent.interface';
import { AgentBusService } from '@orchestration/agent-bus.service';
import { BaseAgent } from '@agents/base/base.agent';
import { OpenAiAgentRuntimeService } from '@agents/base/openai-agent-runtime.service';

export interface ProductionPlan {
  voiceDirection: Array<{ character: string; voice: string; emotion: string; speed: number; pauseMsBefore: number }>;
  musicCues: Array<{ cueType: string; sceneNumber?: number; moodDescription: string; referenceTempoBpm?: number }>;
  sfxCues: Array<{ sceneNumber: number; sound: string; timingHint: string }>;
}

const INSTRUCTIONS = `
You are the Production Director at EchoVerse Studios. Given a screenplay
and cast, produce a complete production plan covering voice direction,
music cues, and sound effects. For voice: decide per-line emotion,
speed, and pauses. For music: identify cues (intro, emotional beats,
suspense, battle, credits) with mood and tempo. For SFX: place ambient
and foley sounds where needed. You do not generate audio — you produce
direction sheets for downstream APIs.
`.trim();

@Injectable()
export class ProductionDirectorAgent extends BaseAgent<ProductionPlan> {
  readonly type = AgentType.VOICE_DIRECTOR;

  constructor(bus: AgentBusService, private readonly runtime: OpenAiAgentRuntimeService) {
    super(bus);
  }

  async run(context: AgentJobContext): Promise<AgentResult<ProductionPlan>> {
    const runId = (context.blackboard.__runId as string) ?? 'unknown-run';

    // Start all three sub-agents
    this.bus.publish({ runId, agentType: AgentType.VOICE_DIRECTOR, status: 'started', timestamp: new Date().toISOString() });
    this.bus.publish({ runId, agentType: AgentType.MUSIC_DIRECTOR, status: 'started', timestamp: new Date().toISOString() });
    this.bus.publish({ runId, agentType: AgentType.SOUND_DESIGN, status: 'started', timestamp: new Date().toISOString() });

    try {
      const result = await this.execute(context);

      // Complete all three sub-agents
      this.bus.publish({ runId, agentType: AgentType.VOICE_DIRECTOR, status: 'completed', timestamp: new Date().toISOString() });
      this.bus.publish({ runId, agentType: AgentType.MUSIC_DIRECTOR, status: 'completed', timestamp: new Date().toISOString() });
      this.bus.publish({ runId, agentType: AgentType.SOUND_DESIGN, status: 'completed', timestamp: new Date().toISOString() });

      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      this.bus.publish({ runId, agentType: AgentType.VOICE_DIRECTOR, status: 'failed', message: msg, timestamp: new Date().toISOString() });
      this.bus.publish({ runId, agentType: AgentType.MUSIC_DIRECTOR, status: 'failed', message: msg, timestamp: new Date().toISOString() });
      this.bus.publish({ runId, agentType: AgentType.SOUND_DESIGN, status: 'failed', message: msg, timestamp: new Date().toISOString() });
      throw err;
    }
  }

  protected async execute(context: AgentJobContext): Promise<AgentResult<ProductionPlan>> {
    const runId = context.blackboard.__runId as string;
    const screenplay = context.blackboard.screenplay;
    const cast = context.blackboard.characterCast;

    this.say(runId, AgentMessageKind.LOG, 'Planning voice direction...', AgentType.VOICE_DIRECTOR);
    this.say(runId, AgentMessageKind.LOG, 'Analyzing screenplay for music cues...', AgentType.MUSIC_DIRECTOR);
    this.say(runId, AgentMessageKind.LOG, 'Designing sound effects and ambient noise...', AgentType.SOUND_DESIGN);

    const plan = await this.runtime.runAgentJson<ProductionPlan>(
      { name: 'Production Director', instructions: INSTRUCTIONS },
      JSON.stringify({ screenplay, cast }) +
        '\n\nReturn JSON: { voiceDirection: [{ character, voice, emotion, speed, pauseMsBefore }], musicCues: [{ cueType, sceneNumber?, moodDescription, referenceTempoBpm? }], sfxCues: [{ sceneNumber, sound, timingHint }] }',
      this.runtime.getModel('ultra'),
    );

    this.say(runId, AgentMessageKind.PROPOSAL, `Voice direction generated for ${plan.voiceDirection.length} lines.`, AgentType.VOICE_DIRECTOR);
    this.say(runId, AgentMessageKind.PROPOSAL, `Music score cue sheet generated with ${plan.musicCues.length} cues.`, AgentType.MUSIC_DIRECTOR);
    this.say(runId, AgentMessageKind.PROPOSAL, `SFX cue sheet generated with ${plan.sfxCues.length} effects.`, AgentType.SOUND_DESIGN);

    context.blackboard.voiceDirection = plan.voiceDirection;
    context.blackboard.musicCues = plan.musicCues;
    context.blackboard.sfxCues = plan.sfxCues;

    return {
      agentType: this.type,
      output: plan,
      confidence: 0.7,
      notes: 'Direction only — synthesis/sourcing not yet wired',
    };
  }
}
