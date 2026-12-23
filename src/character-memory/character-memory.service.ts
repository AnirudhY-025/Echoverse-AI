import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma.service';
import { MemoryType } from '@prisma/client';

export interface MemoryEntry {
  type: MemoryType;
  content: string;
  emotionalWeight?: number;
  sourceEpisodeId?: string;
}

/**
 * Every character's conversations, promises, friendships, betrayals, and
 * emotional events get written here as an append-only ledger (Feature 1:
 * Living Character Memory). Nothing is ever overwritten — a character's
 * arc is the sum of these rows, which is what lets them "continue
 * naturally" if they resurface months of in-universe time later.
 *
 * TODO(production): back retrieveRelevant() with real vector search
 * (embeddings via OPENAI_EMBEDDING_MODEL + a pgvector column or a
 * dedicated vector DB) instead of the naive recency-based query below —
 * this stub is enough to keep the Dialogue Agent pipeline working end
 * to end for the hackathon demo, but won't scale semantically.
 */
@Injectable()
export class CharacterMemoryService {
  constructor(private readonly prisma: PrismaService) {}

  async record(characterId: string, entry: MemoryEntry): Promise<void> {
    await this.prisma.characterMemory.create({
      data: {
        characterId,
        type: entry.type,
        content: entry.content,
        emotionalWeight: entry.emotionalWeight,
        sourceEpisodeId: entry.sourceEpisodeId,
      },
    });
  }

  async recordMany(characterId: string, entries: MemoryEntry[]): Promise<void> {
    if (entries.length === 0) return;
    await this.prisma.characterMemory.createMany({
      data: entries.map((e) => ({
        characterId,
        type: e.type,
        content: e.content,
        emotionalWeight: e.emotionalWeight,
        sourceEpisodeId: e.sourceEpisodeId,
      })),
    });
  }

  /** Semantic memory retrieval using local word-overlap scoring */
  async retrieveSemantic(characterId: string, queryText: string, limit = 10) {
    const allMemories = await this.prisma.characterMemory.findMany({
      where: { characterId },
      orderBy: { occurredAt: 'desc' },
    });

    if (!queryText || queryText.trim() === '') {
      return allMemories.slice(0, limit);
    }

    const stopWords = new Set(['a', 'an', 'the', 'is', 'in', 'to', 'for', 'with', 'of', 'and', 'or', 'on', 'at', 'it', 'by', 'this', 'that', 'you', 'me', 'i', 'my', 'we', 'us']);
    const tokenize = (text: string) => {
      return new Set(
        text
          .toLowerCase()
          .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?]/g, '')
          .split(/\s+/)
          .filter((w) => w.length > 1 && !stopWords.has(w))
      );
    };

    const queryTokens = tokenize(queryText);
    if (queryTokens.size === 0) {
      return allMemories.slice(0, limit);
    }

    const scored = allMemories.map((mem) => {
      const memTokens = tokenize(mem.content);
      let intersection = 0;
      for (const token of queryTokens) {
        if (memTokens.has(token)) {
          intersection++;
        }
      }
      // Overlap index: count of intersection / min(queryTokens, memTokens)
      const score = intersection > 0 ? intersection / Math.min(queryTokens.size, memTokens.size) : 0;
      return { mem, score };
    });

    // Sort by score desc, then by date desc
    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.mem.occurredAt.getTime() - a.mem.occurredAt.getTime();
    });

    return scored.slice(0, limit).map((s) => s.mem);
  }

  async retrieveRelevant(characterId: string, limit = 20) {
    return this.prisma.characterMemory.findMany({
      where: { characterId },
      orderBy: { occurredAt: 'desc' },
      take: limit,
    });
  }

  async retrieveByType(characterId: string, type: MemoryType, limit = 20) {
    return this.prisma.characterMemory.findMany({
      where: { characterId, type },
      orderBy: { occurredAt: 'desc' },
      take: limit,
    });
  }
}
