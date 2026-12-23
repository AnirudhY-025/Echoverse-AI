import { Injectable } from '@nestjs/common';
import { AgentType, AgentMessageKind } from '@common/enums/agent-type.enum';
import { AgentJobContext, AgentResult } from '@common/interfaces/agent.interface';
import { AgentBusService } from '@orchestration/agent-bus.service';
import { BaseAgent } from '@agents/base/base.agent';
import { OpenAiAgentRuntimeService } from '@agents/base/openai-agent-runtime.service';
import { AnalyticsService } from '../../analytics/analytics.service';

export interface MarketingPackage {
  trailerPackage: {
    posterPrompt: string;
    trailerShotList: Array<{ shotDescription: string; durationSeconds: number; voiceoverLine?: string }>;
    socialReelCaption: string;
    thumbnailPrompt: string;
  };
  storyGenome: {
    emotionalCurve: Array<{ sceneNumber: number; intensity: number }>;
    cliffhangerDensity: number;
    characterGrowthScore: number;
    suspenseRhythmNotes: string;
  };
  audienceReport: {
    personaReactions: Array<{ persona: string; bingeScore: number; emotionalScore: number; favoriteCharacter: string; dropOffScene?: number }>;
    aggregate: { retentionEstimate: number; viralityEstimate: number };
  };
}

const INSTRUCTIONS = `
You are the Marketing Analyst at EchoVerse Studios. Given the story
blueprint, screenplay, and cast, produce a complete marketing package:

1. Trailer concept: image prompt for poster, shot list with durations
   and voiceover lines, social media caption, thumbnail prompt.
2. Story genome analysis: emotional curve, cliffhanger density,
   character growth score, suspense rhythm notes.
3. Audience simulation: persona reactions (binge score, emotional
   score, favorite character, drop-off point) and aggregate retention
   and virality estimates.

Be creative but grounded — these outputs drive real downstream assets.
`.trim();

@Injectable()
export class MarketingAnalystAgent extends BaseAgent<MarketingPackage> {
  readonly type = AgentType.TRAILER_GENERATOR;

  constructor(
    bus: AgentBusService, 
    private readonly runtime: OpenAiAgentRuntimeService,
    private readonly analytics: AnalyticsService
  ) {
    super(bus);
  }

  async run(context: AgentJobContext): Promise<AgentResult<MarketingPackage>> {
    const runId = (context.blackboard.__runId as string) ?? 'unknown-run';

    // Start all three sub-agents
    this.bus.publish({ runId, agentType: AgentType.TRAILER_GENERATOR, status: 'started', timestamp: new Date().toISOString() });
    this.bus.publish({ runId, agentType: AgentType.STORY_GENOME, status: 'started', timestamp: new Date().toISOString() });
    this.bus.publish({ runId, agentType: AgentType.AUDIENCE_SIMULATOR, status: 'started', timestamp: new Date().toISOString() });

    try {
      const result = await this.execute(context);

      // Complete all three sub-agents
      this.bus.publish({ runId, agentType: AgentType.TRAILER_GENERATOR, status: 'completed', timestamp: new Date().toISOString() });
      this.bus.publish({ runId, agentType: AgentType.STORY_GENOME, status: 'completed', timestamp: new Date().toISOString() });
      this.bus.publish({ runId, agentType: AgentType.AUDIENCE_SIMULATOR, status: 'completed', timestamp: new Date().toISOString() });

      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      this.bus.publish({ runId, agentType: AgentType.TRAILER_GENERATOR, status: 'failed', message: msg, timestamp: new Date().toISOString() });
      this.bus.publish({ runId, agentType: AgentType.STORY_GENOME, status: 'failed', message: msg, timestamp: new Date().toISOString() });
      this.bus.publish({ runId, agentType: AgentType.AUDIENCE_SIMULATOR, status: 'failed', message: msg, timestamp: new Date().toISOString() });
      throw err;
    }
  }

  protected async execute(context: AgentJobContext): Promise<AgentResult<MarketingPackage>> {
    const runId = context.blackboard.__runId as string;
    const blueprint = context.blackboard.storyBlueprint;
    const screenplay = context.blackboard.screenplay;
    const cast = context.blackboard.characterCast;

    this.say(runId, AgentMessageKind.LOG, 'Generating trailer concept...', AgentType.TRAILER_GENERATOR);
    this.say(runId, AgentMessageKind.LOG, 'Analyzing screenplay rhythm and emotional genome...', AgentType.STORY_GENOME);
    this.say(runId, AgentMessageKind.LOG, 'Simulating target audience reaction across test personas...', AgentType.AUDIENCE_SIMULATOR);

    let calibrationContext = '';
    try {
      const universeId = context.blackboard.universeId;
      if (universeId) {
        const universeStats = await this.analytics.getUniverseTelemetrySummary(universeId as string);
        if (universeStats) {
          calibrationContext = `\nHISTORICAL REAL-WORLD TELEMETRY FOR THIS UNIVERSE:\nAverage Retention Rate: ${universeStats.averageRetentionRate}%\nAverage Virality Coefficient: ${universeStats.averageViralityCoefficient}\n\nCRITICAL: Adjust your simulated Audience Report predictions for this new episode to align with this real-world historical baseline! If the script is better than average, increase slightly above the baseline. If it's weaker, decrease below the baseline.`;
        }
      }
    } catch (e) {
      // Ignore
    }

    const pkg = await this.runtime.runAgentJson<MarketingPackage>(
      { name: 'Marketing Analyst', instructions: INSTRUCTIONS + calibrationContext },
      JSON.stringify({ blueprint, screenplay, cast }) +
        '\n\nReturn JSON: { trailerPackage: { posterPrompt, trailerShotList: [{ shotDescription, durationSeconds, voiceoverLine? }], socialReelCaption, thumbnailPrompt }, storyGenome: { emotionalCurve: [{ sceneNumber, intensity }], cliffhangerDensity, characterGrowthScore, suspenseRhythmNotes }, audienceReport: { personaReactions: [{ persona, bingeScore, emotionalScore, favoriteCharacter, dropOffScene? }], aggregate: { retentionEstimate, viralityEstimate } } }',
      this.runtime.getModel('ultra'),
    );

    this.say(runId, AgentMessageKind.PROPOSAL, `Trailer concept drafted: poster prompt + ${pkg.trailerPackage.trailerShotList.length} shots.`, AgentType.TRAILER_GENERATOR);
    this.say(runId, AgentMessageKind.PROPOSAL, `Story genome profile complete. Character growth score: ${pkg.storyGenome.characterGrowthScore}/10.`, AgentType.STORY_GENOME);
    this.say(runId, AgentMessageKind.PROPOSAL, `Audience simulation finished for ${pkg.audienceReport.personaReactions.length} test personas. Virality: ${pkg.audienceReport.aggregate.viralityEstimate}/10.`, AgentType.AUDIENCE_SIMULATOR);

    context.blackboard.trailerPackage = pkg.trailerPackage;
    context.blackboard.storyGenome = pkg.storyGenome;
    context.blackboard.audienceReport = pkg.audienceReport;

    return {
      agentType: this.type,
      output: pkg,
      confidence: 0.7,
      notes: 'Creative briefs only — image/video generation not yet wired',
    };
  }
}
