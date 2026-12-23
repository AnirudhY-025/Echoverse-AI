import { Body, Controller, Get, Param, Post, Req, Logger } from '@nestjs/common';
import { OrchestratorService } from '@orchestration/orchestrator.service';
import { CreateStoryDto } from '@common/dto/create-story.dto';
import { PrismaService } from '@common/prisma.service';
import { CharacterMemoryService } from '../character-memory/character-memory.service';
import { OpenAiAgentRuntimeService } from '@agents/base/openai-agent-runtime.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { v4 as uuid } from 'uuid';

class LocalCache {
  private cache = new Map<string, { value: any; expiry: number }>();

  get(key: string): any {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiry) {
      this.cache.delete(key);
      return null;
    }
    return entry.value;
  }

  set(key: string, value: any, ttlMs = 15000) {
    this.cache.set(key, { value, expiry: Date.now() + ttlMs });
  }

  delete(key: string) {
    this.cache.delete(key);
  }
}

@Controller('stories')
export class StoryController {
  private readonly logger = new Logger(StoryController.name);
  private readonly cache = new LocalCache();

  constructor(
    private readonly orchestrator: OrchestratorService,
    private readonly prisma: PrismaService,
    private readonly memory: CharacterMemoryService,
    private readonly runtime: OpenAiAgentRuntimeService,
    private readonly analyticsService: AnalyticsService,
  ) {}

  @Post()
  async create(@Body() dto: CreateStoryDto, @Req() req: { userId?: string }) {
    try {
      const userId = req.userId ?? (await this.getOrCreateDemoUser());
      const result = await this.orchestrator.produceFromPrompt(userId, dto.prompt);
      return result;
    } catch (err) {
      this.logger.error(`Production failed: ${err instanceof Error ? err.message : err}`, err instanceof Error ? err.stack : undefined);
      throw err;
    }
  }

  @Get()
  async list() {
    const cached = this.cache.get('stories-list');
    if (cached) return cached;

    const list = await this.prisma.story.findMany({
      include: { universe: true },
      orderBy: { createdAt: 'desc' },
    });
    this.cache.set('stories-list', list, 10000);
    return list;
  }

  @Get(':id')
  async get(@Param('id') id: string) {
    const cacheKey = `story-${id}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    const story = await this.prisma.story.findUnique({
      where: { id },
      include: { episodes: true, characters: { include: { character: true } } },
    });
    this.cache.set(cacheKey, story, 15000);
    return story;
  }

  // ─── UNIVERSE MAP API (Database First — 0ms Latency) ──────────────────────
  @Get(':id/universe')
  async getUniverse(@Param('id') storyId: string) {
    const cacheKey = `universe-map-${storyId}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    const story = await this.prisma.story.findUnique({
      where: { id: storyId },
      include: { universe: true },
    });

    if (!story) throw new Error('Story not found');

    const result = story.universe.worldRules ?? { locations: [], factions: [], quests: [] };
    this.cache.set(cacheKey, result, 30000);
    return result;
  }

  // ─── RELATIONSHIP NETWORK API (Database First) ──────────────────────────
  @Get(':id/relationships')
  async getRelationships(@Param('id') storyId: string) {
    const cacheKey = `relationships-${storyId}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    const story = await this.prisma.story.findUnique({
      where: { id: storyId },
      include: { characters: { include: { character: true } } },
    });

    if (!story) throw new Error('Story not found');

    const nodes = story.characters.map((c) => ({
      id: c.character.id,
      name: c.character.name,
      role: c.character.role,
      personality: c.character.personality,
      voiceStyle: c.character.voiceStyle,
    }));

    const edges = await this.prisma.characterRelationship.findMany({
      where: {
        from: { universeId: story.universeId },
      },
    });

    const result = {
      nodes,
      edges: edges.map((e) => ({
        id: e.id,
        source: e.fromId,
        target: e.toId,
        type: e.relationType,
        strength: e.strength,
      })),
    };

    this.cache.set(cacheKey, result, 30000);
    return result;
  }

  // ─── TIMELINE HISTORY API (Database First) ──────────────────────────────────
  @Get(':id/timeline')
  async getTimeline(@Param('id') storyId: string) {
    const cacheKey = `timeline-${storyId}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    const story = await this.prisma.story.findUnique({
      where: { id: storyId },
    });
    if (!story) throw new Error('Story not found');

    const result = await this.prisma.timelineEvent.findMany({
      where: { universeId: story.universeId },
      orderBy: { order: 'asc' },
    });

    this.cache.set(cacheKey, result, 15000);
    return result;
  }

