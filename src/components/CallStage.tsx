import { useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  PhoneOff,
  PictureInPicture2,
  Shield,
  Users,
  Video,
  VideoOff,
  VolumeX,
  UserX,
} from 'lucide-react';
import type { CallPeer, UserPublic } from '../types/skylink';
import { getSkylinkSocket } from '../lib/socket';
import { UserAvatar } from './BrandMark';

interface CallStageProps {
  callId: string;
  conversationId: string;
  title: string;
  callType: 'audio' | 'video' | 'group';
  me: UserPublic;
  isHost: boolean;
  targetUids: string[];
  onEndCall: (durationSeconds: number) => void;
}

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60)
    .toString()
    .padStart(2, '0');
  const s = (sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

function RemoteVideoTile({
  peer,
  isHost,
  onMutePeer,
  onRemovePeer,
}: {
  peer: CallPeer;
  isHost: boolean;
  onMutePeer: (uid: string) => void;
  onRemovePeer: (uid: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current && peer.stream) {
      videoRef.current.srcObject = peer.stream;
    }
  }, [peer.stream]);

  const hasVideo =
    peer.stream && peer.stream.getVideoTracks().some((t) => t.enabled) && !peer.cameraOff;

  return (
    <div className="relative flex items-center justify-center overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900 min-h-[220px]">
      {peer.stream && (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          className={`h-full w-full object-cover ${hasVideo ? 'opacity-100' : 'opacity-0 absolute inset-0'}`}
        />
      )}

      {!hasVideo && (
        <div className="flex flex-col items-center gap-3 p-6 text-center">
          <UserAvatar name={peer.name} photoURL={peer.photo} size="xl" />
          <div className="font-display text-sm font-semibold text-white">{peer.name}</div>
          <div className="text-xs text-slate-400">
            {peer.cameraOff ? 'Camera off' : 'Audio connected'}
          </div>
        </div>
      )}

      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 rounded-lg bg-slate-950/75 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-xs">
          <span className="truncate max-w-[140px]">{peer.name}</span>
          {peer.micMuted && <MicOff className="h-3.5 w-3.5 text-red-400" />}
          {peer.screenSharing && <MonitorUp className="h-3.5 w-3.5 text-sky-400" />}
        </div>

        {isHost && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onMutePeer(peer.uid)}
              title="Mute participant"
              className="rounded-lg bg-slate-950/75 p-1.5 text-slate-200 hover:bg-slate-800"
            >
              <VolumeX className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onRemovePeer(peer.uid)}
              title="Remove participant"
              className="rounded-lg bg-slate-950/75 p-1.5 text-red-400 hover:bg-red-950"
            >
              <UserX className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function CallStage({
  callId,
  title,
  callType,
  me,
  isHost,
  targetUids,
  onEndCall,
}: CallStageProps) {
  const [peers, setPeers] = useState<Record<string, CallPeer>>({});
  const [micMuted, setMicMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(callType === 'audio');
  const [screenSharing, setScreenSharing] = useState(false);
  const [miniPiP, setMiniPiP] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [statusNote, setStatusNote] = useState<string>('Connecting media...');

  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const peerConnsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const elapsedRef = useRef(0);

  useEffect(() => {
    elapsedRef.current = elapsed;
  }, [elapsed]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setElapsed((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let mounted = true;
    const socket = getSkylinkSocket();

    const createPeerConnection = (remoteUid: string): RTCPeerConnection => {
      const existing = peerConnsRef.current.get(remoteUid);
      if (existing) return existing;

      const pc = new RTCPeerConnection(ICE_SERVERS);
      peerConnsRef.current.set(remoteUid, pc);

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current!);
        });
      }

      pc.onicecandidate = (event) => {
        if (event.candidate && socket) {
          socket.emit('webrtc:ice-candidate', {
            callId,
            targetUid: remoteUid,
            candidate: event.candidate,
          });
        }
      };

      pc.ontrack = (event) => {
        const [remoteStream] = event.streams;
        if (!remoteStream) return;
        setPeers((prev) => ({
          ...prev,
          [remoteUid]: {
            ...(prev[remoteUid] || {
              uid: remoteUid,
              name: 'Participant',
              photo: '',
              micMuted: false,
              cameraOff: false,
              screenSharing: false,
            }),
            stream: remoteStream,
          },
        }));
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          setStatusNote('Connected · HD WebRTC');
        }
      };

      return pc;
    };

    const startMediaAndJoin = async () => {
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: callType !== 'audio',
          });
        } catch {
          // Fallback to audio-only if camera unavailable
          stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          setCameraOff(true);
        }

        if (!mounted) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
        setStatusNote('Waiting for participants...');

        socket?.emit('call:join', {
          callId,
          name: me.displayName,
          photo: me.photoURL,
          cameraOff: callType === 'audio',
        });
      } catch {
        setStatusNote('Microphone/camera permission unavailable — signaling only');
        socket?.emit('call:join', {
          callId,
          name: me.displayName,
          photo: me.photoURL,
          cameraOff: true,
        });
      }
    };

    if (socket) {
      const handleExistingPeers = async ({ peers: list }: { callId: string; peers: CallPeer[] }) => {
        for (const peer of list) {
          setPeers((prev) => ({ ...prev, [peer.uid]: peer }));
          const pc = createPeerConnection(peer.uid);
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit('webrtc:offer', { callId, targetUid: peer.uid, sdp: offer });
        }
      };

      const handlePeerJoined = ({ peer }: { callId: string; peer: CallPeer }) => {
        setPeers((prev) => ({ ...prev, [peer.uid]: peer }));
        setStatusNote('Connected');
      };

      const handleOffer = async ({
        fromUid,
        sdp,
      }: {
        callId: string;
        fromUid: string;
        sdp: RTCSessionDescriptionInit;
      }) => {
        const pc = createPeerConnection(fromUid);
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('webrtc:answer', { callId, targetUid: fromUid, sdp: answer });
      };

      const handleAnswer = async ({
        fromUid,
        sdp,
      }: {
        callId: string;
        fromUid: string;
        sdp: RTCSessionDescriptionInit;
      }) => {
        const pc = peerConnsRef.current.get(fromUid);
        if (pc) {
          await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        }
      };

      const handleIce = async ({
        fromUid,
        candidate,
      }: {
        callId: string;
        fromUid: string;
        candidate: RTCIceCandidateInit;
      }) => {
        const pc = peerConnsRef.current.get(fromUid);
        if (pc) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
          } catch {
            // Ignore late ICE candidates
          }
        }
      };

      const handlePeerLeft = ({ uid }: { callId: string; uid: string }) => {
        const pc = peerConnsRef.current.get(uid);
        if (pc) {
          pc.close();
          peerConnsRef.current.delete(uid);
        }
        setPeers((prev) => {
          const next = { ...prev };
          delete next[uid];
          return next;
        });
      };

      const handleMediaState = ({
        uid,
        micMuted: m,
        cameraOff: c,
        screenSharing: s,
      }: {
        uid: string;
        micMuted: boolean;
        cameraOff: boolean;
        screenSharing: boolean;
      }) => {
        setPeers((prev) => {
          if (!prev[uid]) return prev;
          return {
            ...prev,
            [uid]: { ...prev[uid], micMuted: m, cameraOff: c, screenSharing: s },
          };
        });
      };

      const handleForceMute = () => {
        localStreamRef.current?.getAudioTracks().forEach((t) => {
          t.enabled = false;
        });
        setMicMuted(true);
        setStatusNote('Host muted your microphone');
        socket.emit('call:media-state', {
          callId,
          micMuted: true,
          cameraOff,
          screenSharing,
        });
      };

      const handleRemoved = () => {
        onEndCall(elapsedRef.current);
      };

      const handleCallEnded = () => {
        onEndCall(elapsedRef.current);
      };

      socket.on('call:existing-peers', handleExistingPeers);
      socket.on('call:peer-joined', handlePeerJoined);
      socket.on('webrtc:offer', handleOffer);
      socket.on('webrtc:answer', handleAnswer);
      socket.on('webrtc:ice-candidate', handleIce);
      socket.on('call:peer-left', handlePeerLeft);
      socket.on('call:media-state', handleMediaState);
      socket.on('call:force-mute', handleForceMute);
      socket.on('call:removed', handleRemoved);
      socket.on('call:ended', handleCallEnded);

      startMediaAndJoin();

      return () => {
        mounted = false;
        socket.off('call:existing-peers', handleExistingPeers);
        socket.off('call:peer-joined', handlePeerJoined);
        socket.off('webrtc:offer', handleOffer);
        socket.off('webrtc:answer', handleAnswer);
        socket.off('webrtc:ice-candidate', handleIce);
        socket.off('call:peer-left', handlePeerLeft);
        socket.off('call:media-state', handleMediaState);
        socket.off('call:force-mute', handleForceMute);
        socket.off('call:removed', handleRemoved);
        socket.off('call:ended', handleCallEnded);
        socket.emit('call:leave', { callId, targetUids });
        peerConnsRef.current.forEach((pc) => pc.close());
        peerConnsRef.current.clear();
        localStreamRef.current?.getTracks().forEach((t) => t.stop());
        screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      };
    }

    startMediaAndJoin();
    return () => {
      mounted = false;
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callId]);

  const toggleMic = () => {
    const next = !micMuted;
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    setMicMuted(next);
    getSkylinkSocket()?.emit('call:media-state', {
      callId,
      micMuted: next,
      cameraOff,
      screenSharing,
    });
  };

  const toggleCamera = async () => {
    const next = !cameraOff;
    const videoTracks = localStreamRef.current?.getVideoTracks() || [];
    if (videoTracks.length === 0 && !next) {
      try {
        const cam = await navigator.mediaDevices.getUserMedia({ video: true });
        const track = cam.getVideoTracks()[0];
        if (track && localStreamRef.current) {
          localStreamRef.current.addTrack(track);
          if (localVideoRef.current) localVideoRef.current.srcObject = localStreamRef.current;
          peerConnsRef.current.forEach((pc) => {
            pc.addTrack(track, localStreamRef.current!);
          });
        }
      } catch {
        setStatusNote('Camera unavailable on this device');
        return;
      }
    } else {
      videoTracks.forEach((t) => {
        t.enabled = !next;
      });
    }
    setCameraOff(next);
    getSkylinkSocket()?.emit('call:media-state', {
      callId,
      micMuted,
      cameraOff: next,
      screenSharing,
    });
  };

  const toggleScreenShare = async () => {
    if (screenSharing) {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      const camTrack = localStreamRef.current?.getVideoTracks()[0];
      if (camTrack) {
        peerConnsRef.current.forEach((pc) => {
          const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
          if (sender) sender.replaceTrack(camTrack);
        });
        if (localVideoRef.current && localStreamRef.current) {
          localVideoRef.current.srcObject = localStreamRef.current;
        }
      }
      setScreenSharing(false);
      getSkylinkSocket()?.emit('call:media-state', {
        callId,
        micMuted,
        cameraOff,
        screenSharing: false,
      });
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const screenTrack = displayStream.getVideoTracks()[0];
      screenStreamRef.current = displayStream;

      peerConnsRef.current.forEach((pc) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) sender.replaceTrack(screenTrack);
      });
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = displayStream;
      }

      screenTrack.onended = () => {
        setScreenSharing(false);
        const camTrack = localStreamRef.current?.getVideoTracks()[0];
        if (camTrack) {
          peerConnsRef.current.forEach((pc) => {
            const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
            if (sender) sender.replaceTrack(camTrack);
          });
          if (localVideoRef.current && localStreamRef.current) {
            localVideoRef.current.srcObject = localStreamRef.current;
          }
        }
      };

      setScreenSharing(true);
      getSkylinkSocket()?.emit('call:media-state', {
        callId,
        micMuted,
        cameraOff: false,
        screenSharing: true,
      });
    } catch {
      setStatusNote('Screen share cancelled');
    }
  };

  const triggerPiP = async () => {
    setMiniPiP(!miniPiP);
    if (
      !miniPiP &&
      localVideoRef.current &&
      document.pictureInPictureEnabled &&
      !document.pictureInPictureElement
    ) {
      try {
        await localVideoRef.current.requestPictureInPicture();
      } catch {
        // Fallback to in-app floating PiP card
      }
    } else if (document.pictureInPictureElement) {
      try {
        await document.exitPictureInPicture();
      } catch {
        // Ignore
      }
    }
  };

  const peerList = Object.values(peers);

  if (miniPiP) {
    return (
      <div className="fixed bottom-5 right-5 z-50 w-72 rounded-2xl border border-slate-700 bg-slate-900 p-3 shadow-2xl text-white">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold truncate">{title}</div>
            <div className="text-[11px] text-sky-400 font-mono-tabular">
              {formatDuration(elapsed)} · {peerList.length + 1} in call
            </div>
          </div>
          <button
            onClick={() => setMiniPiP(false)}
            title="Expand call view"
            className="rounded-lg p-1.5 hover:bg-slate-800 text-slate-300"
          >
            <Maximize2 className="h-4 w-4" />
          </button>
        </div>

        <div className="relative h-32 w-full overflow-hidden rounded-xl bg-slate-950 flex items-center justify-center">
          <video
            ref={localVideoRef}
            autoPlay
            muted
            playsInline
            className={`h-full w-full object-cover ${cameraOff && !screenSharing ? 'hidden' : ''}`}
          />
          {cameraOff && !screenSharing && (
            <UserAvatar name={me.displayName} photoURL={me.photoURL} size="lg" />
          )}
        </div>

        <div className="mt-2.5 flex items-center justify-center gap-2">
          <button
            onClick={toggleMic}
            className={`rounded-xl p-2 ${micMuted ? 'bg-red-500 text-white' : 'bg-slate-800 text-slate-200'}`}
          >
            {micMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <button
            onClick={toggleCamera}
            className={`rounded-xl p-2 ${cameraOff ? 'bg-red-500 text-white' : 'bg-slate-800 text-slate-200'}`}
          >
            {cameraOff ? <VideoOff className="h-4 w-4" /> : <Video className="h-4 w-4" />}
          </button>
          <button
            onClick={() => onEndCall(elapsed)}
            className="rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700"
          >
            End
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-950 text-white">
      {/* Top Call Bar */}
      <header className="flex items-center justify-between border-b border-slate-800/80 px-6 py-3.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0078D4]/20 text-sky-400">
            {callType === 'group' ? <Users className="h-5 w-5" /> : <Shield className="h-5 w-5" />}
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-sm sm:text-base font-semibold truncate">{title}</h2>
            <p className="text-xs text-slate-400">
              {statusNote} · <span className="font-mono-tabular text-sky-400">{formatDuration(elapsed)}</span>
            </p>
          </div>
        </div>

        <button
          onClick={triggerPiP}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors"
        >
          <Minimize2 className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Minimize to PiP</span>
        </button>
      </header>

      {/* Conference / Video Grid */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div
          className={`mx-auto h-full max-w-6xl grid gap-4 ${
            peerList.length === 0
              ? 'grid-cols-1'
              : peerList.length === 1
                ? 'grid-cols-1 md:grid-cols-2'
                : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
          }`}
        >
          {peerList.map((peer) => (
            <RemoteVideoTile
              key={peer.uid}
              peer={peer}
              isHost={isHost}
              onMutePeer={(uid) =>
                getSkylinkSocket()?.emit('call:host-mute', { callId, targetUid: uid })
              }
              onRemovePeer={(uid) =>
                getSkylinkSocket()?.emit('call:host-remove', { callId, targetUid: uid })
              }
            />
          ))}

          {/* Local Tile */}
          <div className="relative flex items-center justify-center overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900 min-h-[220px]">
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className={`h-full w-full object-cover ${
                cameraOff && !screenSharing ? 'opacity-0 absolute inset-0' : 'opacity-100'
              }`}
            />
            {cameraOff && !screenSharing && (
              <div className="flex flex-col items-center gap-3 p-6 text-center">
                <UserAvatar name={me.displayName} photoURL={me.photoURL} size="xl" />
                <div className="font-display text-sm font-semibold">{me.displayName} (You)</div>
                <div className="text-xs text-slate-400">
                  {peerList.length === 0 ? 'Waiting for others to join...' : 'Camera off'}
                </div>
              </div>
            )}
            <div className="absolute bottom-3 left-3 inline-flex items-center gap-2 rounded-lg bg-slate-950/75 px-2.5 py-1 text-xs font-medium backdrop-blur-xs">
              <span>You</span>
              {micMuted && <MicOff className="h-3.5 w-3.5 text-red-400" />}
              {screenSharing && <MonitorUp className="h-3.5 w-3.5 text-sky-400" />}
            </div>
          </div>
        </div>
      </div>

      {/* Call Controls Bar */}
      <footer className="border-t border-slate-800/80 bg-slate-950 px-6 py-4">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={toggleMic}
            title={micMuted ? 'Unmute microphone' : 'Mute microphone'}
            className={`flex h-12 w-12 items-center justify-center rounded-2xl transition-colors ${
              micMuted
                ? 'bg-red-500 text-white hover:bg-red-600'
                : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
            }`}
          >
            {micMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </button>

          <button
            onClick={toggleCamera}
            title={cameraOff ? 'Turn camera on' : 'Turn camera off'}
            className={`flex h-12 w-12 items-center justify-center rounded-2xl transition-colors ${
              cameraOff
                ? 'bg-red-500 text-white hover:bg-red-600'
                : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
            }`}
          >
            {cameraOff ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
          </button>

          <button
            onClick={toggleScreenShare}
            title={screenSharing ? 'Stop sharing screen' : 'Share screen'}
            className={`flex h-12 px-4 items-center gap-2 rounded-2xl text-xs font-medium transition-colors ${
              screenSharing
                ? 'bg-[#0078D4] text-white'
                : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
            }`}
          >
            <MonitorUp className="h-5 w-5" />
            <span className="hidden sm:inline">
              {screenSharing ? 'Stop Sharing' : 'Share Screen'}
            </span>
          </button>

          <button
            onClick={triggerPiP}
            title="Picture-in-picture"
            className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-800 text-slate-100 hover:bg-slate-700 transition-colors"
          >
            <PictureInPicture2 className="h-5 w-5" />
          </button>

          <button
            onClick={() => onEndCall(elapsed)}
            className="flex h-12 px-6 items-center gap-2 rounded-2xl bg-red-600 text-sm font-semibold text-white hover:bg-red-700 transition-colors"
          >
            <PhoneOff className="h-5 w-5" />
            <span>End Call</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
