# EchoVerse AI — Frontend (Story Studio + Agent Monitor)

The two screens that make the backend's multi-agent pipeline tangible:

1. **Story Studio** (`/`) — pitch a one-line premise, kick off a real production run.
2. **Agent Monitor** (`/monitor/[runId]`) — watch the ten agents run live,
   in true pipeline order, over the backend's `/agent-monitor` WebSocket
   namespace. Nothing here is scripted or faked — every card, log line,
   and status change is a real event forwarded from `AgentBusService`
   on the backend.

## Design direction

The brief called for dark mode, glassmorphism, and an Apple/Notion/
Linear/OpenAI/Perplexity level of polish — that's followed directly.
Inside that direction, the visual language is grounded in the actual
subject (an entertainment *studio*) rather than generic dark-mode
chrome: agents render as frames on a sprocket-holed **filmstrip** in
their real run order, the live feed is styled as a **call sheet**, and
the prompt input is framed as **pitching a premise** ("Scene 01 · Take
01"). Palette: near-black `void` background, klieg-light **gold** for
approved/greenlit states, a cold **violet** for agents mid-thought, and
a screening-room **crimson** for critiques/failures — each color is
tied to a real pipeline state, not decorative. Type: Space Grotesk
(display), Inter (body), IBM Plex Mono (timestamps, run IDs, agent
notes — anything that reads as production data).

## Setup

```bash
npm install
cp .env.local.example .env.local   # point at your running backend
npm run dev
```

Requires the backend (`echoverse-ai-backend`) running on
`NEXT_PUBLIC_API_URL` (default `http://localhost:4000`) — Story Studio
calls `POST /stories`, and Agent Monitor connects to
`ws://localhost:4000/agent-monitor`.

## What's here vs. what's next

**Built:** Story Studio, Agent Monitor with live WebSocket feed,
filmstrip pipeline visualization, call-sheet activity log, per-agent
detail panel.

**Not yet built** (from the original spec's page list): Universe Map,
Timeline Editor / Story Time Machine UI, Audience Simulator dashboard,
Entertainment CEO Dashboard, auth, and the full marketing landing page
(testimonials/pricing/etc.) — Story Studio currently doubles as the
landing page. Each of those has a real data source waiting on the
backend already (e.g. `TimelineEvent.branchId` for the Time Machine,
`AudienceReport` from the Audience Simulator agent) — they're UI work
on top of endpoints/schema that already exist, not new backend design.
