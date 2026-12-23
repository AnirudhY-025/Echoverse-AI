import { Controller, Post, Get, Body, Param } from '@nestjs/common';
import { AnalyticsService } from './analytics.service';

@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Post('telemetry')
  async trackTelemetry(@Body() body: { events: any[] }) {
    if (!body.events || !Array.isArray(body.events)) return { success: false };

    for (const event of body.events) {
      await this.analyticsService.trackEvent({
        userId: event.userId,
        storyId: event.storyId,
        episodeId: event.episodeId,
        eventType: event.eventType,
        metadata: event.metadata,
      });
    }

    return { success: true, processed: body.events.length };
  }

  @Get('stories/:storyId/calibration')
  async getCalibration(@Param('storyId') storyId: string) {
    return this.analyticsService.getCalibrationData(storyId);
  }
}