  @Post(':id/timeline/branch')
  async branchTimeline(
    @Param('id') storyId: string,
    @Body() body: { parentEventId: string; whatIfPrompt: string; newBranchName?: string },
  ) {
    const story = await this.prisma.story.findUnique({
      where: { id: storyId },
    });
    if (!story) throw new Error('Story not found');

    const parentEvent = await this.prisma.timelineEvent.findUnique({
      where: { id: body.parentEventId },
    });
    if (!parentEvent) throw new Error('Parent timeline event not found');

    const divergenceEvent = parentEvent.parentEventId 
      ? await this.prisma.timelineEvent.findUnique({ where: { id: parentEvent.parentEventId } })
      : null;

    const branchId = body.newBranchName ?? `branch-${uuid().slice(0, 8)}`;
    this.logger.log(`Branching timeline to rewrite beat: ${parentEvent.id}`);

    const instructions = `You are the Story Architect. The user wants to REWRITE a specific beat in the story based on a "what-if" question.
    
    Context leading up to this point:
    ${divergenceEvent ? divergenceEvent.summary : 'Beginning of the story.'}
    
    The original beat that you must REWRITE:
    "${parentEvent.summary}"
    
    The user's What-If prompt to CHANGE this beat:
    "${body.whatIfPrompt}"
    
    Output strictly in this JSON format (no markdown fences):
    {
      "eventSummary": "A highly detailed, prolonged narrative of exactly what happens INSTEAD of the original beat. Write it like a novel chapter. Describe the sensory details, character reactions, and the dramatic shift in the story. Must be at least 3-4 paragraphs long.",
      "alternateEpisodeTitle": "Title of the new alternate reality",
      "scenes": [
        {
          "sceneNumber": 1,
          "setting": "Setting description",
          "lines": [
            { "character": "Character Name", "line": "Dialogue line", "direction": "Stage direction" }
          ]
        }
      ]
    }`;

    const generated = await this.runtime.runAgentJson<{ eventSummary: string; alternateEpisodeTitle: string; scenes: any[] }>(
      { name: 'Time Machine Architect', instructions },
      `Execute rewrite.`,
      this.runtime.getModel('lite'),
    );

    // Save alternate timeline branch in DB (replacing the selected beat)
    const createdEvent = await this.prisma.timelineEvent.create({
      data: {
        universeId: story.universeId,
        branchId,
        parentEventId: parentEvent.parentEventId,
        summary: generated.eventSummary,
        order: parentEvent.order,
      },
    });

    // Save branched episode
    const createdEpisode = await this.prisma.episode.create({
      data: {
        number: parentEvent.order,
        title: generated.alternateEpisodeTitle,
        screenplay: {
          episodeTitle: generated.alternateEpisodeTitle,
          scenes: generated.scenes,
        },
        storyId,
      },
    });

    await this.prisma.timelineEvent.update({
      where: { id: createdEvent.id },
      data: { episodeId: createdEpisode.id },
    });

    return {
      branchId,
      event: createdEvent,
      episode: createdEpisode,
    };
  }

  @Post(':id/timeline/promote-branch')
  async promoteTimeline(
    @Param('id') storyId: string,
    @Body() body: { eventId: string },
  ) {
    const eventToPromote = await this.prisma.timelineEvent.findUnique({
      where: { id: body.eventId },
    });
    if (!eventToPromote) throw new Error('Timeline event not found');
    if (eventToPromote.branchId === 'main') throw new Error('Event is already canonical');

    const universeId = eventToPromote.universeId;
    const order = eventToPromote.order;
    const archiveBranchName = `archived-main-${uuid().slice(0, 8)}`;

    // 1. Move all current 'main' events with order >= to the archive branch
    await this.prisma.timelineEvent.updateMany({
      where: {
        universeId,
        branchId: 'main',
        order: { gte: order },
      },
      data: {
        branchId: archiveBranchName,
      },
    });

    // 2. Promote the target branched event to 'main'
    await this.prisma.timelineEvent.update({
      where: { id: eventToPromote.id },
      data: {
        branchId: 'main',
      },
    });

    // Invalidate cache
    this.cache.delete(`timeline-${storyId}`);
    
    return { success: true, archivedBranchId: archiveBranchName };
  }

  // ─── CHARACTER CHAT & SEMANTIC MEMORY LEDGER ─────────────────────────
  @Post('characters/:characterId/chat')
  async chatWithCharacter(
    @Param('characterId') characterId: string,
    @Body() body: { message: string },
  ) {
    const character = await this.prisma.character.findUnique({
      where: { id: characterId },
    });
    if (!character) throw new Error('Character not found');

    // Production refactor: Retrieve only the top 6 semantically relevant memories
    const memories = await this.memory.retrieveSemantic(characterId, body.message, 6);
    const conversationHistory = memories
      .filter((m) => m.type === 'CONVERSATION')
      .reverse()
      .map((m) => m.content)
      .join('\n');

    const personalityRules = JSON.stringify(character.personality);
    const systemPrompt = `You are playing the role of the character "${character.name}".
    Personality, goals, and voice style:
    ${personalityRules}
    Voice style: ${character.voiceStyle ?? 'cinematic'}.

    CRITICAL RULES FOR INTERACTION:
    1. Act deeply in character. Make the conversation feel natural, flowing, and highly interactive. Do not just spit out lore.
    2. You possess semantic memories of past events and conversations. The relevant memories are listed below. You MUST read them and use them to maintain absolute continuity.
    3. If the user says "Hi" or something short, respond naturally as your character would when greeted, based on your current trust level.
    4. Output strictly in JSON format with NO markdown wrapping: { "reply": string, "emotionalState": string, "relationshipChange": number }`;

    const result = await this.runtime.runAgentJson<{ reply: string; emotionalState: string; relationshipChange: number }>(
      { name: character.name, instructions: systemPrompt },
      `Relevant memories:\n${conversationHistory}\n\nUser message: "${body.message}"`,
      this.runtime.getModel('nano'),
    );

    // Save interaction in database memory ledger
    await this.memory.record(characterId, {
      type: 'CONVERSATION',
      content: `User: ${body.message}`,
      emotionalWeight: 0.1,
    });

    await this.memory.record(characterId, {
      type: 'CONVERSATION',
      content: `${character.name}: ${result.reply}`,
      emotionalWeight: result.relationshipChange,
    });

    const updatedPersonality = {
      ...(character.personality as any ?? {}),
      emotionalState: result.emotionalState,
      trustLevel: Math.min(1.0, Math.max(0.0, ((character.personality as any)?.trustLevel ?? 0.5) + result.relationshipChange)),
    };

    await this.prisma.character.update({
      where: { id: characterId },
      data: { personality: updatedPersonality },
    });

    return {
      reply: result.reply,
      emotionalState: result.emotionalState,
      trustLevel: updatedPersonality.trustLevel,
    };
  }

