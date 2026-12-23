import { NextRequest, NextResponse } from "next/server";
import { produceScene } from "../../../../lib/engine/pipeline";

export const maxDuration = 300; // 5 minutes — ffmpeg mixing can be slow

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { storyTitle, logline, screenplay, voiceCasting } = body;

    if (!storyTitle && !screenplay) {
      return NextResponse.json({ error: "storyTitle or screenplay is required" }, { status: 400 });
    }

    // Build a rich prompt from the EchoVerse story data
    let prompt = "";

    if (storyTitle) {
      prompt += `Story: "${storyTitle}".\n`;
    }
    if (logline) {
      prompt += `Premise: ${logline}\n\n`;
    }

    // If we have voice casting, use it to inform character roles
    if (voiceCasting && voiceCasting.length > 0) {
      prompt += `Cast:\n`;
      voiceCasting.forEach((v: { characterName: string; voiceType: string; emotionalTone: string; characteristicsSummary: string }) => {
        prompt += `- ${v.characterName}: ${v.voiceType}. Emotional tone: ${v.emotionalTone}. ${v.characteristicsSummary}\n`;
      });
      prompt += "\n";
    }

    // If we have a screenplay, use the first scene's dialogue as context
    if (screenplay && screenplay.scenes && screenplay.scenes.length > 0) {
      const scene = screenplay.scenes[0];
      prompt += `Setting: ${scene.setting || "The opening scene"}\n\n`;
      prompt += `Dialogue to adapt into cinematic audio drama:\n`;
      scene.lines?.slice(0, 8).forEach((line: { character: string; line: string; direction?: string }) => {
        prompt += `${line.character}: "${line.line}"`;
        if (line.direction) prompt += ` [${line.direction}]`;
        prompt += "\n";
      });
    } else {
      // Fallback: just use the story premise
      prompt += `Create a cinematic 60-second audio drama scene from this story premise.`;
    }

    // Run the full production pipeline
    const scene = await produceScene(prompt);

    return NextResponse.json(scene);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[Audio Generate] Error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
