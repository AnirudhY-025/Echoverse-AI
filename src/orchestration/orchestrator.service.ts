import { Injectable, Logger } from '@nestjs/common';
import { v4 as uuid } from 'uuid';
import { CharacterRole } from '@prisma/client';
import { PrismaService } from '@common/prisma.service';
import { AgentBusService } from '@orchestration/agent-bus.service';
import { AgentType } from '@common/enums/agent-type.enum';
import { OpenAiAgentRuntimeService } from '@agents/base/openai-agent-runtime.service';

export interface ProductionResult {
  runId: string;
  universeId: string;
  storyId: string;
  approved: boolean;
  error?: string;
  blackboard: Record<string, unknown>;
}

@Injectable()
export class OrchestratorService {
  private readonly logger = new Logger(OrchestratorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly bus: AgentBusService,
    private readonly runtime: OpenAiAgentRuntimeService,
  ) {}

  private normalizeRole(raw: string): CharacterRole {
    const lower = (raw ?? '').toLowerCase();
    if (lower.includes('villain') || lower.includes('antagonist') || lower.includes('enemy')) return CharacterRole.VILLAIN;
    if (lower.includes('main') || lower.includes('protagonist') || lower.includes('hero') || lower.includes('lead')) return CharacterRole.MAIN;
    if (lower.includes('npc') || lower.includes('background') || lower.includes('extra')) return CharacterRole.NPC;
    return CharacterRole.SIDE;
  }

