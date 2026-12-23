import { useEffect, useRef, useCallback } from 'react';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export function useTelemetry(storyId: string | null) {
  const queue = useRef<any[]>([]);

  const flush = useCallback(async () => {
    if (queue.current.length === 0) return;
    const eventsToProcess = [...queue.current];
    queue.current = [];

    try {
      await fetch(`${API_URL}/analytics/telemetry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ events: eventsToProcess }),
        keepalive: true, // ensure it sends even if page is closing
      });
    } catch (err) {
      console.error('Failed to flush telemetry', err);
      // put back in queue if failed
      queue.current = [...eventsToProcess, ...queue.current];
    }
  }, []);

  const track = useCallback(
    (eventType: string, metadata?: any, episodeId?: string) => {
      if (!storyId) return;

      queue.current.push({
        storyId,
        episodeId,
        eventType,
        metadata,
        // In a real app we'd fetch userId from auth context
        userId: 'demo-user',
        timestamp: Date.now(),
      });

      // Simple batching - flush if more than 3 events
      if (queue.current.length >= 3) {
        flush();
      }
    },
    [storyId, flush]
  );

  // Flush on unmount
  useEffect(() => {
    return () => {
      flush();
    };
  }, [flush]);

  return { track, flush };
}
