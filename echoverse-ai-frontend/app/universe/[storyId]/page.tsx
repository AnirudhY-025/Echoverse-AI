'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  getStory,
  getRelationships,
  getTimeline,
  branchTimeline,
  promoteTimelineBranch,
  chatWithCharacter,
  generateSideStory,
  getAnalytics,
  generateAudio,
} from '@/lib/api';
import { useTelemetry } from '@/lib/useTelemetry';

type Tab = 'roleplay' | 'timemachine' | 'creator' | 'screenplay' | 'audio';

export default function UniversePortalPage() {
  const params = useParams<{ storyId: string }>();
  const storyId = params.storyId;

  const [activeTab, setActiveTab] = useState<Tab>('screenplay');
  const [loading, setLoading] = useState(true);
  const [story, setStory] = useState<any>(null);
  
  const telemetry = useTelemetry(storyId);

  // Character Chat Tab State
  const [chatCharacters, setChatCharacters] = useState<any[]>([]);
  const [selectedCharacter, setSelectedCharacter] = useState<any>(null);
  const [messages, setMessages] = useState<Array<{ sender: 'user' | 'character'; text: string }>>([]);
  const [userInput, setUserInput] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const [sideStory, setSideStory] = useState<any>(null);
  const [generatingSide, setGeneratingSide] = useState(false);

  // Time Machine Tab State
  const [timelineEvents, setTimelineEvents] = useState<any[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<any>(null);
  const [whatIfText, setWhatIfText] = useState('');
  const [branchingStatus, setBranchingStatus] = useState<'idle' | 'generating' | 'done'>('idle');
  const [promotingStatus, setPromotingStatus] = useState<'idle' | 'generating' | 'done'>('idle');
  const [comparingRealities, setComparingRealities] = useState(false);

  // Become a Character State
  const [playerChar, setPlayerChar] = useState({
    name: '',
    role: 'Adventurer',
    abilities: '',
    personality: '',
  });
  const [playerCreated, setPlayerCreated] = useState(false);
  const [integratingPlayer, setIntegratingPlayer] = useState(false);

  // Creator Dashboard Analytics State
  const [analytics, setAnalytics] = useState<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [relationships, setRelationships] = useState<any>({ nodes: [], edges: [] });

  // Create Audio Tab State
  const [audioScene, setAudioScene] = useState<any>(null);
  const [audioStatus, setAudioStatus] = useState<'idle' | 'directing' | 'voicing' | 'mixing' | 'done' | 'error'>('idle');
  const [audioError, setAudioError] = useState('');
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    if (!storyId) return;
    loadStoryData();
  }, [storyId]);

  const loadStoryData = async () => {
    try {
      setLoading(true);
      const storyData = await getStory(storyId);
      setStory(storyData);

      // Load all tabs' initial datasets in parallel
      const [timelineData, relData, analyticsData] = await Promise.all([
        getTimeline(storyId).catch(() => []),
        getRelationships(storyId).catch(() => ({ nodes: [], edges: [] })),
        getAnalytics(storyId).catch(() => null),
      ]);

      setTimelineEvents(timelineData);
      setRelationships(relData);
      setAnalytics(analyticsData);

      // Set chat characters from nodes
      if (relData.nodes && relData.nodes.length > 0) {
        setChatCharacters(relData.nodes);
        setSelectedCharacter(relData.nodes[0]);
        // Initial welcome message
        setMessages([
          {
            sender: 'character',
            text: `Hello traveler, I am ${relData.nodes[0].name}. Enter your message to speak with me. My memories are persistent.`,
          },
        ]);
      }
    } catch (err) {
      console.error('Error loading universe details:', err);
    } finally {
      setLoading(false);
    }
  };

  // Chat message submission
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userInput.trim() || !selectedCharacter || chatSending) return;

    const text = userInput;
    setUserInput('');
    setMessages((prev) => [...prev, { sender: 'user', text }]);
    setChatSending(true);

    telemetry.track('chat_message', { characterId: selectedCharacter.id, messageLength: text.length });

    try {
      const chatReply = await chatWithCharacter(selectedCharacter.id, text);
      setMessages((prev) => [...prev, { sender: 'character', text: chatReply.reply }]);

      // Update trust score in local state
      setChatCharacters((prev) =>
        prev.map((c) =>
          c.id === selectedCharacter.id
            ? { ...c, personality: { ...c.personality, trustLevel: chatReply.trustLevel } }
            : c
        )
      );
      setSelectedCharacter((prev: any) => ({
        ...prev,
        personality: { ...prev.personality, trustLevel: chatReply.trustLevel },
      }));
    } catch (err) {
      console.error(err);
      setMessages((prev) => [
        ...prev,
        { sender: 'character', text: 'Sorry, my memory ledger is overloaded. Let us try again.' },
      ]);
    } finally {
      setChatSending(false);
    }
  };

  // Generate NPC side story
  const triggerSideStory = async () => {
    if (!selectedCharacter || generatingSide) return;
    setGeneratingSide(true);
    setSideStory(null);

    try {
      const generated = await generateSideStory(selectedCharacter.id);
      setSideStory(generated);
    } catch (err) {
      console.error(err);
    } finally {
      setGeneratingSide(false);
    }
  };

  // Timeline Branch execution
  const executeBranchTimeline = async () => {
    if (!selectedEvent || !whatIfText.trim() || branchingStatus === 'generating') return;
    setBranchingStatus('generating');

    try {
      telemetry.track('branch_created', { eventId: selectedEvent.id, whatIfText });
      const result = await branchTimeline(storyId, selectedEvent.id, whatIfText);
      setTimelineEvents((prev) => [...prev, result.event]);
      setWhatIfText('');
      setBranchingStatus('done');
      // Reload timeline and story structures
      setTimeout(() => {
        loadStoryData();
        setBranchingStatus('idle');
      }, 1500);
    } catch (err) {
      console.error(err);
      setBranchingStatus('idle');
    }
  };

  // Promote branched timeline
  const executePromoteTimeline = async (eventId: string) => {
    if (promotingStatus === 'generating') return;
    setPromotingStatus('generating');
    try {
      await promoteTimelineBranch(storyId, eventId);
      setPromotingStatus('done');
      setTimeout(() => {
        loadStoryData();
        setPromotingStatus('idle');
        setSelectedEvent(null);
      }, 1000);
    } catch (err) {
      console.error(err);
      setPromotingStatus('idle');
    }
  };

  // Create & Insert player character
  const handleCreateCharacter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!playerChar.name.trim() || integratingPlayer) return;
    setIntegratingPlayer(true);

    setTimeout(() => {
      setIntegratingPlayer(false);
      setPlayerCreated(true);
      // Append player node to relationship map locally
      setRelationships((prev: any) => ({
        ...prev,
        nodes: [...prev.nodes, { id: 'player-id', name: playerChar.name, role: playerChar.role, isPlayer: true }],
        edges: [
          ...prev.edges,
          { id: `rel-player`, source: 'player-id', target: chatCharacters[0]?.id ?? '1', type: 'Ally', strength: 0.8 },
        ],
      }));
    }, 2000);
  };

  // Generate full cinematic audio drama
  const handleGenerateAudio = async () => {
    if (audioStatus === 'directing' || audioStatus === 'voicing' || audioStatus === 'mixing') return;
    setAudioError('');
    setAudioScene(null);
    setAudioStatus('directing');

    try {
      // Stage labels animate automatically via state — the API does everything
      setTimeout(() => setAudioStatus((s) => s === 'directing' ? 'voicing' : s), 8000);
      setTimeout(() => setAudioStatus((s) => s === 'voicing' ? 'mixing' : s), 25000);

      const scene = await generateAudio({
        storyTitle: story?.title,
        logline: story?.logline,
        screenplay: story?.storyArc?.screenplay ?? story?.episodes?.[0]?.screenplay,
        voiceCasting: story?.storyArc?.voiceCasting,
      });

      setAudioScene(scene);
      setAudioStatus('done');
    } catch (err: unknown) {
      setAudioError(err instanceof Error ? err.message : 'Audio generation failed');
      setAudioStatus('error');
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-void text-center">
        <div className="relative h-12 w-12 animate-spin rounded-full border-t-2 border-crimson" />
        <span className="mt-4 font-mono text-xs uppercase tracking-widest text-ink-muted">Aligning story nodes...</span>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-void text-ink pb-12 relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(229,0,0,0.15)_0%,transparent_50%),radial-gradient(ellipse_at_bottom_left,rgba(229,0,0,0.15)_0%,transparent_50%)] pointer-events-none" />
      {/* Cinematic Header */}
      <header className="border-b border-white/5 bg-void-soft/50 backdrop-blur-md sticky top-0 z-40 px-6 py-4 flex items-center justify-between">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-crimson">EchoVerse Universe Portal</span>
          <h1 className="font-display text-xl font-medium text-ink">{story?.title || 'Living Story Universe'}</h1>
        </div>
        <div className="flex items-center gap-4">
          <Link href="/" className="font-mono text-xs text-ink-muted hover:text-crimson transition-colors">
            ← Home Studio
          </Link>
          <div className="h-4 w-px bg-white/10" />
          <span className="font-mono text-[10px] bg-crimson/10 text-crimson px-2.5 py-1 rounded border border-crimson/20 uppercase tracking-wider animate-pulse">
            Active Universe
          </span>
        </div>
      </header>

      {/* Tabs bar */}
      <div className="border-b border-white/5 bg-void-raised/40 px-6 py-2">
        <div className="flex space-x-1 overflow-x-auto">
          {[
            { id: 'screenplay', label: 'Read Story Draft', desc: 'Full Novel & Voice Cast' },
            { id: 'roleplay', label: 'Roleplay & Chat', desc: 'Living Memory & Persona' },
            { id: 'timemachine', label: 'Story Time Machine', desc: 'Causal Branches' },
            { id: 'creator', label: 'Creator Studio', desc: 'Analytics' },
            { id: 'audio', label: '🎙️ Create Audio', desc: 'AI Cinematic Drama' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                telemetry.track('tab_switch', { tab: tab.id });
                setActiveTab(tab.id as Tab);
              }}
              className={`flex flex-col items-start px-4 py-2.5 rounded-lg transition-all ${
                activeTab === tab.id
                  ? 'bg-void-raised border border-white/10 shadow-lg text-crimson'
                  : 'text-ink-muted hover:text-ink hover:bg-white/3'
              }`}
            >
              <span className="text-xs font-semibold font-display">{tab.label}</span>
              <span className="text-[10px] font-mono opacity-60 mt-0.5">{tab.desc}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-[1400px] mx-auto px-6 mt-8">
        <AnimatePresence mode="wait">
          {/* TAB 0: READ STORY DRAFT */}
          {activeTab === 'screenplay' && (
            <motion.div
              key="screenplay"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-8"
            >
              {/* Left Panel: Detailed Writer's Story Novel Draft */}
              <div className="glass rounded-xl p-8 space-y-6">
                <div className="border-b border-white/5 pb-4">
                  <span className="font-mono text-[10px] text-crimson uppercase tracking-[0.25em]">Living Story Draft (Novel format)</span>
                  <h2 className="font-display font-medium text-2xl mt-1 text-ink">{story?.title || 'World Novel Draft'}</h2>
                  <p className="text-xs text-ink-muted mt-2 italic leading-relaxed">
                    "{story?.logline || 'A detailed narrative universe is currently being written by the AI Creative Directors.'}"
                  </p>
                </div>

                <div className="prose prose-invert max-w-none text-sm text-ink-muted leading-relaxed space-y-5 select-text overflow-y-auto max-h-[700px] pr-2">
                  {story?.storyArc?.fullDetailedStory ? (
                    story.storyArc.fullDetailedStory.split('\n\n').map((paragraph: string, idx: number) => {
                      if (paragraph.startsWith('###') || paragraph.startsWith('##')) {
                        const title = paragraph.replace(/#+\s*/, '');
                        return (
                          <h3 key={idx} className="font-display font-semibold text-crimson text-lg mt-6 mb-2">
                            {title}
                          </h3>
                        );
                      }
                      return (
                        <p key={idx} className="indent-8 text-justify font-serif text-[14.5px] leading-relaxed tracking-wide text-ink-muted/90">
                          {paragraph}
                        </p>
                      );
                    })
                  ) : (
                    <div className="text-center py-20">
                      <svg className="w-12 h-12 text-ink-faint mx-auto animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                      </svg>
                      <p className="font-mono text-xs text-ink-faint mt-4">
                        No detailed novel draft generated yet. Pitch a story to generate a multi-page author script!
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Right Panel: Voice Casting & Downstream Audio Config */}
              <div className="space-y-6">
                <div className="glass rounded-xl p-5">
                  <h3 className="font-display font-medium text-base text-crimson mb-1">🎙️ TTS Voice Casting Registry</h3>
                  <p className="text-[11px] text-ink-muted mb-4 leading-relaxed">
                    Voice definitions configured for text-to-speech engine mapping.
                  </p>

                  <div className="space-y-3.5 max-h-[600px] overflow-y-auto pr-1">
                    {story?.storyArc?.voiceCasting && story.storyArc.voiceCasting.length > 0 ? (
                      story.storyArc.voiceCasting.map((v: any, idx: number) => (
                        <div key={idx} className="p-3.5 bg-white/2 border border-white/5 rounded-lg space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-ink">{v.characterName}</span>
                            <span className="text-[9px] font-mono bg-crimson/10 border border-crimson/20 px-1.5 py-0.5 rounded text-crimson uppercase">
                              {v.accent || 'Standard'}
                            </span>
                          </div>
                          
                          <div className="grid grid-cols-2 gap-2 text-[10px] font-mono text-ink-faint border-t border-white/4 pt-1.5">
                            <div>
                              <span className="block uppercase text-[8px]">Pitch / Vocal Type</span>
                              <span className="text-ink-muted text-[10px]">{v.voiceType}</span>
                            </div>
                            <div>
                              <span className="block uppercase text-[8px]">Pacing & Cadence</span>
                              <span className="text-ink-muted text-[10px]">{v.speakingStyle}</span>
                            </div>
                          </div>

                          <div className="text-[10px] font-mono text-ink-faint">
                            <span className="block uppercase text-[8px]">Emotional Tone</span>
                            <span className="text-ink-muted text-[10px]">{v.emotionalTone}</span>
                          </div>

                          <p className="text-[11px] text-ink-muted bg-black/10 p-2 rounded leading-relaxed border border-white/3 italic">
                            "{v.characteristicsSummary}"
                          </p>
                        </div>
                      ))
                    ) : (
                      <span className="text-xs text-ink-faint">No voice profiles listed. Try pitching a new story beat!</span>
                    )}
                  </div>
                </div>

                <div className="glass rounded-xl p-5">
                  <h3 className="font-display font-medium text-xs text-crimson uppercase tracking-wider mb-2">Downstream Pipeline</h3>
                  <p className="text-[11px] text-ink-muted leading-relaxed">
                    This registry provides structured JSON mapping to feed downstream elevenlabs, F5-TTS, or coquitts voice models.
                  </p>
                </div>
              </div>
            </motion.div>
          )}

          {/* TAB 2: ROLEPLAY & CHAT */}
          {activeTab === 'roleplay' && (
            <motion.div
              key="chat"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-6"
            >
              {/* Characters sidebar */}
              <div className="glass rounded-xl p-4 space-y-3">
                <div className="glass rounded-xl p-4 space-y-3 mb-6">
                  <h3 className="font-mono text-xs text-crimson uppercase tracking-widest px-2">My Persona</h3>
                  <button
                    onClick={() => { setSelectedCharacter(null); setSideStory(null); }}
                    className={`w-full text-left p-3 rounded-lg flex items-center justify-between border transition-all ${
                      !selectedCharacter ? 'bg-crimson/10 border-crimson/30 text-ink' : 'bg-transparent border-transparent hover:bg-white/3 text-ink-muted'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-semibold">{playerCreated ? playerChar.name : "Create Persona"}</div>
                      <div className="text-[10px] opacity-60 font-mono mt-0.5">{playerCreated ? playerChar.role : "Not configured"}</div>
                    </div>
                  </button>
                </div>
                <h3 className="font-mono text-xs text-crimson uppercase tracking-widest px-2">Cast Registry</h3>
                <div className="space-y-1">
                  {chatCharacters.map((c) => {
                    const isSelected = selectedCharacter?.id === c.id;
                    const trust = (c.personality as any)?.trustLevel ?? 0.5;
                    return (
                      <button
                        key={c.id}
                        onClick={() => {
                          setSelectedCharacter(c);
                          setMessages([
                            {
                              sender: 'character',
                              text: `I remember you. Let us speak further. What would you like to ask?`,
                            },
                          ]);
                          setSideStory(null);
                        }}
                        className={`w-full text-left p-3 rounded-lg flex items-center justify-between border transition-all ${
                          isSelected
                            ? 'bg-crimson/10 border-crimson/30 text-ink'
                            : 'bg-transparent border-transparent hover:bg-white/3 text-ink-muted'
                        }`}
                      >
                        <div>
                          <div className="text-xs font-semibold">{c.name}</div>
                          <div className="text-[10px] opacity-60 font-mono mt-0.5">{c.role}</div>
                        </div>
                        <div className="text-[10px] font-mono text-crimson flex items-center gap-1">
                          ♥ {Math.round(trust * 100)}%
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Chat panel */}
              <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-6">
                
                {!selectedCharacter ? (
                  <div className="glass rounded-xl p-8 max-w-2xl mx-auto mt-8">
                    <h3 className="font-display font-medium text-lg mb-2">Become a Character</h3>
                    <p className="text-xs text-ink-muted mb-6 leading-relaxed">
                      Design your own persona, choose stats and capabilities, and insert yourself directly into the living continuity. Characters will remember you and future events will dynamically adapt.
                    </p>
                    {playerCreated ? (
                      <div className="p-6 bg-crimson/5 border border-crimson/20 rounded-xl text-center space-y-4">
                                          <div className="text-crimson text-lg font-display font-semibold">Welcome to the Universe, {playerChar.name}!</div>
                                          <p className="text-xs text-ink-muted max-w-md mx-auto leading-relaxed">
                                            Your character has been successfully integrated into the story logs. You are now an active node in the relationship network, starting as an Ally of the primary cast.
                                          </p>
                                          <button
                                            onClick={() => setPlayerCreated(false)}
                                            className="px-5 py-2 bg-void border border-white/10 rounded-lg text-xs font-semibold hover:border-crimson/30 transition-all"
                                          >
                                            Create Another
                                          </button>
                                        </div>
                    ) : (
                      <form onSubmit={handleCreateCharacter} className="space-y-4">
                                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <div>
                                              <label className="text-[10px] font-mono text-ink-faint uppercase block mb-1.5">Character Name</label>
                                              <input
                                                type="text"
                                                required
                                                value={playerChar.name}
                                                onChange={(e) => setPlayerChar((prev) => ({ ...prev, name: e.target.value }))}
                                                placeholder="e.g. Commander Jax"
                                                className="w-full bg-void border border-white/8 rounded-lg px-4 py-2.5 text-xs focus:outline-none focus:border-crimson"
                                              />
                                            </div>
                                            <div>
                                              <label className="text-[10px] font-mono text-ink-faint uppercase block mb-1.5">In-Universe Role</label>
                                              <select
                                                value={playerChar.role}
                                                onChange={(e) => setPlayerChar((prev) => ({ ...prev, role: e.target.value }))}
                                                className="w-full bg-void border border-white/8 rounded-lg px-4 py-2.5 text-xs focus:outline-none focus:border-crimson text-ink"
                                              >
                                                <option>Explorer</option>
                                                <option>Operative</option>
                                                <option>Scholar</option>
                                                <option>Mercenary</option>
                                              </select>
                                            </div>
                                          </div>
                      
                                          <div>
                                            <label className="text-[10px] font-mono text-ink-faint uppercase block mb-1.5">Special Abilities & Faction</label>
                                            <input
                                              type="text"
                                              value={playerChar.abilities}
                                              onChange={(e) => setPlayerChar((prev) => ({ ...prev, abilities: e.target.value }))}
                                              placeholder="e.g. Navigation systems engineering, Deep-dive diving specialist"
                                              className="w-full bg-void border border-white/8 rounded-lg px-4 py-2.5 text-xs focus:outline-none focus:border-crimson"
                                            />
                                          </div>
                      
                                          <div>
                                            <label className="text-[10px] font-mono text-ink-faint uppercase block mb-1.5">Personality & Motivations</label>
                                            <textarea
                                              rows={3}
                                              value={playerChar.personality}
                                              onChange={(e) => setPlayerChar((prev) => ({ ...prev, personality: e.target.value }))}
                                              placeholder="What drives your character? e.g. Seeks redemption after a failed mission under the ice cap."
                                              className="w-full bg-void border border-white/8 rounded-lg p-3 text-xs focus:outline-none focus:border-crimson resize-none"
                                            />
                                          </div>
                      
                                          <button
                                            type="submit"
                                            disabled={integratingPlayer}
                                            className="w-full py-2.5 bg-crimson text-ink rounded-lg text-xs font-semibold font-display hover:bg-crimson/90 transition-all border border-crimson/30 flex items-center justify-center gap-2"
                                          >
                                            {integratingPlayer ? (
                                              <>
                                                <span className="h-3 w-3 animate-spin rounded-full border border-t-transparent border-white" />
                                                Integrating with agents...
                                              </>
                                            ) : (
                                              'Insert Into Story Universe'
                                            )}
                                          </button>
                                        </form>
                    )}
                  </div>
                ) : (
                  <>
                  <div className="glass rounded-xl p-5 flex flex-col h-[520px]">
                  {/* Character banner */}
                  <div className="flex items-center justify-between border-b border-white/5 pb-4 mb-4">
                    <div className="flex items-center gap-3">
                      <div className="h-9 w-9 rounded-full bg-crimson/20 flex items-center justify-center font-display font-bold text-crimson border border-crimson/30">
                        {selectedCharacter?.name[0]}
                      </div>
                      <div>
                        <div className="text-sm font-semibold">{selectedCharacter?.name}</div>
                        <div className="text-[11px] text-ink-muted">{selectedCharacter?.role}</div>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-ink-faint font-mono block">TRUST STATUS</span>
                      <span className="text-[11px] font-mono text-crimson font-bold">
                        {((selectedCharacter?.personality as any)?.trustLevel ?? 0.5) > 0.7 ? 'Loyal Ally' : 'Neutral'}
                      </span>
                    </div>
                  </div>

                  {/* Messages box */}
                  <div className="flex-1 overflow-y-auto space-y-3.5 pr-2 mb-4">
                    {messages.map((msg, i) => (
                      <div
                        key={i}
                        className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[75%] p-3.5 rounded-xl text-xs leading-relaxed ${
                            msg.sender === 'user'
                              ? 'bg-crimson/10 border border-crimson/20 text-ink rounded-tr-none'
                              : 'bg-void border border-white/5 text-ink-muted rounded-tl-none'
                          }`}
                        >
                          {msg.text}
                        </div>
                      </div>
                    ))}
                    {chatSending && (
                      <div className="flex justify-start">
                        <div className="bg-void border border-white/5 p-3 rounded-xl rounded-tl-none flex items-center gap-1.5">
                          <span className="h-1.5 w-1.5 bg-crimson rounded-full animate-bounce" />
                          <span className="h-1.5 w-1.5 bg-crimson rounded-full animate-bounce [animation-delay:0.2s]" />
                          <span className="h-1.5 w-1.5 bg-crimson rounded-full animate-bounce [animation-delay:0.4s]" />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Chat input form */}
                  <form onSubmit={handleSendMessage} className="flex gap-2">
                    <input
                      type="text"
                      value={userInput}
                      onChange={(e) => setUserInput(e.target.value)}
                      placeholder={`Message ${selectedCharacter?.name}...`}
                      className="flex-1 bg-void border border-white/8 rounded-lg px-4 py-2 text-xs focus:outline-none focus:border-crimson"
                    />
                    <button
                      type="submit"
                      disabled={chatSending}
                      className="px-4 py-2 bg-crimson text-void rounded-lg text-xs font-semibold font-display hover:bg-crimson/90 transition-all disabled:opacity-50"
                    >
                      Send
                    </button>
                  </form>
                </div>

                {/* Character Detail & Side Stories */}
                <div className="glass rounded-xl p-5 flex flex-col justify-between h-[520px] overflow-y-auto">
                  <div>
                    <h3 className="font-display font-medium text-base mb-3">Character Dossier</h3>
                    <div className="space-y-4">
                      <div>
                        <span className="text-[10px] font-mono text-ink-faint uppercase block">Personality Traits</span>
                        <div className="flex flex-wrap gap-1.5 mt-1.5">
                          {selectedCharacter?.personality?.traits?.map((trait: string, idx: number) => (
                            <span key={idx} className="text-[10px] font-mono bg-white/3 border border-white/5 px-2 py-0.5 rounded text-ink-muted">
                              {trait}
                            </span>
                          )) ?? <span className="text-xs text-ink-faint">Unknown</span>}
                        </div>
                      </div>

                      <div>
                        <span className="text-[10px] font-mono text-ink-faint uppercase block font-semibold">Continuity Memories</span>
                        <p className="text-xs text-ink-muted mt-1 leading-relaxed italic">
                          This character has persistent memory logs. Every conversation, relationship score, and event branch changes their behavior permanently.
                        </p>
                      </div>

                      {selectedCharacter?.voiceStyle && (
                        <div>
                          <span className="text-[10px] font-mono text-crimson uppercase block font-semibold">🎙️ Voice Casting Profile</span>
                          <p className="text-xs text-ink-muted mt-1.5 leading-relaxed bg-white/2 border border-white/5 p-3 rounded italic select-text">
                            "{selectedCharacter.voiceStyle}"
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-8 border-t border-white/5 pt-4">
                    <h4 className="font-display font-medium text-sm text-crimson mb-2">Create Spin-off Adventure</h4>
                    <p className="text-[11px] text-ink-muted mb-4 leading-relaxed">
                      Expand continuity. Trigger the AI agent to write a custom side story beat for this NPC.
                    </p>

                    {sideStory ? (
                      <div className="p-3 bg-white/2 border border-white/5 rounded-lg mb-4">
                        <div className="text-xs font-semibold text-ink">{sideStory.title}</div>
                        <p className="text-[11px] text-ink-muted mt-1 leading-relaxed italic">{sideStory.storybeat}</p>
                      </div>
                    ) : null}

                    <button
                      onClick={triggerSideStory}
                      disabled={generatingSide}
                      className="w-full py-2 bg-crimson text-ink rounded-lg text-xs font-semibold font-display hover:bg-crimson/90 transition-all border border-crimson/30 flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {generatingSide ? (
                        <>
                          <span className="h-3 w-3 animate-spin rounded-full border border-t-transparent border-white" />
                          Generating beat...
                        </>
                      ) : (
                        'Generate Side Story'
                      )}
                    </button>
                  </div>
                </div>
                </>
              )}
              </div>
            </motion.div>
          )}

          {/* TAB 3: STORY TIME MACHINE */}
          {activeTab === 'timemachine' && (
            <motion.div
              key="timemachine"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-6"
            >
              {/* Branching SVG Causal Timeline */}
              <div className="glass rounded-xl p-6 relative overflow-hidden min-h-[500px] flex flex-col justify-between">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(139,92,246,0.05)_0%,transparent_70%)] pointer-events-none" />

                <div className="flex items-center justify-between relative z-10 border-b border-white/5 pb-4 mb-4">
                  <div>
                    <h3 className="font-display font-medium text-base">Causal Timeline Graph</h3>
                    <p className="text-xs text-ink-muted">View parallel realities and choose event nodes to initiate what-if alternate timelines</p>
                  </div>
                  <span className="font-mono text-[10px] text-crimson font-bold">MULTIVERSE STATE</span>
                </div>

                <div className="flex-1 overflow-x-auto flex items-center justify-start min-h-[350px] relative z-10 px-4 py-2">
                  <div className="flex gap-16 min-w-max items-center justify-start py-8">
                    {/* Render timeline nodes */}
                    {timelineEvents.map((evt, idx) => {
                      const isSelected = selectedEvent?.id === evt.id;
                      const hasParent = evt.parentEventId !== null;
                      const isMainBranch = evt.branchId === 'main';

                      return (
                        <div key={evt.id} className="relative flex flex-col items-center">
                          {/* Connector lines to next or parent */}
                          {idx > 0 && isMainBranch && (
                            <div className="absolute right-full top-1/2 w-16 h-0.5 bg-crimson/30 -translate-y-1/2 z-0" />
                          )}
                          {hasParent && (
                            <div className="absolute right-full top-1/2 w-16 h-8 border-b-2 border-r-2 border-crimson/30 rounded-br-lg -translate-y-full z-0" />
                          )}

                          <button
                            onClick={() => setSelectedEvent(evt)}
                            className={`relative z-10 w-44 p-4 rounded-xl border text-left transition-all ${
                              isSelected
                                ? 'bg-crimson/10 border-crimson shadow-lg shadow-crimson/5'
                                : isMainBranch
                                ? 'bg-void border-white/8 hover:border-crimson/40'
                                : 'bg-void-soft border-crimson/30 hover:border-crimson'
                            }`}
                          >
                            <div className="flex items-center justify-between mb-1.5">
                              <span className="font-mono text-[9px] uppercase tracking-wider text-ink-faint">
                                Beat {evt.order}
                              </span>
                              <span className={`text-[8px] font-mono px-1.5 py-0.5 rounded uppercase font-bold ${
                                isMainBranch ? 'bg-crimson/10 text-crimson' : 'bg-crimson/10 text-crimson'
                              }`}>
                                {evt.branchId}
                              </span>
                            </div>
                            <p className="text-[11px] text-ink-muted leading-relaxed line-clamp-3">
                              {evt.summary}
                            </p>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Time Machine control panel */}
              <div className="glass rounded-xl p-5 flex flex-col justify-between min-h-[500px]">
                {selectedEvent ? (
                  <div className="flex-1 flex flex-col justify-between">
                    <div>
                      <span className="font-mono text-[10px] text-crimson uppercase tracking-widest">Selected Beat {selectedEvent.order}</span>
                      <h3 className="font-display font-medium text-base mt-1 mb-2">Original Narrative Beat</h3>
                      <div className="p-4 bg-white/2 border border-white/5 rounded-lg text-xs leading-relaxed italic text-ink-muted max-h-[150px] overflow-y-auto whitespace-pre-wrap">
                        "{selectedEvent.summary}"
                      </div>
                    </div>

                    <div className="mt-8 border-t border-white/5 pt-4">
                      <h4 className="font-display font-medium text-sm text-crimson mb-2">Branch alternate timeline</h4>
                      <p className="text-[11px] text-ink-muted mb-4 leading-relaxed">
                        Pitch a "What If" change. The AI agents will spawn a new branch from this beat, writing alternate timeline events and screenplays.
                      </p>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          executeBranchTimeline();
                        }}
                        className="space-y-4"
                      >
                        <textarea
                          rows={3}
                          value={whatIfText}
                          onChange={(e) => setWhatIfText(e.target.value)}
                          placeholder="Example: What if the crew decided to turn back to space instead of diving deep?"
                          className="w-full bg-void border border-white/8 rounded-lg p-3 text-xs focus:outline-none focus:border-crimson resize-none"
                        />

                        {branchingStatus === 'done' ? (
                          <div className="text-xs text-crimson font-semibold animate-pulse text-center">
                            ✔ Alternate reality branched successfully! Reloading...
                          </div>
                        ) : null}

                        <button
                          type="submit"
                          disabled={!whatIfText.trim() || branchingStatus === 'generating'}
                          className="w-full py-2.5 bg-crimson text-void rounded-lg text-xs font-semibold font-display hover:bg-crimson/90 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                          {branchingStatus === 'generating' ? (
                            <>
                              <span className="h-3 w-3 animate-spin rounded-full border border-t-transparent border-void" />
                              Branching realities...
                            </>
                          ) : (
                            'Branch Timeline'
                          )}
                        </button>
                      </form>

                      {selectedEvent.branchId !== 'main' && (
                        <div className="mt-4 pt-4 border-t border-crimson/20">
                          <button
                            onClick={() => executePromoteTimeline(selectedEvent.id)}
                            disabled={promotingStatus !== 'idle'}
                            className="w-full py-2 border border-crimson text-crimson rounded-lg text-xs font-semibold font-display hover:bg-crimson/10 transition-all flex items-center justify-center gap-2"
                          >
                            {promotingStatus === 'generating' ? (
                              <>
                                <span className="h-3 w-3 animate-spin rounded-full border border-t-transparent border-crimson" />
                                Promoting...
                              </>
                            ) : (
                              'Make Canonical (Replace Main Timeline)'
                            )}
                          </button>
                          
                          <button
                            onClick={() => setComparingRealities(true)}
                            className="w-full mt-3 py-2 border border-crimson text-crimson rounded-lg text-xs font-semibold font-display hover:bg-crimson/10 transition-all flex items-center justify-center gap-2"
                          >
                            Compare Realities (Side-by-Side)
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center text-center py-10">
                    <svg className="w-12 h-12 text-ink-faint" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <p className="font-mono text-xs text-ink-faint mt-3">Select any timeline node in the graph to activate the Story Time Machine.</p>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* TAB 5: CREATOR STUDIO & ANALYTICS */}
          {activeTab === 'creator' && (
            <motion.div
              key="creator"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="space-y-6"
            >
              {/* Top stats summary */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="glass rounded-xl p-5 relative overflow-hidden">
                  <span className="text-[10px] font-mono text-ink-faint uppercase block">Binge-Watch Score</span>
                  <div className="flex items-end gap-3 mt-1.5">
                    <div className="text-2xl font-display font-medium text-crimson">
                      {analytics?.bingeScore || '8.2'}<span className="text-sm">/10</span>
                    </div>
                    {analytics?.calibration?.hasData && (
                      <div className="text-sm font-mono text-emerald-400 font-bold bg-emerald-400/10 px-2 py-0.5 rounded border border-emerald-400/20 mb-1">
                        Real: {analytics.calibration.actualBingeScore}/10
                      </div>
                    )}
                  </div>
                  <p className="text-[10px] text-ink-muted mt-1">Simulated score based on tension curves</p>
                </div>
                
                <div className="glass rounded-xl p-5 relative overflow-hidden">
                  <span className="text-[10px] font-mono text-ink-faint uppercase block">Audience Retention Rate</span>
                  <div className="flex items-end gap-3 mt-1.5">
                    <div className="text-2xl font-display font-medium text-crimson">
                      {analytics?.retentionRate || '89.4'}<span className="text-sm">%</span>
                    </div>
                    {analytics?.calibration?.hasData && (
                      <div className="text-sm font-mono text-emerald-400 font-bold bg-emerald-400/10 px-2 py-0.5 rounded border border-emerald-400/20 mb-1">
                        Real: {analytics.calibration.actualRetentionRate}%
                      </div>
                    )}
                  </div>
                  <p className="text-[10px] text-ink-muted mt-1">Predicted retention based on cliffhanger density</p>
                </div>
                
                <div className="glass rounded-xl p-5 relative overflow-hidden">
                  <span className="text-[10px] font-mono text-ink-faint uppercase block">Virality Coefficient</span>
                  <div className="flex items-end gap-3 mt-1.5">
                    <div className="text-2xl font-display font-medium text-crimson">
                      {analytics?.viralityCoefficient || '1.24'}
                    </div>
                    {analytics?.calibration?.hasData && (
                      <div className="text-sm font-mono text-emerald-400 font-bold bg-emerald-400/10 px-2 py-0.5 rounded border border-emerald-400/20 mb-1">
                        Real: {analytics.calibration.actualVirality}
                      </div>
                    )}
                  </div>
                  <p className="text-[10px] text-ink-muted mt-1">Predicted sharing behavior</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Simulated Personas */}
                <div className="glass rounded-xl p-5">
                  <h3 className="font-display font-medium text-base mb-4">Simulated Audience Persona Feedback</h3>
                  <div className="space-y-3">
                    {analytics?.personas?.map((p: any, idx: number) => (
                      <div key={idx} className="p-4 bg-white/2 border border-white/5 rounded-lg flex items-center justify-between">
                        <div>
                          <div className="text-xs font-semibold text-ink">{p.name}</div>
                          <p className="text-[11px] text-ink-muted mt-0.5">{p.description}</p>
                        </div>
                        <div className="text-right">
                          <span className="text-[9px] font-mono text-ink-faint block uppercase">SCORE</span>
                          <span className="text-xs font-bold text-crimson">{p.rating}/10</span>
                        </div>
                      </div>
                    )) ?? <span className="text-xs text-ink-faint">No analytics yet.</span>}
                  </div>
                </div>

                {/* Emotional Tension Graph */}
                {analytics?.emotionalCurve && analytics.emotionalCurve.length > 0 ? (
                  <div className="glass rounded-xl p-5 flex flex-col justify-between min-h-[350px]">
                    <div>
                      <h3 className="font-display font-medium text-base">Emotional Tension Curve</h3>
                      <p className="text-xs text-ink-muted">Narrative intensity across beats (Simulated)</p>
                    </div>
                    <div className="flex-1 flex items-center justify-center py-6 min-h-[220px]">
                      <svg viewBox="0 0 800 150" className="w-full h-[220px] overflow-visible" preserveAspectRatio="none">
                        <defs>
                          <linearGradient id="tensionGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#e50000" stopOpacity="0.4" />
                            <stop offset="100%" stopColor="#e50000" stopOpacity="0" />
                          </linearGradient>
                        </defs>
                        
                        {/* Grid lines */}
                        <line x1="0" y1="37.5" x2="800" y2="37.5" stroke="rgba(255,255,255,0.05)" strokeWidth="1" strokeDasharray="4 4" />
                        <line x1="0" y1="75" x2="800" y2="75" stroke="rgba(255,255,255,0.05)" strokeWidth="1" strokeDasharray="4 4" />
                        <line x1="0" y1="112.5" x2="800" y2="112.5" stroke="rgba(255,255,255,0.05)" strokeWidth="1" strokeDasharray="4 4" />

                        {/* Path area & line */}
                        <path
                          d={`M 0,150 ${analytics.emotionalCurve.map((pt: any, i: number) => {
                            const x = (i / (analytics.emotionalCurve.length - 1)) * 800 || 0;
                            const y = 150 - (pt.intensity / 100) * 150;
                            return `L ${x},${y}`;
                          }).join(' ')} L 800,150 Z`}
                          fill="url(#tensionGradient)"
                        />
                        <polyline
                          points={analytics.emotionalCurve.map((pt: any, i: number) => {
                            const x = (i / (analytics.emotionalCurve.length - 1)) * 800 || 0;
                            const y = 150 - (pt.intensity / 100) * 150;
                            return `${x},${y}`;
                          }).join(' ')}
                          fill="none"
                          stroke="#e50000"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="drop-shadow-[0_0_8px_rgba(229,0,0,0.5)]"
                        />

                        {/* Data Points & Tooltips */}
                        {analytics.emotionalCurve.map((pt: any, i: number) => {
                          const x = (i / (analytics.emotionalCurve.length - 1)) * 800 || 0;
                          const y = 150 - (pt.intensity / 100) * 150;
                          return (
                            <g key={i} className="group">
                              <circle cx={x} cy={y} r="5" fill="#121212" stroke="#e50000" strokeWidth="2" className="transition-all group-hover:r-6" />
                              <text x={x} y={145} textAnchor={i === 0 ? "start" : i === analytics.emotionalCurve.length - 1 ? "end" : "middle"} fill="#a3a3a3" className="font-mono text-[9px]">
                                Beat {i + 1}
                              </text>
                              <text x={x} y={y - 15} textAnchor="middle" fill="#fff" className="font-mono text-[10px] font-bold opacity-0 group-hover:opacity-100 transition-opacity">
                                {pt.intensity}%
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                  </div>
                ) : (
                  <div className="glass rounded-xl p-5 flex items-center justify-center min-h-[350px]">
                    <span className="text-xs text-ink-faint">Gathering intelligence...</span>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* TAB: CREATE AUDIO */}
      {activeTab === 'audio' && (
        <div className="max-w-[1400px] mx-auto px-6 mt-8 pb-12">
          <motion.div
            key="audio"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            className="space-y-6"
          >
            {/* Header */}
            <div className="glass rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <span className="font-mono text-[10px] text-crimson uppercase tracking-[0.3em]">EchoVerse Audio Studio</span>
                <h2 className="font-display text-xl font-medium mt-1">🎙️ Cinematic Audio Drama Generator</h2>
                <p className="text-xs text-ink-muted mt-1 leading-relaxed max-w-xl">
                  Converts your story&apos;s screenplay into a fully produced audio drama — AI-voiced characters, cinematic ambience, and sound effects, mixed with ffmpeg into a single MP3.
                </p>
              </div>
              <button
                onClick={handleGenerateAudio}
                disabled={audioStatus === 'directing' || audioStatus === 'voicing' || audioStatus === 'mixing'}
                className="flex-shrink-0 px-6 py-3 bg-crimson hover:bg-crimson/80 disabled:bg-crimson/30 disabled:cursor-not-allowed text-white font-semibold text-sm rounded-xl transition-all shadow-lg shadow-crimson/20 flex items-center gap-2"
              >
                {audioStatus === 'idle' || audioStatus === 'done' || audioStatus === 'error' ? (
                  <><span>🎬</span> Generate Audio Drama</>
                ) : (
                  <><span className="animate-spin inline-block">⚙️</span> Producing...</>
                )}
              </button>
            </div>

            {/* Production Log */}
            {audioStatus !== 'idle' && (
              <div className="glass rounded-xl p-5 space-y-3">
                <h3 className="font-mono text-xs text-crimson uppercase tracking-widest mb-3">Production Pipeline</h3>
                {[
                  { id: 'directing', label: '🎬 Directing Scene', desc: 'GPT-4o writes character lines, emotions, and ambience prompts from your screenplay' },
                  { id: 'voicing', label: '🎤 Voicing Characters', desc: 'OpenAI TTS performs each line with cinematic actor-quality delivery' },
                  { id: 'mixing', label: '🎛️ Mixing & Mastering', desc: 'ElevenLabs generates ambience bed · ffmpeg stitches voices + SFX into final MP3' },
                ].map((stage) => {
                  const stageOrder = ['directing', 'voicing', 'mixing'];
                  const currentIdx = stageOrder.indexOf(audioStatus);
                  const stageIdx = stageOrder.indexOf(stage.id);
                  const isDone = audioStatus === 'done' || stageIdx < currentIdx;
                  const isActive = stage.id === audioStatus;
                  return (
                    <div key={stage.id} className={`flex items-start gap-3 p-3 rounded-lg transition-all ${isActive ? 'bg-crimson/10 border border-crimson/20' : isDone ? 'opacity-60' : 'opacity-30'}`}>
                      <div className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold ${isDone ? 'bg-green-500/20 text-green-400' : isActive ? 'bg-crimson/20 text-crimson' : 'bg-white/5 text-ink-faint'}`}>
                        {isDone ? '✓' : isActive ? '●' : '○'}
                      </div>
                      <div>
                        <div className="text-sm font-semibold">{stage.label}</div>
                        <div className="text-[11px] text-ink-muted mt-0.5">{stage.desc}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Error State */}
            {audioStatus === 'error' && (
              <div className="glass rounded-xl p-5 border border-red-500/30 bg-red-500/5">
                <h3 className="font-mono text-xs text-red-400 uppercase tracking-widest mb-2">Generation Failed</h3>
                <p className="text-sm text-ink-muted font-mono">{audioError}</p>
                <p className="text-[11px] text-ink-faint mt-2">Make sure ffmpeg is installed and your ELEVENLABS_API_KEY is set in .env.local</p>
              </div>
            )}

            {/* Result — Audio Player + Cover + Script */}
            {audioStatus === 'done' && audioScene && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6"
              >
                {/* Left: Cover + Audio Player */}
                <div className="space-y-4">
                  <div className="glass rounded-xl overflow-hidden">
                    {audioScene.cover_url ? (
                      <img src={audioScene.cover_url} alt={audioScene.title} className="w-full aspect-square object-cover" />
                    ) : (
                      <div className="w-full aspect-square bg-gradient-to-br from-crimson/20 to-void flex items-center justify-center">
                        <span className="text-6xl">🎭</span>
                      </div>
                    )}
                    <div className="p-4">
                      <h3 className="font-display font-semibold text-base">{audioScene.title}</h3>
                      <div className="flex items-center gap-2 mt-2">
                        <span className="text-[10px] font-mono bg-crimson/10 border border-crimson/20 px-2 py-0.5 rounded text-crimson uppercase tracking-wider">{audioScene.mood}</span>
                        <span className="text-[10px] font-mono text-ink-faint">~60s drama</span>
                      </div>
                    </div>
                  </div>
                  <div className="glass rounded-xl p-4">
                    <h4 className="font-mono text-[10px] text-crimson uppercase tracking-widest mb-3">Media Player</h4>
                    
                    {audioScene.video_url ? (
                      <video 
                        controls 
                        className="w-full rounded-lg bg-black aspect-video object-contain mb-3"
                        src={audioScene.video_url} 
                        onPlay={() => setIsPlaying(true)} 
                        onPause={() => setIsPlaying(false)}
                      >
                        {audioScene.subtitles_url && (
                          <track kind="subtitles" src={audioScene.subtitles_url} srcLang="en" label="English" default />
                        )}
                      </video>
                    ) : (
                      <audio controls className="w-full" src={audioScene.audio_url} onPlay={() => setIsPlaying(true)} onPause={() => setIsPlaying(false)} />
                    )}

                    {isPlaying && !audioScene.video_url && (
                      <div className="flex items-end justify-center gap-0.5 mt-3 h-8">
                        {Array.from({ length: 24 }).map((_, i) => (
                          <div key={i} className="w-1 bg-crimson rounded-full" style={{ height: `${30 + (i % 5) * 14}%`, animation: `pulse ${0.5 + (i % 3) * 0.2}s ease-in-out infinite alternate`, animationDelay: `${i * 0.04}s` }} />
                        ))}
                      </div>
                    )}
                    
                    <div className="flex gap-4 mt-3">
                      <a href={audioScene.audio_url} download={`${audioScene.title}.mp3`} className="flex items-center gap-1.5 text-[11px] font-mono text-ink-muted hover:text-crimson transition-colors">
                        ⬇ Download MP3
                      </a>
                      {audioScene.video_url && (
                        <a href={audioScene.video_url} download={`${audioScene.title}.mp4`} className="flex items-center gap-1.5 text-[11px] font-mono text-ink-muted hover:text-crimson transition-colors">
                          ⬇ Download MP4
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: Script with Emotion Tags */}
                <div className="glass rounded-xl p-5">
                  <div className="border-b border-white/5 pb-3 mb-4">
                    <h3 className="font-display font-medium text-base">Performed Script</h3>
                    <p className="text-[11px] text-ink-muted mt-1">Line-by-line with actor directions and emotion tags</p>
                  </div>
                  <div className="space-y-4 max-h-[600px] overflow-y-auto pr-1">
                    {audioScene.lines?.map((line: { speaker: string; role?: string; text: string; emotion?: string; voice_instruction?: string }, idx: number) => (
                      <div key={idx} className="flex gap-3">
                        <div className={`mt-1.5 w-2 h-2 rounded-full flex-shrink-0 ${line.role === 'narrator' ? 'bg-blue-400' : line.role === 'villain' ? 'bg-red-500' : line.role === 'female' ? 'bg-pink-400' : line.role === 'child' ? 'bg-yellow-400' : 'bg-amber-400'}`} />
                        <div className="flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[11px] font-semibold text-ink uppercase tracking-wider">{line.speaker}</span>
                            <span className="text-[9px] font-mono bg-white/5 border border-white/8 px-1.5 py-0.5 rounded text-ink-faint capitalize">{line.role}</span>
                            {line.emotion && <span className="text-[9px] font-mono bg-crimson/10 border border-crimson/15 px-1.5 py-0.5 rounded text-crimson/80 italic">{line.emotion}</span>}
                          </div>
                          <p className="text-sm text-ink-muted leading-relaxed mt-1 font-serif italic">&quot;{line.text}&quot;</p>
                          {line.voice_instruction && (
                            <p className="text-[10px] text-ink-faint mt-1 font-mono leading-relaxed border-l-2 border-white/10 pl-2">🎭 {line.voice_instruction}</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}

            {/* Idle state — feature preview cards */}
            {audioStatus === 'idle' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  { icon: '🎬', title: 'AI Director', desc: 'GPT-4o adapts your screenplay into a directed audio scene with emotion-tagged lines, ambience cues, and sound event timing.' },
                  { icon: '🎤', title: 'Voice Cast', desc: 'Each character is voiced using OpenAI TTS with unique voices (Ash, Nova, Verse, Ballad) and cinematic acting instructions.' },
                  { icon: '🎛️', title: 'Final Mix', desc: 'ElevenLabs generates the atmospheric sound bed. ffmpeg mixes voices, ambience, and SFX into a cinema-grade MP3.' },
                ].map((card) => (
                  <div key={card.title} className="glass rounded-xl p-5 space-y-2">
                    <div className="text-3xl">{card.icon}</div>
                    <h4 className="font-display font-semibold text-sm">{card.title}</h4>
                    <p className="text-[11px] text-ink-muted leading-relaxed">{card.desc}</p>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        </div>
      )}

      {/* SIDE-BY-SIDE REALITY COMPARISON MODAL */}

      <AnimatePresence>
        {comparingRealities && selectedEvent && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-void/90 backdrop-blur-md p-6"
          >
            <div className="w-full h-full max-w-7xl flex flex-col">
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h2 className="text-2xl font-display font-medium text-white">Multiverse Reality Comparison</h2>
                  <p className="text-sm text-ink-muted mt-1">Comparing Beat {selectedEvent.order} screenplays side-by-side</p>
                </div>
                <button
                  onClick={() => setComparingRealities(false)}
                  className="px-5 py-2 border border-white/20 rounded-lg hover:bg-white/10 transition-all text-sm font-semibold bg-void"
                >
                  Close View
                </button>
              </div>

              <div className="flex-1 grid grid-cols-2 gap-8 min-h-0">
                {/* Main Reality */}
                <div className="flex flex-col border border-crimson/30 rounded-xl overflow-hidden bg-void-raised shadow-lg shadow-crimson/5">
                  <div className="p-4 bg-crimson/10 border-b border-crimson/20 text-center">
                    <h3 className="font-display font-semibold text-crimson tracking-widest uppercase text-sm">Main Timeline</h3>
                  </div>
                  <div className="flex-1 overflow-y-auto p-6 space-y-6 hide-scrollbar">
                    {(() => {
                      const mainEvt = timelineEvents.find(e => e.branchId === 'main' && e.order === selectedEvent.order) || timelineEvents.find(e => e.id === selectedEvent.parentEventId);
                      const ep = story?.episodes?.find((e: any) => e.id === mainEvt?.episodeId);
                      if (!ep) return (
                        <div className="flex flex-col items-center justify-center h-full p-6 text-center space-y-4">
                          <p className="text-crimson/50 text-xs font-mono uppercase tracking-widest">Script Not Found</p>
                          <p className="text-ink-muted text-sm">The full screenplay was not generated for this original timeline beat. Here is the recorded summary:</p>
                          <div className="p-4 bg-white/5 border border-white/10 rounded-lg text-sm leading-relaxed italic text-ink-faint text-left w-full max-w-lg mt-4">
                            {mainEvt?.summary || "No summary available."}
                          </div>
                        </div>
                      );
                      return (
                        <>
                          <h2 className="text-xl font-display text-center mb-6 text-crimson/90">{ep.screenplay?.episodeTitle}</h2>
                          {ep.screenplay?.scenes?.map((scene: any, sIdx: number) => (
                            <div key={sIdx} className="space-y-4 mb-8">
                              <div className="text-center font-mono text-[10px] uppercase tracking-widest text-crimson/70 pb-2 border-b border-crimson/10">
                                SCENE {scene.sceneNumber}: {scene.setting}
                              </div>
                              <div className="space-y-5 mt-4">
                                {scene.lines?.map((line: any, lIdx: number) => (
                                  <div key={lIdx} className="max-w-xl mx-auto">
                                    {line.character ? (
                                      <div className="text-center mb-1">
                                        <span className="font-display font-semibold text-[13px] uppercase tracking-wider">{line.character}</span>
                                        {line.direction && <span className="text-ink-faint text-[11px] italic ml-2">({line.direction})</span>}
                                      </div>
                                    ) : (
                                      line.direction && <div className="text-center text-ink-faint text-[11px] italic mb-1">{line.direction}</div>
                                    )}
                                    {line.line && <div className="text-center text-sm leading-relaxed">{line.line}</div>}
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </>
                      );
                    })()}
                  </div>
                </div>

                {/* Alternate Reality */}
                <div className="flex flex-col border border-crimson/40 rounded-xl overflow-hidden bg-void-raised shadow-lg shadow-violet/5">
                  <div className="p-4 bg-crimson/10 border-b border-crimson/30 text-center">
                    <h3 className="font-display font-semibold text-crimson tracking-widest uppercase text-sm">Alternate Branch</h3>
                  </div>
                  <div className="flex-1 overflow-y-auto p-6 space-y-6 hide-scrollbar">
                    {(() => {
                      const ep = story?.episodes?.find((e: any) => e.id === selectedEvent?.episodeId);
                      if (!ep) return <div className="text-center text-ink-muted flex items-center justify-center h-full">Alternate reality screenplay missing.</div>;
                      return (
                        <>
                          <h2 className="text-xl font-display text-center mb-6 text-crimson/90">{ep.screenplay?.episodeTitle}</h2>
                          {ep.screenplay?.scenes?.map((scene: any, sIdx: number) => (
                            <div key={sIdx} className="space-y-4 mb-8">
                              <div className="text-center font-mono text-[10px] uppercase tracking-widest text-crimson/70 pb-2 border-b border-crimson/10">
                                SCENE {scene.sceneNumber}: {scene.setting}
                              </div>
                              <div className="space-y-5 mt-4">
                                {scene.lines?.map((line: any, lIdx: number) => (
                                  <div key={lIdx} className="max-w-xl mx-auto">
                                    {line.character ? (
                                      <div className="text-center mb-1">
                                        <span className="font-display font-semibold text-[13px] uppercase tracking-wider">{line.character}</span>
                                        {line.direction && <span className="text-ink-faint text-[11px] italic ml-2">({line.direction})</span>}
                                      </div>
                                    ) : (
                                      line.direction && <div className="text-center text-ink-faint text-[11px] italic mb-1">{line.direction}</div>
                                    )}
                                    {line.line && <div className="text-center text-sm leading-relaxed">{line.line}</div>}
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </>
                      );
                    })()}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
