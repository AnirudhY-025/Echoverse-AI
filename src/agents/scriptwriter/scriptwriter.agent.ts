import { Injectable, Logger } from '@nestjs/common';
import { AgentType, AgentMessageKind } from '@common/enums/agent-type.enum';
import { AgentJobContext, AgentResult } from '@common/interfaces/agent.interface';
import { AgentBusService } from '@orchestration/agent-bus.service';
import { BaseAgent } from '@agents/base/base.agent';
import { OpenAiAgentRuntimeService } from '@agents/base/openai-agent-runtime.service';
import { CharacterMemoryService } from '@character-memory/character-memory.service';

export interface CharacterSheet {
  name: string;
  role: string;
  personality: string[];
  strengths: string[];
  weaknesses: string[];
  goals: string[];
  emotionalTraits: string[];
  voiceStyle: string;
  relationships: Array<{ withCharacterName: string; type: string }>;
}

export interface ScreenplayScene {
  sceneNumber: number;
  setting: string;
  lines: Array<{ character: string; line: string; direction?: string }>;
}

export interface Screenplay {
  episodeTitle: string;
  scenes: ScreenplayScene[];
}

const CHARACTER_INSTRUCTIONS = `
You are the Scriptwriter at EchoVerse Studios. Given a story blueprint,
design the full cast: main characters, side characters, villains, and
key NPCs. Every character needs a name, role, personality traits,
strengths, weaknesses, goals, emotional traits, a voice style
description, and relationships to other characters in the cast.
Design characters whose flaws create the story's actual conflict.
`.trim();

const DIALOGUE_INSTRUCTIONS = `
You are the Scriptwriter at EchoVerse Studios. Given a story blueprint,
a cast of characters, and each character's relevant memory (past
conversations, promises, betrayals), write cinematic scene-by-scene
dialogue for one episode. Dialogue must sound human, respect each
character's established personality and voice style, and honor what
characters would and wouldn't say given their memories. Genre-adapt
tone to match the story blueprint.
`.trim();

@Injectable()
export class ScriptwriterAgent extends BaseAgent<CharacterSheet[] | Screenplay> {
  readonly type = AgentType.CHARACTER_ARCHITECT;
  private readonly logger = new Logger(ScriptwriterAgent.name);

  constructor(
    bus: AgentBusService,
    private readonly runtime: OpenAiAgentRuntimeService,
    private readonly memory: CharacterMemoryService,
  ) {
    super(bus);
  }

  async createCharacters(context: AgentJobContext): Promise<CharacterSheet[]> {
    const runId = context.blackboard.__runId as string;
    const blueprint = context.blackboard.storyBlueprint;

    this.say(runId, AgentMessageKind.LOG, 'Casting characters against the universe blueprint...');

    const castResponse = await this.runtime.runAgentJson<{ characters: CharacterSheet[] }>(
      { name: 'Scriptwriter', instructions: CHARACTER_INSTRUCTIONS },
      JSON.stringify({ storyBlueprint: blueprint }) +
        '\n\nReturn JSON: { characters: [{ name, role, personality: string[], strengths: string[], weaknesses: string[], goals: string[], emotionalTraits: string[], voiceStyle, relationships: [{ withCharacterName, type }] }] }',
      this.runtime.getModel('ultra'),
    );

    const cast = castResponse.characters;

    this.say(runId, AgentMessageKind.PROPOSAL, `Cast ${cast.length} character(s): ${cast.map((c) => c.name).join(', ')}`);

    context.blackboard.characterCast = cast;
    return cast;
  }

  async writeScreenplay(context: AgentJobContext): Promise<Screenplay> {
    const runId = context.blackboard.__runId as string;
    const blueprint = context.blackboard.storyBlueprint as { seasons?: Array<{ episodeBeats: string[] }> };
    const cast = context.blackboard.characterCast as Array<{ name: string }>;
    const characterIds = (context.blackboard.persistedCharacterIds as Record<string, string>) ?? {};

    this.say(runId, AgentMessageKind.LOG, 'Pulling character memory before writing dialogue...');

    const memoryByCharacter: Record<string, unknown[]> = {};
    for (const character of cast) {
      const id = characterIds[character.name];
      memoryByCharacter[character.name] = id ? await this.memory.retrieveRelevant(id, 10) : [];
    }

    const firstBeat = blueprint?.seasons?.[0]?.episodeBeats?.[0] ?? 'Open the story.';
    this.say(runId, AgentMessageKind.LOG, `Writing episode 1: "${firstBeat}"`);

    const screenplayResponse = await this.runtime.runAgentJson<{ screenplay: Screenplay }>(
      { name: 'Scriptwriter', instructions: DIALOGUE_INSTRUCTIONS },
      JSON.stringify({ episodeBeat: firstBeat, cast, memoryByCharacter }) +
        '\n\nReturn JSON: { screenplay: { episodeTitle, scenes: [{ sceneNumber, setting, lines: [{ character, line, direction? }] }] } }',
      this.runtime.getModel('ultra'),
    );

    const screenplay = screenplayResponse.screenplay;

    this.say(runId, AgentMessageKind.PROPOSAL, `Drafted "${screenplay.episodeTitle}" — ${screenplay.scenes.length} scene(s)`);
    context.blackboard.screenplay = screenplay;
    return screenplay;
  }

  protected async execute(context: AgentJobContext): Promise<AgentResult<CharacterSheet[] | Screenplay>> {
    const cast = await this.createCharacters(context);
    return {
      agentType: this.type,
      output: cast,
      confidence: 0.85,
    };
  }
}
