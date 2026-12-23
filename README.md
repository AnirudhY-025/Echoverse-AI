# EchoVerse AI — Backend Scaffold

> "Transform a single idea into an entire entertainment franchise using autonomous AI agents."

This is the **backend scaffold**: repo structure, DB schema, and a real
multi-agent orchestration pipeline (NestJS + OpenAI Agents SDK + Prisma
+ Postgres + Redis/WebSockets for live agent observability). It is not
a UI — see "What's not in this scaffold" below for what's next.

## Architecture

```mermaid
flowchart TD
    U[User prompt] --> API[POST /stories]
    API --> ORCH[OrchestratorService]

    ORCH --> CEO1["CEO Agent<br/>greenlight"]
    CEO1 -->|approved| SA[Story Architect]
    SA --> REV1{CEO review}
    REV1 -->|revise| SA
    REV1 -->|approved| PERSIST1[(Persist Universe + Story)]

    PERSIST1 --> CA[Character Architect]
    CA --> PERSIST2[(Persist Characters)]

    PERSIST2 --> DLG[Dialogue Agent]
    DLG -->|reads| MEM[(Character Memory)]
    DLG --> REV2{CEO review}
    REV2 -->|revise| DLG
    REV2 -->|approved| PERSIST3[(Persist Episode 1)]

    PERSIST3 --> FANOUT{{Parallel fan-out}}
    FANOUT --> VD[Voice Director]
    FANOUT --> MD[Music Director]
    FANOUT --> SD[Sound Design]
    FANOUT --> TG[Trailer Generator]
    FANOUT --> SG[Story Genome]
    FANOUT --> AS[Audience Simulator]

    ORCH -.every state change.-> BUS[AgentBus]
    BUS -.WebSocket /agent-monitor.-> UI[Agent Monitor page]
```

Every agent extends `BaseAgent`, which standardizes the
started → progress → completed/failed lifecycle and publishes each
transition onto `AgentBusService`. The `AgentMonitorGateway` subscribes
to that same bus and forwards events to whichever frontend client has
joined the `runId` room — that's the live "Agent Monitor" feed, backed
by real orchestration state rather than a scripted animation.

Agents don't call each other directly. They read/write a shared
**blackboard** (`AgentJobContext.blackboard`) that the orchestrator
threads through the pipeline — this mirrors the shared-context-whiteboard
pattern already used in the Product Intelligence Platform project, just
formalized with typed interfaces per agent.

## Folder structure

```
src/
  agents/
    base/                   BaseAgent, OpenAI Agents SDK runtime wrapper
    ceo/                    Greenlighting + quality-gate reviews
    story-architect/        Universe, seasons, world rules, endings
    character-architect/    Cast generation (main/side/villain/NPC)
    dialogue/               Screenplay writing, reads Character Memory
    voice-director/         ROADMAP — direction planning implemented, TTS synthesis TODO
    music-director/         ROADMAP — cue sheet implemented, generation TODO
    sound-design/           ROADMAP — cue sheet implemented, sourcing TODO
    trailer-generator/      ROADMAP — creative brief implemented, image/video gen TODO
    story-genome/           ROADMAP — single-episode analysis implemented, Databricks batch TODO
    audience-simulator/     ROADMAP — small-sample LLM version implemented, Databricks-scale TODO
  orchestration/
    agent-bus.service.ts    Pub/sub spine — inter-agent + Agent Monitor feed
    orchestrator.service.ts The actual production pipeline
    orchestration.module.ts
  character-memory/         Living Character Memory (Feature 1) persistence + retrieval
  story/                    REST entry point: POST /stories { prompt }
  agent-monitor/            WebSocket gateway (namespace: /agent-monitor)
  common/                   Prisma service, shared DTOs/interfaces/enums
  config/                   Typed env config
prisma/
  schema.prisma             Full data model (see "Data model" below)
  seed.ts
```

## Data model highlights

- **Universe → Story → Episode**: the continuity container hierarchy (Feature 2).
- **Character + CharacterMemory**: append-only memory ledger per
  character — conversations, promises, friendships, betrayals,
  emotional events, previous-story appearances (Feature 1). Nothing is
  ever overwritten; a character's arc is the sum of these rows.
- **TimelineEvent** has a `branchId` + `parentEventId` specifically so
  the **Story Time Machine** (Feature 3) can create a new branch on a
  "what if" edit instead of mutating history — old branches stay
  intact for comparison instead of being destroyed.
- **AgentRun + AgentMessage**: the persisted version of what streams
  live over the Agent Monitor socket — proposals, critiques, revisions,
  approvals, rejections, all timestamped and queryable after the fact.

## Setup

```bash
npm install
cp .env.example .env        # fill in OPENAI_API_KEY + DATABASE_URL at minimum
npx prisma migrate dev --name init
npm run seed
npm run start:dev
```

The API listens on `:4000` by default. Kick off a full production run:

```bash
curl -X POST http://localhost:4000/stories \
  -H "Content-Type: application/json" \
  -d '{"prompt": "A retired astronaut discovers an alien civilization beneath the ocean."}'
```

Connect a Socket.IO client to `ws://localhost:4000/agent-monitor`, emit
`subscribe` with the returned `runId`, and listen for `agent-event` to
watch the pipeline run live — that's the wiring the Agent Monitor
frontend page needs to consume.

## What's fully implemented

- CEO, Story Architect, Character Architect, Dialogue agents — real
  OpenAI Agents SDK calls, structured JSON I/O, persisted to Postgres.
- CEO critique/revision loop on the Story Architect and Dialogue
  outputs (one revision pass each) — the "agents critique each other"
  requirement, not just a description of it.
- Living Character Memory persistence + retrieval, read by the Dialogue
  Agent before it writes new lines.
- Agent Monitor WebSocket feed, backed by real pipeline state.
- Six further agents (Voice Director, Music Director, Sound Design,
  Trailer Generator, Story Genome, Audience Simulator) with real
  prompts producing real structured output (direction sheets, cue
  sheets, creative briefs) — the parts of each that require a
  non-LLM system (TTS synthesis, image/video generation, Databricks
  batch simulation) are explicitly marked `TODO` in each file rather
  than faked.

## What's not in this scaffold (by design, per this session's scope choice)

- Frontend (landing page, Story Studio, Universe Map, Timeline Editor,
  Story Time Machine UI, Audience Simulator dashboard, Entertainment
  CEO Dashboard) — none of it yet. This scaffold is backend-only.
- Auth (the `StoryController` uses a demo user — swap in real auth
  before shipping).
- TTS / image-gen / video assembly API calls — direction sheets and
  creative briefs are generated for all of them; the actual media
  generation calls are marked `TODO` at their exact wiring point in
  each agent file.
- Databricks integration for Story Genome corpus analysis and
  thousands-of-personas Audience Simulation at spec'd scale — the LLM
  versions in this scaffold are a reasonable single-request
  approximation, not the batch system described in the original spec.

## A note on `@openai/agents`

Verified against current OpenAI docs: `new Agent({ name, instructions,
model, tools })` + `await run(agent, input)` + `result.finalOutput` is
the correct current surface used in
`src/agents/base/openai-agent-runtime.service.ts`. The SDK moves fast
though, so if a future version changes it, that's the only file that
needs to change — everything downstream (all ten agents, the
orchestrator) is written against the `runAgent`/`runAgentJson`
interface, not the SDK directly. One thing this scaffold doesn't use
yet: the SDK's `tool()` helper for typed function tools — worth adding
once an agent actually needs to call out (e.g. Dialogue Agent calling
a live character-memory-search tool instead of the orchestrator
pre-fetching it).
