import OpenAI from "openai";
import { promises as fs } from "fs";
import path from "path";
import type { SceneLine } from "./types";

// We don't need OpenAI here anymore since Gemini doesn't support OpenAI-compatible TTS/Image generation
const VOICE_POOL: Record<string, string> = {
  // ElevenLabs Premade Free Tier Voice IDs
  narrator: "JBFqnCBsd6RMkjVDRZzb", // George (Storyteller)
  male: "cjVigY5qzO86Huf0OWal",     // Eric (Smooth)
  female: "cgSgspJ2msm6clMCkdW9",   // Jessica (Bright)
  child: "FGY2WhTYpPnrIDTdsKH5",    // Laura (Quirky)
  villain: "pNInz6obpgDQGcFmaJgB",  // Adam (Dominant)
  default: "SAz9YHcvj6GT2YYXdXww",  // River (Neutral)
};
const voiceFor = (role?: string) => VOICE_POOL[(role || "default").toLowerCase()] || VOICE_POOL.default;

function emotionPreset(emotion = "") {
  const e = emotion.toLowerCase();
  if (e.includes("whisper")) return "Speak in a real whisper: low volume, close-mic intimacy, airy breath, and careful pauses.";
  if (e.includes("shock") || e.includes("stun")) return "Sound genuinely shocked: a tiny breath catch before the first word, uneven pacing, and disbelief in the final phrase.";
  if (e.includes("panic") || e.includes("terrified") || e.includes("fear") || e.includes("dread")) return "Use fear in the body: tense breath, slightly faster pacing, a tremble on key words, and a restrained almost-breaking voice.";
  if (e.includes("grief") || e.includes("tear") || e.includes("breaking") || e.includes("sad")) return "Sound emotionally wounded: slower pace, heavy breath, voice softening and nearly cracking without becoming melodramatic.";
  if (e.includes("joy") || e.includes("relief") || e.includes("warm")) return "Let warmth and relief into the voice: brighter tone, gentle smile, lifted energy, and a small breath of happiness.";
  if (e.includes("angry") || e.includes("furious") || e.includes("accus")) return "Use controlled anger: clipped consonants, tight jaw, sharper emphasis, and pressure building through the line.";
  if (e.includes("suspicious") || e.includes("calm")) return "Keep it restrained and watchful: quiet confidence, measured pacing, and tension under the calm.";
  return "Make the delivery emotionally specific, cinematic, and human, with natural pauses and breath.";
}

function speedForEmotion(emotion = "") {
  const e = emotion.toLowerCase();
  if (e.includes("panic") || e.includes("urgent") || e.includes("angry")) return 1.03;
  if (e.includes("grief") || e.includes("sad") || e.includes("whisper") || e.includes("dread")) return 0.9;
  if (e.includes("shock") || e.includes("stun")) return 0.94;
  return 0.97;
}

// Synthesize one line to an mp3 file. Returns the file path.
export async function performLine(line: SceneLine, outPath: string): Promise<string> {
  const voiceId = voiceFor(line.role);
  const text = line.text;
  
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
    method: "POST",
    headers: {
      "xi-api-key": process.env.ELEVENLABS_API_KEY || "",
      "Content-Type": "application/json",
      "Accept": "audio/mpeg"
    },
    body: JSON.stringify({
      text,
      model_id: "eleven_multilingual_v2",
      voice_settings: {
        stability: 0.5,
        similarity_boost: 0.75,
      }
    }),
  });

  if (!res.ok) {
    throw new Error(`ElevenLabs TTS Failed: ${await res.text()}`);
  }

  const buf = Buffer.from(await res.arrayBuffer());
  await fs.writeFile(outPath, buf);
  return outPath;
}

// Generate a cinematic image via Pollinations AI (free, no API key required)
export async function generateSceneImage(prompt: string, outPath: string): Promise<string> {
  // Inject high-fidelity style enhancers to massively improve the visual quality
  const enhancedPrompt = `${prompt}, masterpiece, 8k resolution, cinematic lighting, hyper-realistic, photorealistic, intricate details, depth of field, dramatic composition`;
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(enhancedPrompt)}?width=1280&height=720&nologo=true&seed=${Math.floor(Math.random() * 10000)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to fetch image from Pollinations");
  const buf = Buffer.from(await res.arrayBuffer());
  await fs.writeFile(outPath, buf);
  return outPath;
}

// Generate a cinematic cover image. Returns the public URL path.
export async function generateCover(coverPrompt: string, outDir: string, id: string): Promise<string> {
  try {
    const file = path.join(outDir, `cover_${id}.jpg`);
    await generateSceneImage(coverPrompt, file);
    return `/media/cover_${id}.jpg`;
  } catch (err) {
    console.warn("Cover generation failed:", err);
    return ""; // cover is a nice-to-have
  }
}
