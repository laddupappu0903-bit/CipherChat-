import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  ExternalLink,
  MessageSquare,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Radio,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  addDoc,
  collection,
  onSnapshot,
  query,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useCipher } from '../context/CipherContext';
import { startRingtoneLoop } from '../lib/sound';
import { CallProvider, CallSignalDoc } from '../types/cipher';
import { Avatar } from './Avatar';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
    { urls: 'stun:global.stun.twilio.com:3478' },
  ],
  iceCandidatePoolSize: 10,
};

export const CallOverlay: React.FC = () => {
  const {
    firebaseUser,
    activeCall,
    incomingCall,
    usersMap,
    themeJson,
    acceptCall,
    declineCall,
    endCall,
    switchCallProvider,
  } = useCipher();

  const uid = firebaseUser?.uid || '';
  const displayCall = activeCall || incomingCall;

  const [muted, setMuted] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [mediaNotice, setMediaNotice] = useState('');
  const [connectionStatus, setConnectionStatus] = useState<
    'connecting' | 'connected' | 'reconnecting' | 'failed'
  >('connecting');
  const [needsAudioGesture, setNeedsAudioGesture] = useState(false);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [micAudioLevel, setMicAudioLevel] = useState(0);
  const [testChimePlaying, setTestChimePlaying] = useState(false);

  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>(
    {}
  );
  const [remoteAudioLevels, setRemoteAudioLevels] = useState<
    Record<string, number>
  >({});

  const localStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceCandidatesRef = useRef<Map<string, RTCIceCandidateInit[]>>(
    new Map()
  );
  const processedSignalIdsRef = useRef<Set<string>>(new Set());
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animFrameRef = useRef<number | null>(null);

  const isIncomingRinging =
    Boolean(incomingCall) && (!activeCall || activeCall.id !== incomingCall?.id);

  const currentProvider: CallProvider =
    displayCall?.callProvider || 'webrtc';
  const isP2P = currentProvider === 'webrtc';

  // Ringtone + vibration while incoming call is ringing
  useEffect(() => {
    if (!isIncomingRinging) return;
    const stopRing = startRingtoneLoop(themeJson.call.ringtone);
    if (themeJson.call.vibrate && 'vibrate' in navigator) {
      navigator.vibrate?.([300, 150, 300]);
    }
    return () => stopRing();
  }, [isIncomingRinging, themeJson.call.ringtone, themeJson.call.vibrate]);

  // Call timer when active
  useEffect(() => {
    if (!activeCall || activeCall.status !== 'active') {
      setElapsedSec(0);
      return;
    }
    const base = activeCall.startedAtMs || Date.now();
    const id = window.setInterval(() => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - base) / 1000)));
    }, 1000);
    return () => clearInterval(id);
  }, [activeCall]);

  // Acquire local audio/video stream when activeCall exists and in P2P mode
  useEffect(() => {
    if (!activeCall || !uid || !isP2P) return;
    let cancelled = false;
    const wantVideo = activeCall.callType === 'video' && camOn;

    const setupAudioMeter = (stream: MediaStream) => {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioContextRef.current) {
          audioContextRef.current = new AudioCtx();
        }
        const ctx = audioContextRef.current;
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        src.connect(analyser);
        analyserRef.current = analyser;

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const checkLevel = () => {
          if (cancelled) return;
          analyser.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) {
            sum += dataArray[i];
          }
          const avg = sum / dataArray.length;
          setMicAudioLevel(Math.min(100, Math.round((avg / 128) * 100)));
          animFrameRef.current = requestAnimationFrame(checkLevel);
        };
        checkLevel();
      } catch {
        // Web Audio API optional
      }
    };

    const acquireMedia = async () => {
      setMediaNotice('');
      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: wantVideo ? { facingMode } : false,
        });
      } catch {
        if (wantVideo) {
          // Fallback to voice only if camera was denied or in use
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              audio: true,
              video: false,
            });
            setMediaNotice('Camera unavailable — voice encryption active.');
          } catch {
            setMediaNotice(
              'Microphone access restricted. Switch to Cloud Bridge below if audio does not connect.'
            );
          }
        } else {
          setMediaNotice(
            'Microphone access restricted. Switch to Cloud Bridge below if audio does not connect.'
          );
        }
      }

      if (cancelled) {
        stream?.getTracks().forEach((t) => t.stop());
        return;
      }

      if (stream) {
        localStreamRef.current?.getTracks().forEach((t) => t.stop());
        localStreamRef.current = stream;
        stream.getAudioTracks().forEach((t) => {
          t.enabled = !muted;
        });
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
        setupAudioMeter(stream);

        // Attach tracks to existing peer connections
        peersRef.current.forEach((pc) => {
          const senders = pc.getSenders();
          stream!.getTracks().forEach((track) => {
            const existing = senders.find((s) => s.track?.kind === track.kind);
            if (existing) {
              existing.replaceTrack(track).catch(() => {});
            } else {
              pc.addTrack(track, stream!);
            }
          });
        });
      }
    };

    acquireMedia();

    return () => {
      cancelled = true;
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [activeCall?.id, activeCall?.callType, camOn, facingMode, uid, isP2P]);

  // Update mute live without tearing down stream
  useEffect(() => {
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !muted;
    });
  }, [muted]);

  // Cleanup all peer connections & streams when call finishes
  useEffect(() => {
    if (activeCall) return;
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    peersRef.current.forEach((pc) => pc.close());
    peersRef.current.clear();
    pendingIceCandidatesRef.current.clear();
    processedSignalIdsRef.current.clear();
    setRemoteStreams({});
    setRemoteAudioLevels({});
    setConnectionStatus('connecting');
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
  }, [activeCall]);

  // WebRTC Signaling over Firestore `/calls/{callId}/signals` with Out-of-Order Candidate Queueing
  useEffect(() => {
    if (
      !activeCall ||
      !uid ||
      activeCall.status !== 'active' ||
      !isP2P
    )
      return;
    const callId = activeCall.id;

    const flushIceCandidates = async (
      peerUid: string,
      peerConn: RTCPeerConnection
    ) => {
      const queued = pendingIceCandidatesRef.current.get(peerUid) || [];
      pendingIceCandidatesRef.current.delete(peerUid);
      for (const candidateData of queued) {
        try {
          await peerConn.addIceCandidate(new RTCIceCandidate(candidateData));
        } catch {
          // ignore duplicate or stale candidate
        }
      }
    };

    const getOrCreatePeer = (remoteUid: string): RTCPeerConnection => {
      const existing = peersRef.current.get(remoteUid);
      if (existing) return existing;
      const pc = new RTCPeerConnection(RTC_CONFIG);

      // Ensure transceivers exist so SDP always includes audio/video sections
      if (
        !pc.getTransceivers().some((t) => t.receiver.track.kind === 'audio')
      ) {
        pc.addTransceiver('audio', { direction: 'sendrecv' });
      }
      if (
        activeCall.callType === 'video' &&
        !pc.getTransceivers().some((t) => t.receiver.track.kind === 'video')
      ) {
        pc.addTransceiver('video', { direction: 'sendrecv' });
      }

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => {
          pc.addTrack(t, localStreamRef.current!);
        });
      }

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          addDoc(collection(db, 'calls', callId, 'signals'), {
            fromUid: uid,
            toUid: remoteUid,
            kind: 'ice',
            payloadJson: JSON.stringify(ev.candidate.toJSON()),
            createdAt: serverTimestamp(),
          }).catch(() => {});
        }
      };

      pc.ontrack = (ev) => {
        const stream =
          ev.streams[0] || new MediaStream([ev.track]);
        setRemoteStreams((prev) => ({ ...prev, [remoteUid]: stream }));
        setConnectionStatus('connected');
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          setConnectionStatus('connected');
        } else if (pc.connectionState === 'connecting') {
          setConnectionStatus('connecting');
        } else if (
          pc.connectionState === 'failed' ||
          pc.connectionState === 'disconnected'
        ) {
          setConnectionStatus('failed');
        }
      };

      pc.oniceconnectionstatechange = () => {
        if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
          setConnectionStatus('connected');
        } else if (pc.iceConnectionState === 'failed') {
          setConnectionStatus('failed');
          // Try ICE restart
          pc.createOffer({ iceRestart: true })
            .then((offer) => pc.setLocalDescription(offer))
            .then(() => {
              if (pc.localDescription) {
                return addDoc(collection(db, 'calls', callId, 'signals'), {
                  fromUid: uid,
                  toUid: remoteUid,
                  kind: 'offer',
                  payloadJson: JSON.stringify(pc.localDescription),
                  createdAt: serverTimestamp(),
                });
              }
            })
            .catch(() => {});
        }
      };

      peersRef.current.set(remoteUid, pc);
      return pc;
    };

    // Caller or deterministic lower-UID initiates offer
    const others = activeCall.activeParticipantIds.filter((id) => id !== uid);
    for (const remoteUid of others) {
      const isInitiator =
        activeCall.callerId === uid || uid < remoteUid;
      if (isInitiator && !peersRef.current.has(remoteUid)) {
        const pc = getOrCreatePeer(remoteUid);
        pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: activeCall.callType === 'video',
        })
          .then((offer) => pc.setLocalDescription(offer))
          .then(() => {
            if (pc.localDescription) {
              return addDoc(collection(db, 'calls', callId, 'signals'), {
                fromUid: uid,
                toUid: remoteUid,
                kind: 'offer',
                payloadJson: JSON.stringify(pc.localDescription),
                createdAt: serverTimestamp(),
              });
            }
          })
          .catch(() => {});
      }
    }

    const unsub = onSnapshot(
      query(collection(db, 'calls', callId, 'signals')),
      async (snap) => {
        for (const d of snap.docs) {
          if (processedSignalIdsRef.current.has(d.id)) continue;
          const sig = d.data() as CallSignalDoc;
          if (sig.toUid !== uid || sig.fromUid === uid) continue;
          processedSignalIdsRef.current.add(d.id);

          try {
            const pc = getOrCreatePeer(sig.fromUid);
            const data = JSON.parse(sig.payloadJson);

            if (sig.kind === 'offer') {
              await pc.setRemoteDescription(new RTCSessionDescription(data));
              await flushIceCandidates(sig.fromUid, pc);
              const ans = await pc.createAnswer();
              await pc.setLocalDescription(ans);
              await addDoc(collection(db, 'calls', callId, 'signals'), {
                fromUid: uid,
                toUid: sig.fromUid,
                kind: 'answer',
                payloadJson: JSON.stringify(pc.localDescription),
                createdAt: serverTimestamp(),
              });
            } else if (sig.kind === 'answer') {
              if (pc.signalingState === 'have-local-offer') {
                await pc.setRemoteDescription(new RTCSessionDescription(data));
                await flushIceCandidates(sig.fromUid, pc);
              }
            } else if (sig.kind === 'ice') {
              if (pc.remoteDescription && pc.remoteDescription.type) {
                await pc.addIceCandidate(new RTCIceCandidate(data));
              } else {
                // Queue until remoteDescription is set!
                const queued =
                  pendingIceCandidatesRef.current.get(sig.fromUid) || [];
                queued.push(data);
                pendingIceCandidatesRef.current.set(sig.fromUid, queued);
              }
            }
          } catch {
            // Signal parsed defensively
          }
        }
      }
    );

    return unsub;
  }, [activeCall, uid, isP2P]);

  if (!displayCall) return null;

  const callCfg = themeJson.call;
  const mins = Math.floor(elapsedSec / 60);
  const secs = elapsedSec % 60;
  const timerFormatted = `${mins}:${String(secs).padStart(2, '0')}`;

  const peerParticipants = displayCall.participantIds
    .filter((id) => id !== uid)
    .slice(0, 3);
  const firstPeer = usersMap[peerParticipants[0]] || {
    uid: peerParticipants[0] || '',
    displayName: displayCall.callerName,
    photoURL: displayCall.callerPhoto,
    username: displayCall.callerName.replace(/^@/, ''),
  };

  const bgStyle =
    callCfg.background_type === 'image'
      ? `linear-gradient(rgba(5,10,18,0.55), rgba(5,10,18,0.78)), url("${callCfg.background_value}") center / cover no-repeat`
      : callCfg.background_value;

  const avatarDim =
    callCfg.avatar_size === 'small'
      ? 'w-16 h-16'
      : callCfg.avatar_size === 'medium'
      ? 'w-24 h-24'
      : 'w-32 h-32';

  const cleanChatId = displayCall.chatId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 24);
  const cleanCallId = displayCall.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 16);
  const cloudRoomUrl =
    displayCall.roomUrl ||
    `https://meet.jit.si/CipherChat-${cleanChatId}-${cleanCallId}#config.prejoinPageEnabled=false&config.startWithAudioMuted=false&config.startWithVideoMuted=${displayCall.callType === 'voice' ? 'true' : 'false'}`;

  const triggerSpeakerTest = () => {
    setTestChimePlaying(true);
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(587.33, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18);
        gain.gain.setValueAtTime(0.001, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.42);
      }
    } catch {
      // ignore
    }
    setTimeout(() => setTestChimePlaying(false), 500);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex flex-col justify-between text-white overflow-hidden pt-safe pb-safe"
      style={{ background: bgStyle }}
    >
      {/* Blurred DP backdrop */}
      {callCfg.background_type === 'blurred_dp' && (
        <div
          className="absolute inset-0 pointer-events-none opacity-45 blur-3xl scale-125"
          style={{
            background:
              'radial-gradient(circle at 50% 35%, rgba(16,185,129,0.4), transparent 65%), linear-gradient(160deg, #07131e 0%, #0d1d2e 100%)',
          }}
        />
      )}

      {/* Top Header & Calling Mode Switcher */}
      <div className="relative z-20 px-4 pt-4 sm:pt-6 space-y-2 text-center">
        <div className="flex items-center justify-between max-w-xl mx-auto">
          {/* Provider Toggle Pill (P2P vs Cloud Bridge) */}
          <div className="flex items-center gap-1 p-1 rounded-full bg-black/40 border border-white/15 backdrop-blur-md">
            <button
              type="button"
              onClick={() => switchCallProvider(displayCall, 'webrtc')}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                isP2P
                  ? 'bg-emerald-500 text-slate-950 shadow-md'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              <ShieldCheck className="w-3 h-3" />
              <span>P2P Direct</span>
            </button>
            <button
              type="button"
              onClick={() => switchCallProvider(displayCall, 'secure_room')}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                !isP2P
                  ? 'bg-cyan-400 text-slate-950 shadow-md'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              <Radio className="w-3 h-3" />
              <span>Cloud Bridge</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowDiagnostics((prev) => !prev)}
              className="px-2.5 py-1.5 rounded-full bg-black/35 hover:bg-black/55 border border-white/15 text-[11px] font-medium flex items-center gap-1.5 cursor-pointer"
              title="Test Mic, Speaker & Camera"
            >
              <Sliders className="w-3 h-3 text-emerald-400" />
              <span className="hidden sm:inline">Diagnostics</span>
            </button>
          </div>
        </div>

        {/* Peer Name & Timer */}
        <div className="space-y-1">
          <p className="text-[11px] uppercase tracking-widest text-white/70 font-semibold flex items-center justify-center gap-1.5">
            {isP2P ? (
              <>
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>
                  {displayCall.isGroup
                    ? `P2P Encrypted Group ${displayCall.callType}`
                    : `P2P End-to-End Encrypted ${displayCall.callType}`}
                </span>
              </>
            ) : (
              <>
                <Radio className="w-3.5 h-3.5 text-cyan-400" />
                <span>Firewall Bypass Cloud Room Bridge</span>
              </>
            )}
          </p>

          <h2 className="font-display text-2xl font-bold">
            {displayCall.isGroup
              ? `${peerParticipants.length + 1} Participants`
              : firstPeer.username
              ? `@${firstPeer.username}`
              : firstPeer.displayName}
          </h2>

          <div className="flex items-center justify-center gap-2">
            <p
              className={`font-mono-tabular text-white/80 ${
                callCfg.timer_size === 'large'
                  ? 'text-lg font-semibold'
                  : 'text-xs'
              }`}
            >
              {isIncomingRinging
                ? 'Incoming call...'
                : displayCall.status === 'ringing'
                ? 'Ringing...'
                : timerFormatted}
            </p>

            {/* Live Connection Quality Badge */}
            {activeCall && isP2P && (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider flex items-center gap-1 ${
                  connectionStatus === 'connected'
                    ? 'bg-emerald-500/20 border border-emerald-400/30 text-emerald-300'
                    : connectionStatus === 'failed'
                    ? 'bg-rose-500/25 border border-rose-400/30 text-rose-300'
                    : 'bg-amber-500/20 border border-amber-400/30 text-amber-300'
                }`}
              >
                {connectionStatus === 'connected' ? (
                  <>
                    <Wifi className="w-2.5 h-2.5" />
                    <span>Live</span>
                  </>
                ) : connectionStatus === 'failed' ? (
                  <>
                    <WifiOff className="w-2.5 h-2.5" />
                    <span>Firewall Blocked</span>
                  </>
                ) : (
                  <>
                    <Activity className="w-2.5 h-2.5 animate-pulse" />
                    <span>Negotiating</span>
                  </>
                )}
              </span>
            )}
          </div>

          {/* Autoplay unblock button */}
          {needsAudioGesture && (
            <button
              type="button"
              onClick={() => {
                setNeedsAudioGesture(false);
                Object.values(remoteStreams).forEach((st) => {
                  const el = document.getElementById(
                    `audio_${st.id}`
                  ) as HTMLAudioElement | null;
                  el?.play().catch(() => {});
                });
              }}
              className="mt-1 px-3 py-1 rounded-full bg-emerald-500 text-slate-950 text-xs font-semibold shadow-lg animate-bounce cursor-pointer inline-flex items-center gap-1.5"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Tap to unmute incoming audio</span>
            </button>
          )}

          {mediaNotice && (
            <p className="text-[11px] text-amber-300 mt-1 max-w-md mx-auto">
              {mediaNotice}
            </p>
          )}

          {/* Firewall Helper Banner if P2P fails */}
          {activeCall && isP2P && connectionStatus === 'failed' && (
            <div className="p-2.5 rounded-2xl bg-black/60 border border-rose-400/30 text-xs max-w-sm mx-auto flex items-center justify-between gap-2 text-left">
              <div>
                <p className="font-semibold text-rose-300">
                  Direct connection blocked
                </p>
                <p className="text-[10px] text-white/70">
                  Switch to Cloud Bridge to bypass restrictive firewall.
                </p>
              </div>
              <button
                type="button"
                onClick={() => switchCallProvider(displayCall, 'secure_room')}
                className="px-3 py-1.5 rounded-xl bg-cyan-400 text-slate-950 font-bold text-xs shrink-0 cursor-pointer"
              >
                Switch
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Diagnostics Sheet / Test Popover */}
      <AnimatePresence>
        {showDiagnostics && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="relative z-30 max-w-sm mx-auto w-full px-4"
          >
            <div className="cipher-glass-card cipher-glass-refraction rounded-3xl p-4 space-y-3 border border-white/20 text-xs text-white">
              <div className="flex items-center justify-between">
                <span className="font-semibold flex items-center gap-1.5 text-emerald-400">
                  <Activity className="w-3.5 h-3.5" />
                  Call &amp; Media Diagnostics
                </span>
                <button
                  type="button"
                  onClick={() => setShowDiagnostics(false)}
                  className="p-1 rounded-full hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Mic Input Level Meter */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-white/80">
                  <span>Microphone Input Level</span>
                  <span>{micAudioLevel}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-black/40 overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 transition-all duration-75"
                    style={{ width: `${micAudioLevel}%` }}
                  />
                </div>
              </div>

              {/* Speaker Test */}
              <div className="flex items-center justify-between pt-1 border-t border-white/10">
                <span className="text-[11px] text-white/80">Speaker Test</span>
                <button
                  type="button"
                  onClick={triggerSpeakerTest}
                  className="px-3 py-1 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold cursor-pointer"
                >
                  {testChimePlaying ? 'Playing Chime...' : 'Play Test Sound'}
                </button>
              </div>

              {/* Network Relay Mode */}
              <div className="flex items-center justify-between pt-1 border-t border-white/10 text-[11px]">
                <span className="text-white/80">Active Protocol</span>
                <span className="font-semibold text-cyan-300">
                  {isP2P ? 'P2P Multi-STUN WebRTC' : 'Jitsi End-to-End Bridge'}
                </span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Center Stage: Video Grid / Avatars OR Embedded Cloud Room Bridge */}
      <div className="relative z-10 flex-1 flex items-center justify-center p-3 sm:p-4 min-h-0">
        {!isP2P && activeCall ? (
          /* ALTERNATIVE SOLUTION: SECURE CLOUD ROOM BRIDGE (JITSI E2EE GATEWAY) */
          <div className="w-full max-w-4xl h-full flex flex-col rounded-3xl overflow-hidden border border-white/20 bg-slate-950 shadow-2xl relative">
            <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
              <a
                href={cloudRoomUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-full bg-black/60 hover:bg-black/80 backdrop-blur-md border border-white/20 text-xs font-semibold flex items-center gap-1.5 text-cyan-300"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open in Tab</span>
              </a>
            </div>
            <iframe
              title="CipherChat Secure Cloud Call Bridge"
              src={cloudRoomUrl}
              allow="camera; microphone; display-capture; autoplay; clipboard-write; fullscreen"
              className="w-full h-full border-0 rounded-3xl"
            />
          </div>
        ) : isIncomingRinging ||
          displayCall.callType === 'voice' ||
          Object.keys(remoteStreams).length === 0 ? (
          <div className="flex flex-wrap items-center justify-center gap-6">
            {peerParticipants.map((pid) => {
              const pUser = usersMap[pid];
              const stream = remoteStreams[pid];
              return (
                <div key={pid} className="flex flex-col items-center gap-2">
                  {stream && (
                    <audio
                      id={`audio_${stream.id}`}
                      autoPlay
                      playsInline
                      muted={!speakerOn}
                      ref={(el) => {
                        if (el && el.srcObject !== stream) {
                          el.srcObject = stream;
                          el.play().catch(() => setNeedsAudioGesture(true));
                        }
                      }}
                    />
                  )}
                  <div
                    className={`relative overflow-hidden border-2 shadow-2xl transition-all duration-300 ${
                      connectionStatus === 'connected'
                        ? 'border-emerald-400/80 shadow-[0_0_30px_rgba(16,185,129,0.35)]'
                        : 'border-white/30'
                    } ${avatarDim} ${
                      callCfg.avatar_shape === 'square'
                        ? 'rounded-3xl'
                        : 'rounded-full'
                    }`}
                  >
                    <Avatar
                      name={
                        pUser?.username
                          ? `@${pUser.username}`
                          : pUser?.displayName || displayCall.callerName
                      }
                      photoURL={pUser?.photoURL || displayCall.callerPhoto}
                      size="2xl"
                      className="w-full h-full rounded-none"
                    />

                    {/* Speaking pulse ring */}
                    {micAudioLevel > 15 && (
                      <div className="absolute inset-0 rounded-full border-2 border-emerald-400 animate-ping opacity-60 pointer-events-none" />
                    )}
                  </div>
                  {displayCall.isGroup && (
                    <span className="text-xs font-medium text-white/85">
                      {pUser?.username ? `@${pUser.username}` : 'Member'}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div
            className={`w-full max-w-3xl h-full max-h-[62dvh] grid gap-3 ${
              peerParticipants.length > 1
                ? 'grid-cols-2 grid-rows-2'
                : 'grid-cols-1'
            }`}
          >
            {peerParticipants.map((pid) => {
              const stream = remoteStreams[pid];
              const pUser = usersMap[pid];
              return (
                <div
                  key={pid}
                  className="relative rounded-3xl overflow-hidden bg-black/50 border border-white/20 flex items-center justify-center"
                >
                  {stream ? (
                    <video
                      autoPlay
                      playsInline
                      muted={!speakerOn}
                      ref={(el) => {
                        if (el && el.srcObject !== stream) {
                          el.srcObject = stream;
                          el.play().catch(() => setNeedsAudioGesture(true));
                        }
                      }}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Avatar
                      name={pUser?.username ? `@${pUser.username}` : 'Peer'}
                      photoURL={pUser?.photoURL}
                      size="xl"
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Self Video PiP */}
        {!isIncomingRinging &&
          displayCall.callType === 'video' &&
          camOn &&
          isP2P && (
            <div
              className={`absolute z-20 rounded-2xl overflow-hidden border-2 border-white/35 bg-black shadow-2xl ${
                callCfg.my_video_position === 'full'
                  ? 'inset-4'
                  : callCfg.my_video_position === 'bottom_right'
                  ? 'bottom-4 right-4 w-28 h-40'
                  : 'top-4 right-4 w-28 h-40'
              }`}
            >
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
            </div>
          )}
      </div>

      {/* Bottom Controls */}
      <div className="relative z-20 px-5 pb-8 space-y-4">
        {isIncomingRinging ? (
          <div className="flex flex-col items-center gap-4">
            <div className="flex items-center justify-center gap-8">
              <button
                type="button"
                onClick={() => declineCall(displayCall)}
                style={{ background: callCfg.decline_color }}
                className={`text-white font-semibold flex items-center justify-center gap-2 shadow-xl cursor-pointer ${
                  callCfg.button_style === 'pill'
                    ? 'px-7 py-3.5 rounded-full text-sm'
                    : 'w-16 h-16 rounded-full'
                }`}
              >
                <PhoneOff className="w-6 h-6" />
                {callCfg.button_style === 'pill' && 'Decline'}
              </button>

              <button
                type="button"
                onClick={() => acceptCall(displayCall)}
                style={{ background: callCfg.accept_color }}
                className={`text-slate-950 font-bold flex items-center justify-center gap-2 shadow-xl cursor-pointer ${
                  callCfg.button_style === 'pill'
                    ? 'px-7 py-3.5 rounded-full text-sm'
                    : 'w-16 h-16 rounded-full'
                }`}
              >
                {displayCall.callType === 'video' ? (
                  <Video className="w-6 h-6" />
                ) : (
                  <Phone className="w-6 h-6" />
                )}
                {callCfg.button_style === 'pill' && 'Accept'}
              </button>
            </div>

            <button
              type="button"
              onClick={() => declineCall(displayCall, "Can't talk now")}
              className="px-4 py-2 rounded-2xl bg-white/12 hover:bg-white/20 border border-white/20 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Message &ldquo;Can&apos;t talk now&rdquo;
            </button>
          </div>
        ) : (
          <div className="max-w-md mx-auto cipher-glass-dock cipher-glass-refraction rounded-[28px] px-4 py-3 flex items-center justify-around">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className={`w-12 h-12 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                muted
                  ? 'bg-rose-500/25 text-rose-300'
                  : 'bg-white/12 text-white hover:bg-white/20'
              }`}
              aria-label={muted ? 'Unmute Mic' : 'Mute Mic'}
            >
              {muted ? (
                <MicOff className="w-5 h-5" />
              ) : (
                <Mic className="w-5 h-5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setSpeakerOn((s) => !s)}
              className={`w-12 h-12 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                !speakerOn
                  ? 'bg-amber-500/25 text-amber-300'
                  : 'bg-white/12 text-white hover:bg-white/20'
              }`}
              aria-label="Toggle Speaker"
            >
              {speakerOn ? (
                <Volume2 className="w-5 h-5" />
              ) : (
                <VolumeX className="w-5 h-5" />
              )}
            </button>

            {displayCall.callType === 'video' && (
              <>
                <button
                  type="button"
                  onClick={() => setCamOn((c) => !c)}
                  className={`w-12 h-12 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                    !camOn
                      ? 'bg-rose-500/25 text-rose-300'
                      : 'bg-white/12 text-white hover:bg-white/20'
                  }`}
                  aria-label={camOn ? 'Turn Camera Off' : 'Turn Camera On'}
                >
                  {camOn ? (
                    <Video className="w-5 h-5" />
                  ) : (
                    <VideoOff className="w-5 h-5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setFacingMode((m) =>
                      m === 'user' ? 'environment' : 'user'
                    )
                  }
                  className="w-12 h-12 rounded-full bg-white/12 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                  aria-label="Switch Camera"
                  title="Switch Camera"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => endCall(displayCall, elapsedSec)}
              style={{ background: callCfg.decline_color }}
              className="w-12 h-12 rounded-full text-white flex items-center justify-center shadow-lg cursor-pointer hover:brightness-110 active:scale-95"
              aria-label="End Call"
            >
              <PhoneOff className="w-5 h-5" />
            </button>
          </div>
        )}
      </div>
    </motion.div>
  );
};
