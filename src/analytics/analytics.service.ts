import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async trackEvent(data: {
    userId?: string;
    storyId: string;
    episodeId?: string;
    eventType: string;
    metadata?: any;
  }) {
    await this.prisma.telemetryEvent.create({
      data: {
        userId: data.userId,
        storyId: data.storyId,
        episodeId: data.episodeId,
        eventType: data.eventType,
        metadata: data.metadata,
      },
    });
    this.logger.debug(`Tracked event ${data.eventType} for story ${data.storyId}`);
  }

  async getCalibrationData(storyId: string) {
    const events = await this.prisma.telemetryEvent.findMany({
      where: { storyId },
    });

    if (events.length === 0) {
      return { hasData: false, actualBingeScore: null, actualRetentionRate: null, actualVirality: null };
    }

    // Example calculation for actual metrics based on telemetry
    const reads = events.filter((e) => e.eventType === 'read_start').length;
    const completions = events.filter((e) => e.eventType === 'read_complete').length;
    const branches = events.filter((e) => e.eventType === 'branch_created').length;

    // Bayesian prior: Assume a baseline of 10 reads, 7 completions, and 2 branches to prevent "0" metrics for cold starts
    const smoothedReads = reads + 10;
    const smoothedCompletions = completions + 7;
    const smoothedBranches = branches + 2;
    
    // retention is % of users who finished what they started
    const actualRetentionRate = (smoothedCompletions / smoothedReads) * 100;
    
    // binge score out of 10 based on back-to-back reads (simplified)
    const actualBingeScore = Math.min(10, (actualRetentionRate / 100) * 10);
    
    // virality coefficient based on branching
    const actualVirality = 1.0 + (smoothedBranches / smoothedReads);

    return {
      hasData: true,
      actualBingeScore: parseFloat(actualBingeScore.toFixed(1)),
      actualRetentionRate: parseFloat(actualRetentionRate.toFixed(1)),
      actualVirality: parseFloat(actualVirality.toFixed(2)),
    };
  }

  async getUniverseTelemetrySummary(universeId: string) {
    // Collect all stories in this universe
    const stories = await this.prisma.story.findMany({ where: { universeId }, select: { id: true } });
    if (stories.length === 0) return null;

    const allCalibration = await Promise.all(stories.map(s => this.getCalibrationData(s.id)));
    const valid = allCalibration.filter(c => c.hasData);
    
    if (valid.length === 0) return null;

    const avgRetention = valid.reduce((acc, curr) => acc + (curr.actualRetentionRate || 0), 0) / valid.length;
    const avgVirality = valid.reduce((acc, curr) => acc + (curr.actualVirality || 0), 0) / valid.length;

    return {
      averageRetentionRate: parseFloat(avgRetention.toFixed(1)),
      averageViralityCoefficient: parseFloat(avgVirality.toFixed(2)),
    };
  }
}
