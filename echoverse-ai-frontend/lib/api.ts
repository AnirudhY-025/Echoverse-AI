import { StoryCreationResponse } from './types';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export async function createStory(prompt: string): Promise<StoryCreationResponse> {
  const res = await fetch(`${API_URL}/stories`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt }),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.message?.[0] ?? body?.message ?? `Request failed (${res.status})`);
  }

  return res.json();
}

export async function getStories() {
  const res = await fetch(`${API_URL}/stories`);
  if (!res.ok) throw new Error(`Failed to load stories (${res.status})`);
  return res.json();
}

export async function getStory(storyId: string) {
  const res = await fetch(`${API_URL}/stories/${storyId}`);
  if (!res.ok) throw new Error(`Failed to load story (${res.status})`);
  return res.json();
}

export async function getUniverseMap(storyId: string) {
  const res = await fetch(`${API_URL}/stories/${storyId}/universe`);
  if (!res.ok) throw new Error(`Failed to load universe map (${res.status})`);
  return res.json();
}

export async function getRelationships(storyId: string) {
  const res = await fetch(`${API_URL}/stories/${storyId}/relationships`);
  if (!res.ok) throw new Error(`Failed to load relationships (${res.status})`);
  return res.json();
}

export async function getTimeline(storyId: string) {
  const res = await fetch(`${API_URL}/stories/${storyId}/timeline`);
  if (!res.ok) throw new Error(`Failed to load timeline (${res.status})`);
  return res.json();
}

export async function branchTimeline(storyId: string, parentEventId: string, whatIfPrompt: string) {
  const res = await fetch(`${API_URL}/stories/${storyId}/timeline/branch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ parentEventId, whatIfPrompt }),
  });
  if (!res.ok) throw new Error(`Failed to branch timeline (${res.status})`);
  return res.json();
}

export async function promoteTimelineBranch(storyId: string, eventId: string) {
  const res = await fetch(`${API_URL}/stories/${storyId}/timeline/promote-branch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ eventId }),
  });
  if (!res.ok) throw new Error(`Failed to promote timeline branch (${res.status})`);
  return res.json();
}

export async function chatWithCharacter(characterId: string, message: string) {
  const res = await fetch(`${API_URL}/stories/characters/${characterId}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
  });
  if (!res.ok) throw new Error(`Failed to chat with character (${res.status})`);
  return res.json();
}

export async function getCharacterMemories(characterId: string) {
  const res = await fetch(`${API_URL}/stories/characters/${characterId}/memories`);
  if (!res.ok) throw new Error(`Failed to load memories (${res.status})`);
  return res.json();
}

export async function generateSideStory(characterId: string) {
  const res = await fetch(`${API_URL}/stories/characters/${characterId}/generate-side-story`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error(`Failed to generate side story (${res.status})`);
  return res.json();
}

export async function getAnalytics(storyId: string) {
  const res = await fetch(`${API_URL}/stories/${storyId}/analytics`);
  if (!res.ok) throw new Error(`Failed to load analytics (${res.status})`);
  return res.json();
}

export async function generateAudio(payload: {
  storyTitle: string;
  logline?: string;
  screenplay?: unknown;
  voiceCasting?: unknown[];
}) {
  const res = await fetch(`/api/audio/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.error ?? `Audio generation failed (${res.status})`);
  }
  return res.json();
}
