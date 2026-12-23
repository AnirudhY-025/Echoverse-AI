import { Injectable } from '@nestjs/common';
import { AgentType, AgentMessageKind } from '@common/enums/agent-type.enum';
import { AgentJobContext, AgentResult } from '@common/interfaces/agent.interface';
import { AgentBusService } from '@orchestration/agent-bus.service';
import { BaseAgent } from '@agents/base/base.agent';
import { OpenAiAgentRuntimeService } from '@agents/base/openai-agent-runtime.service';

export interface CeoDecision {
  genre: string;
  toneKeywords: string[];
  targetAudience: string;
  productionApproved: boolean;
  rationale: string;
}

const INSTRUCTIONS = `
You are the Entertainment CEO of EchoVerse Studios, an autonomous AI
production company. Given a single user prompt, you:
1. Interpret the creative vision.
2. Decide the genre and tone.
3. Estimate the target audience.
4. Decide whether to greenlight production.
You do not write story content yourself — you set direction for the
Story Architect and act as final quality gate later in the pipeline.
Be decisive. Reject only if the prompt is empty, incoherent, or unsafe.
`.trim();

@Injectable()
export class CeoAgent extends BaseAgent<CeoDecision> {
  readonly type = AgentType.CEO;

  constructor(bus: AgentBusService, private readonly runtime: OpenAiAgentRuntimeService) {
    super(bus);
  }

  protected async execute(context: AgentJobContext): Promise<AgentResult<CeoDecision>> {
    const runId = context.blackboard.__runId as string;
    const prompt = context.blackboard.userPrompt as string;

    this.say(runId, AgentMessageKind.LOG, `Reviewing pitch: "${prompt}"`);

    const decision = await this.runtime.runAgentJson<CeoDecision>(
      { name: 'Entertainment CEO', instructions: INSTRUCTIONS },
      `User pitch: ${prompt}\n\nReturn JSON: { genre, toneKeywords: string[], targetAudience, productionApproved: boolean, rationale }`,
      this.runtime.getModel('ultra'),
    );

    this.say(
      runId,
      decision.productionApproved ? AgentMessageKind.APPROVAL : AgentMessageKind.REJECTION,
      decision.rationale,
    );

    context.blackboard.ceoDecision = decision;

    return {
      agentType: this.type,
      output: decision,
      confidence: decision.productionApproved ? 0.9 : 0.2,
      notes: decision.rationale,
    };
  }

  /**
   * Called by the orchestrator after downstream agents produce their
   * output — this is the "quality gate" half of the CEO's job. Kept as
   * a separate method (not part of the standard run() lifecycle) since
   * it's invoked multiple times across the pipeline, once per agent
   * whose work needs sign-off.
   */
  async review(runId: string, agentType: AgentType, output: unknown): Promise<{ approved: boolean; feedback: string }> {
    const verdict = await this.runtime.runAgentJson<{ approved: boolean; feedback: string }>(
      {
        name: 'Entertainment CEO (Review)',
        instructions: `You are reviewing work submitted by the ${agentType} agent. Judge it against the original creative brief for quality, coherence, and audience fit. Return JSON: { approved: boolean, feedback: string }.`,
      },
      JSON.stringify(output),
      this.runtime.getModel('ultra'),
    );

    this.say(
      runId,
      verdict.approved ? AgentMessageKind.APPROVAL : AgentMessageKind.CRITIQUE,
      `${agentType}: ${verdict.feedback}`,
    );

    return verdict;
  }
}