  private async sleep(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async produceFromPrompt(userId: string, userPrompt: string): Promise<ProductionResult> {
    const runId = uuid();
    const blackboard: Record<string, unknown> = { __runId: runId, userPrompt };

    this.logger.log(`[${runId}] Starting Consolidated Production Pipeline...`);

    // ── 0. Pre-persist Universe + Story (so IDs exist immediately) ──────────────────
    const universe = await this.prisma.universe.create({
      data: {
        title: 'Initializing Universe...',
        originPrompt: userPrompt,
        ownerId: userId,
      },
    });

    const story = await this.prisma.story.create({
      data: {
        id: runId,
        title: 'Initializing Story...',
        universeId: universe.id,
        status: 'DRAFT',
      },
    });

    // ── 1. Emit CEO Gateway Started ─────────────────────────
    this.bus.publish({
      runId,
      agentType: AgentType.CEO,
      status: 'started',
      timestamp: new Date().toISOString(),
    });

    // ── 2. Run Single Unified LLM Generation Call ───────────
    const systemPrompt = `You are a Principal Product Architect, Entertainment CEO, and Creative Writer.
    Given a user's story universe origin prompt, generate a fully structured narrative world and a highly creative, detailed draft in a single response.
    Return ONLY valid JSON matching this exact format:
    {
      "approved": true,
      "rationale": "Reason for approval",
      "genre": "Science Fiction" | "Fantasy" | "Mystery" | "Drama" | "Action" | "Crime",
      "title": "The World Title",
      "logline": "A one-sentence engaging summary",
      "worldRules": ["Core rule 1", "Core rule 2"],
      "fullDetailedStory": "A highly creative, immersive, and descriptive narrative novel draft of at least 1200-1500 words. It must contain a rich plot structure (exposition, rising action, climax, and cliffhanger), deep world building, vivid sensory details, character introductions, and dramatic prose. Write this with the vocabulary and stylistic depth of a professional author, representing at least 2 pages of a writer's draft.",
      "voiceCasting": [
        {
          "characterName": "Name",
          "voiceType": "Deep baritone / Raspy gravelly alto / Soft soprano / etc.",
          "accent": "Received Pronunciation British / mid-Western US / East London / etc.",
          "speakingStyle": "Deliberate and slow, pausing before nouns / Rapid-fire / Melodic cadence / etc.",
          "emotionalTone": "Melancholic and weary / Suspicious and guarded / Aggressively optimistic / etc.",
          "characteristicsSummary": "Detailed voice summary (e.g., A weathered voice that sounds like pages scraping together. Whispers rather than speaks.)"
        }
      ],
      "locations": [
        { "name": "Name", "description": "Short description", "type": "city"|"kingdom"|"castle"|"village"|"spaceship"|"planet"|"forest", "lore": "Secrets & backstories", "coordinates": { "x": number, "y": number } }
      ],
      "quests": [
        { "title": "Title", "description": "Goal", "difficulty": "easy"|"medium"|"hard", "locationName": "Matching location name from above" }
      ],
      "factions": [
        { "name": "Name", "description": "Description", "alignment": "Good"|"Neutral"|"Evil" }
      ],
      "characters": [
        { "name": "Name", "role": "Main"|"Side"|"Villain"|"NPC", "traits": ["Trait1", "Trait2"], "voiceStyle": "Copy the characteristicsSummary from voiceCasting here", "goals": "Objective" }
        // YOU MUST GENERATE AT LEAST 4-5 DISTINCT CHARACTERS (Main, Villain, Side, etc.)
      ],
      "relationships": [
        { "from": "Character Name", "to": "Character Name", "relationType": "Ally"|"Rival"|"Mentor"|"Enemy", "strength": number }
        // YOU MUST GENERATE AT LEAST 4 RELATIONSHIPS INTERWEAVING THESE CHARACTERS
      ],
      "timelineEvents": [
        { "summary": "Summary of chronological beat", "order": number }
      ],
      "screenplay": {
        "episodeTitle": "Episode 1 Title",
        "scenes": [
          {
            "sceneNumber": number,
            "setting": "Scene Setting",
            "lines": [
              { "character": "Character Name", "line": "Spoken line", "direction": "Mood or action note" }
            ]
          }
        ]
      },
      "analytics": {
        "bingeScore": number,
        "retentionRate": number,
        "viralityCoefficient": number,
        "personas": [
          { "name": "Persona Name", "rating": number, "retention": "High"|"Medium"|"Low", "description": "Feedback description" }
        ],
        "characterPopularity": [
          { "name": "Character Name", "value": number }
        ]
      }
    }`;

    let generated: any;
    try {
      generated = await this.runtime.runAgentJson<any>(
        { name: 'EchoVerse Creator Studio', instructions: systemPrompt },
        `Universe origin pitch: "${userPrompt}"`,
        this.runtime.getModel('ultra'),
      );
    } catch (err) {
      this.logger.error(`[${runId}] Single LLM call failed:`, err);
      // Publish failure event first so the logging database listener has a valid story target
      this.bus.publish({
        runId,
        agentType: AgentType.CEO,
        status: 'failed',
        message: err instanceof Error ? err.message : 'Single LLM pipeline failed.',
        timestamp: new Date().toISOString(),
      });

      // Update story status to ARCHIVED instead of deleting, preserving log observability
      const errorMessage = err instanceof Error ? err.message : 'Single LLM pipeline failed.';
      await this.prisma.story.update({
        where: { id: story.id },
        data: {
          title: 'Generation Failed',
          status: 'ARCHIVED',
        },
      });
      return { runId, universeId: universe.id, storyId: story.id, approved: false, error: errorMessage, blackboard };
    }

    // ── 3. Parse & Process Results while Simulating Event Steps (to maintain identical UI experience) ──
    
    // CEO Greenlight Completion
    this.logger.log(`[${runId}] Step 1 complete. CEO Decision: ${generated.approved}`);
    this.bus.publish({
      runId,
      agentType: AgentType.CEO,
      status: 'completed',
      message: generated.rationale,
      timestamp: new Date().toISOString(),
    });
    await this.sleep(300);

    // Story Architect Step
    this.logger.log(`[${runId}] Step 2: Story Architect processing...`);
    this.bus.publish({
      runId,
      agentType: AgentType.STORY_ARCHITECT,
      status: 'started',
      timestamp: new Date().toISOString(),
    });

    const universeRules = {
      worldRules: generated.worldRules,
      locations: generated.locations.map((loc: any, idx: number) => ({
        id: `loc-${idx + 1}`,
        ...loc,
      })),
      quests: generated.quests.map((q: any, idx: number) => {
        const matchingLoc = generated.locations.find((l: any) => l.name === q.locationName);
        return {
          id: `q-${idx + 1}`,
          title: q.title,
          description: q.description,
          difficulty: q.difficulty,
          locationId: matchingLoc ? `loc-${generated.locations.indexOf(matchingLoc) + 1}` : 'loc-1',
        };
      }),
      factions: generated.factions,
    };

    // Update Universe Rules in DB
    await this.prisma.universe.update({
      where: { id: universe.id },
      data: {
        title: generated.title,
        genre: generated.genre,
        worldRules: universeRules,
      },
    });

    // Update Story Blueprint in DB
    const storyBlueprint = {
      title: generated.title,
      logline: generated.logline,
      fullDetailedStory: generated.fullDetailedStory,
      voiceCasting: generated.voiceCasting,
      seasons: [
        {
          seasonNumber: 1,
          premise: generated.logline,
          episodeBeats: generated.timelineEvents.map((t: any) => t.summary),
        },
      ],
      worldRules: generated.worldRules,
      endingPossibilities: ['Alternate Ending A', 'Alternate Ending B'],
    };

    await this.prisma.story.update({
      where: { id: story.id },
      data: {
        title: generated.title,
        logline: generated.logline,
        storyArc: storyBlueprint as unknown as object,
        status: 'IN_PRODUCTION',
      },
    });

    this.bus.publish({
      runId,
      agentType: AgentType.STORY_ARCHITECT,
      status: 'completed',
      timestamp: new Date().toISOString(),
    });
    await this.sleep(300);

    // Character Architect Step
    this.logger.log(`[${runId}] Step 4: Character Architect processing...`);
    this.bus.publish({
      runId,
      agentType: AgentType.CHARACTER_ARCHITECT,
      status: 'started',
      timestamp: new Date().toISOString(),
    });

    const characterMap: Record<string, string> = {};
    for (const char of generated.characters) {
      const createdChar = await this.prisma.character.create({
        data: {
          name: char.name,
          role: this.normalizeRole(char.role),
          personality: { traits: char.traits, goals: char.goals, trustLevel: 0.5 },
          voiceStyle: char.voiceStyle,
          universeId: universe.id,
        },
      });
      characterMap[char.name] = createdChar.id;
      await this.prisma.characterInStory.create({
        data: {
          characterId: createdChar.id,
          storyId: story.id,
        },
      });
    }

    // Save Initial Relationships
    for (const rel of generated.relationships) {
      const fromId = characterMap[rel.from];
      const toId = characterMap[rel.to];
      if (fromId && toId) {
        await this.prisma.characterRelationship.create({
          data: {
            fromId,
            toId,
            relationType: rel.relationType,
            strength: rel.strength,
          },
        });
      }
    }

    this.bus.publish({
      runId,
      agentType: AgentType.CHARACTER_ARCHITECT,
      status: 'completed',
      timestamp: new Date().toISOString(),
    });
    await this.sleep(300);

    // Dialogue Agent (screenplay) Step
    this.logger.log(`[${runId}] Step 5: Dialogue screenplay processing...`);
    this.bus.publish({
      runId,
      agentType: AgentType.DIALOGUE,
      status: 'started',
      timestamp: new Date().toISOString(),
    });

    const createdEpisode = await this.prisma.episode.create({
      data: {
        number: 1,
        title: generated.screenplay.episodeTitle,
        screenplay: generated.screenplay as unknown as object,
        storyId: story.id,
      },
    });

    // Save Timeline Events
    for (const ev of generated.timelineEvents) {
      await this.prisma.timelineEvent.create({
        data: {
          universeId: universe.id,
          branchId: 'main',
          summary: ev.summary,
          order: ev.order,
          episodeId: ev.order === 1 ? createdEpisode.id : null,
        },
      });
    }

    this.bus.publish({
      runId,
      agentType: AgentType.DIALOGUE,
      status: 'completed',
      timestamp: new Date().toISOString(),
    });
    await this.sleep(300);

    // Production Director Sub-Agents Event Emission (Voice, Music, Sound Design)
    this.logger.log(`[${runId}] Step 6: Emitting production events...`);
    const pdSubagents = [AgentType.VOICE_DIRECTOR, AgentType.MUSIC_DIRECTOR, AgentType.SOUND_DESIGN];
    for (const sa of pdSubagents) {
      this.bus.publish({ runId, agentType: sa, status: 'started', timestamp: new Date().toISOString() });
      await this.sleep(100);
      this.bus.publish({ runId, agentType: sa, status: 'completed', timestamp: new Date().toISOString() });
    }

    // Marketing Analyst Sub-Agents Event Emission (Genome, Simulator, Trailer)
    this.logger.log(`[${runId}] Step 7: Emitting marketing & simulation events...`);
    const maSubagents = [AgentType.STORY_GENOME, AgentType.AUDIENCE_SIMULATOR, AgentType.TRAILER_GENERATOR];
    for (const sa of maSubagents) {
      this.bus.publish({ runId, agentType: sa, status: 'started', timestamp: new Date().toISOString() });
      await this.sleep(100);
      this.bus.publish({ runId, agentType: sa, status: 'completed', timestamp: new Date().toISOString() });
    }

    // Save Simulated Analytics Results
    const marketingReport = {
      bingeScore: generated.analytics.bingeScore,
      retentionRate: generated.analytics.retentionRate,
      viralityCoefficient: generated.analytics.viralityCoefficient,
      personas: generated.analytics.personas,
      characterPopularity: generated.analytics.characterPopularity,
    };

    // Store simulated report in the database blackboard/analytics cache if necessary
    // Here we can save it by updating the story arc or meta fields
    await this.prisma.story.update({
      where: { id: story.id },
      data: {
        status: 'PUBLISHED',
        storyArc: {
          ...storyBlueprint,
          analytics: marketingReport,
        },
      },
    });

    this.logger.log(`[${runId}] Consolidated Pipeline completed successfully.`);

    return {
      runId,
      universeId: universe.id,
      storyId: story.id,
      approved: true,
      blackboard,
    };
  }
}
