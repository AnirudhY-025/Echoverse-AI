import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { directScene } from "./director";
import { performLine, generateCover, generateSceneImage } from "./media";
import { generateAmbience, generateSoundEffect } from "./atmosphere";
import { assertAudioToolsAvailable, mixScene, FFMPEG_BIN, run } from "./mixer";
import type { Scene } from "./types";

// Public media dir served at /media
const MEDIA_DIR = path.join(process.cwd(), "public", "media");

export async function produceScene(prompt: string): Promise<Scene> {
  await assertAudioToolsAvailable();

  const id = randomUUID();
  const workDir = path.join(MEDIA_DIR, "_work", id);
  await fs.mkdir(workDir, { recursive: true });
  await fs.mkdir(MEDIA_DIR, { recursive: true });

  // 1. Direct the scene (GPT-4o writes the script)
  const directed = await directScene(prompt);

  // 2. Perform voices + generate cover/SFX in parallel with ambience
  const voiceClips: { path: string; pauseMs: number; speaker: string; text: string; visualPath: string }[] = [];
  const voicePromise = (async () => {
    // Generate audio sequentially to respect ElevenLabs rate limits
    for (let i = 0; i < directed.lines.length; i++) {
      const line = directed.lines[i];
      const p = path.join(workDir, `line_${i}.mp3`);
      await performLine(line, p);
      const imgP = path.join(workDir, `img_${i}.jpg`);
      voiceClips.push({ path: p, pauseMs: line.pause_after_ms || 350, speaker: line.speaker, text: line.text, visualPath: imgP });
    }

    // Generate images with concurrency limit (e.g. 3 at a time) to prevent Pollinations from crashing/500
    for (let i = 0; i < directed.lines.length; i += 3) {
      const batch = directed.lines.slice(i, i + 3);
      await Promise.all(batch.map(async (line, idx) => {
        const globalIdx = i + idx;
        const imgP = path.join(workDir, `img_${globalIdx}.jpg`);
        try {
          if (line.visual_prompt) {
            await generateSceneImage(line.visual_prompt, imgP);
          } else {
            await generateSceneImage(directed.cover_prompt || "cinematic scene", imgP);
          }
        } catch (err) {
          console.warn(`Failed to generate image for line ${globalIdx}, will use fallback`);
        }
      }));
    }

    // Generate an absolute fallback black frame using ffmpeg
    const fallbackJpg = path.join(workDir, "fallback.jpg");
    await run(FFMPEG_BIN, ["-y", "-f", "lavfi", "-i", "color=c=black:s=1280x720:r=1", "-vframes", "1", fallbackJpg]).catch(() => {});

    // Ensure all images exist (robust fallback to prevent ffmpeg crash)
    let lastValidImg = fallbackJpg;
    for (let i = 0; i < directed.lines.length; i++) {
      const imgP = path.join(workDir, `img_${i}.jpg`);
      try {
        await fs.access(imgP);
        lastValidImg = imgP; // update last valid
      } catch {
        try {
          await fs.copyFile(lastValidImg, imgP); // copy previous successful image or absolute fallback
        } catch (e) {
          console.error("Critical error copying fallback image:", e);
        }
      }
    }
  })();

  const ambiencePath = path.join(workDir, "ambience.mp3");
  const ambiencePromise = generateAmbience(directed.ambience_prompt, ambiencePath, 22);
  const coverPromise = generateCover(directed.cover_prompt, MEDIA_DIR, id);
  const sfxPromise = Promise.all(
    (directed.sound_events || []).map(async (event, i) => {
      const sfxPath = path.join(workDir, `sfx_${i}.mp3`);
      await generateSoundEffect(event.prompt, sfxPath, event.duration_ms / 1000);
      return {
        path: sfxPath,
        lineIndex: event.line_index,
        offsetMs: event.offset_ms,
        gainDb: event.gain_db ?? -7,
      };
    })
  ).catch(() => []);

  await Promise.all([voicePromise, ambiencePromise]);
  const sfxClips = await sfxPromise;
  const coverUrl = await coverPromise;

  // 3. Mix everything together with ffmpeg
  const finalPath = path.join(MEDIA_DIR, `scene_${id}.mp3`);
  const mixedPaths = await mixScene(voiceClips, ambiencePath, finalPath, workDir, sfxClips);

  // 4. Cleanup work dir (best-effort)
  fs.rm(workDir, { recursive: true, force: true }).catch(() => {});

  return {
    id,
    title: directed.title,
    mood: directed.mood,
    ambience: directed.ambience_prompt,
    cover_url: coverUrl,
    lines: directed.lines,
    audio_url: `/media/${path.basename(mixedPaths.audioPath)}`,
    video_url: `/media/${path.basename(mixedPaths.videoPath)}`,
    subtitles_url: `/media/${path.basename(mixedPaths.subtitlesPath)}`,
    created_at: Date.now(),
  };
}