  @Get('characters/:characterId/memories')
  async getCharacterMemories(@Param('characterId') characterId: string) {
    return this.prisma.characterMemory.findMany({
      where: { characterId },
      orderBy: { occurredAt: 'desc' },
    });
  }

  // ─── SIDE STORY GENERATOR (On Demand Only) ──────────────────────────
  @Post('characters/:characterId/generate-side-story')
  async generateSideStory(@Param('characterId') characterId: string) {
    const character = await this.prisma.character.findUnique({
      where: { id: characterId },
    });
    if (!character) throw new Error('Character not found');

    const systemPrompt = `You are a Screenwriter. Write a short, engaging spin-off sidebar story beat focusing solely on "${character.name}".
    Return JSON: { "title": string, "storybeat": string }`;

    const generated = await this.runtime.runAgentJson<{ title: string; storybeat: string }>(
      { name: 'Spin-Off Generator', instructions: systemPrompt },
      `Character: ${character.name}. Traits: ${JSON.stringify(character.personality)}.`,
      this.runtime.getModel('ultra'),
    );

    await this.memory.record(characterId, {
      type: 'PREVIOUS_STORY',
      content: `Spin-Off: ${generated.title} - ${generated.storybeat}`,
      emotionalWeight: 0.5,
    });

    return generated;
  }

  // ─── AUDIENCE INTELLIGENCE (Database First) ─────────────────────────────
  @Get(':id/analytics')
  async getAnalytics(@Param('id') storyId: string) {
    const cacheKey = `analytics-${storyId}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    const story = await this.prisma.story.findUnique({
      where: { id: storyId },
    });
    if (!story) throw new Error('Story not found');

    // Retrieve simulated analytics report saved directly inside the story blueprint (storyArc)
    const storyArc = story.storyArc as any;
    let result = null;
    if (storyArc && storyArc.analytics) {
      result = storyArc.analytics;
      // Normalizing LLM output (if it outputs 0.7 for 70%)
      if (result.retentionRate && result.retentionRate <= 1) {
        result.retentionRate = parseFloat((result.retentionRate * 100).toFixed(1));
      }
    } else {
      // Fallback mockup matching metrics
      result = {
        bingeScore: 8.4,
        retentionRate: 91.2,
        viralityCoefficient: 1.45,
        emotionalCurve: [
          { scene: 'Scene 1: Introduction', intensity: 35 },
          { scene: 'Scene 2: Rising Tension', intensity: 60 },
          { scene: 'Scene 3: Plot Twist', intensity: 95 },
          { scene: 'Scene 4: Cliffhanger Climax', intensity: 85 },
        ],
        personas: [
          { name: 'Core Binger', rating: 9.2, retention: 'High', description: 'Loves deep lore & branching decisions.' },
          { name: 'Casual Listener', rating: 6.8, retention: 'Medium', description: 'Prefers linear play sheets.' },
          { name: 'Superfan Architect', rating: 9.8, retention: 'Maximum', description: 'Creates alternate branches constantly.' },
        ],
        characterPopularity: [
          { name: 'Protagonist', value: 85 },
          { name: 'Antagonist', value: 72 },
          { name: 'Sidekick Hero', value: 91 },
        ],
      };
    }

    // Merge actual telemetry data
    try {
      const calibration = await this.analyticsService.getCalibrationData(storyId);
      result.calibration = calibration;
    } catch (err) {
      this.logger.warn(`Failed to fetch calibration data: ${err.message}`);
    }

    this.cache.set(cacheKey, result, 30000);
    return result;

    // Replaced entirely above

  }

  private async getOrCreateDemoUser(): Promise<string> {
    const existing = await this.prisma.user.findUnique({ where: { email: 'demo@echoverse.ai' } });
    if (existing) return existing.id;
    const created = await this.prisma.user.create({ data: { email: 'demo@echoverse.ai', name: 'Demo User' } });
    return created.id;
  }
}
