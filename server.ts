import express, { type Request, type Response, type NextFunction } from 'express';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import multer from 'multer';
import dotenv from 'dotenv';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import firebaseConfig from './firebase-applet-config.json';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Initialize Firebase Admin ONLY for ID token verification (requires zero IAM)
const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

// Ensure uploads directory exists
const uploadsDir = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Allowed MIME types for safe uploads (blocks HTML/SVG/JS/executables)
const ALLOWED_MIME_TYPES = new Map<string, string>([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/gif', '.gif'],
  ['image/webp', '.webp'],
  ['video/mp4', '.mp4'],
  ['video/webm', '.webm'],
  ['audio/webm', '.weba'],
  ['audio/mpeg', '.mp3'],
  ['audio/ogg', '.ogg'],
  ['audio/wav', '.wav'],
  ['application/pdf', '.pdf'],
  ['text/plain', '.txt'],
  ['text/csv', '.csv'],
  ['application/zip', '.zip'],
  ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.docx'],
  ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.xlsx'],
  ['application/vnd.openxmlformats-officedocument.presentationml.presentation', '.pptx'],
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = ALLOWED_MIME_TYPES.get(file.mimetype) || '.bin';
    const id = crypto.randomUUID();
    cb(null, `${id}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB cap
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(new Error('Unsupported file type.'));
      return;
    }
    cb(null, true);
  },
});

interface AuthRequest extends Request {
  user?: DecodedIdToken;
}

async function requireFirebaseAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing Bearer token' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty token' });
    return;
  }
  try {
    req.user = await adminAuth.verifyIdToken(token);
    next();
  } catch (err) {
    console.error('Token verification failed:', err);
    res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  const httpServer = createServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: true,
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'skylink' });
  });

  // Secure file upload endpoint
  app.post('/api/uploads', requireFirebaseAuth, (req: AuthRequest, res: Response) => {
    upload.single('file')(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'Upload failed';
        res.status(400).json({ error: message });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'No file provided' });
        return;
      }
      const safeUrl = `/api/uploads/${encodeURIComponent(req.file.filename)}`;
      res.json({
        url: safeUrl,
        name: req.file.originalname.slice(0, 200),
        size: req.file.size,
        mime: req.file.mimetype,
      });
    });
  });

  // Serve uploaded files safely with path confinement & nosniff
  app.get('/api/uploads/:filename', (req: Request, res: Response) => {
    const filename = req.params.filename;
    if (!filename || !/^[a-f0-9-]{36}\.[a-z0-9]{2,5}$/i.test(filename)) {
      res.status(400).json({ error: 'Invalid filename' });
      return;
    }
    const resolved = path.resolve(uploadsDir, filename);
    if (!resolved.startsWith(uploadsDir + path.sep)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    if (!fs.existsSync(resolved)) {
      res.status(404).json({ error: 'File not found' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.sendFile(resolved);
  });

  // Socket.IO authentication & real-time signaling
  const onlinePresence = new Map<string, { status: string; sockets: Set<string>; name: string }>();
  const callParticipants = new Map<string, Map<string, { uid: string; name: string; photo: string; micMuted: boolean; cameraOff: boolean; screenSharing: boolean }>>();

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (typeof token !== 'string' || !token) {
        next(new Error('Unauthorized'));
        return;
      }
      const decoded = await adminAuth.verifyIdToken(token);
      socket.data.uid = decoded.uid;
      socket.data.name = decoded.name || decoded.email || 'User';
      socket.data.photo = decoded.picture || '';
      next();
    } catch {
      next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const uid: string = socket.data.uid;
    socket.join(`user:${uid}`);

    const requestedStatus = typeof socket.handshake.auth?.status === 'string'
      ? socket.handshake.auth.status
      : 'online';

    let entry = onlinePresence.get(uid);
    if (!entry) {
      entry = { status: requestedStatus, sockets: new Set(), name: socket.data.name };
      onlinePresence.set(uid, entry);
    }
    entry.sockets.add(socket.id);
    if (requestedStatus) entry.status = requestedStatus;

    // Broadcast current online map to newly connected client and notify others
    const snapshot: Record<string, string> = {};
    onlinePresence.forEach((val, key) => {
      snapshot[key] = val.status;
    });
    socket.emit('presence:snapshot', snapshot);
    socket.broadcast.emit('presence:update', { uid, status: entry.status });

    socket.on('presence:set', (status: string) => {
      if (!['online', 'offline', 'busy', 'dnd'].includes(status)) return;
      const current = onlinePresence.get(uid);
      if (current) {
        current.status = status;
        io.emit('presence:update', { uid, status });
      }
    });

    socket.on('conv:join', (convId: string) => {
      if (typeof convId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(convId)) {
        socket.join(`conv:${convId}`);
      }
    });

    socket.on('conv:leave', (convId: string) => {
      if (typeof convId === 'string') {
        socket.leave(`conv:${convId}`);
      }
    });

    socket.on('typing:start', ({ convId, displayName }: { convId: string; displayName: string }) => {
      if (typeof convId !== 'string') return;
      socket.to(`conv:${convId}`).emit('typing:update', { convId, uid, displayName, isTyping: true });
    });

    socket.on('typing:stop', ({ convId }: { convId: string }) => {
      if (typeof convId !== 'string') return;
      socket.to(`conv:${convId}`).emit('typing:update', { convId, uid, isTyping: false });
    });

    socket.on('message:ping', ({ convId, recipientUids, preview, senderName, senderPhoto }: {
      convId: string;
      recipientUids: string[];
      preview: string;
      senderName: string;
      senderPhoto: string;
    }) => {
      if (!Array.isArray(recipientUids)) return;
      for (const targetUid of recipientUids) {
        if (targetUid !== uid) {
          io.to(`user:${targetUid}`).emit('toast:message', {
            convId,
            senderId: uid,
            senderName,
            senderPhoto,
            preview: String(preview || '').slice(0, 120),
          });
        }
      }
    });

    // WebRTC Call Signaling
    socket.on('call:initiate', (payload: {
      callId: string;
      conversationId: string;
      conversationName: string;
      targetUids: string[];
      type: 'audio' | 'video' | 'group';
      callerName: string;
      callerPhoto: string;
    }) => {
      const { callId, conversationId, conversationName, targetUids, type, callerName, callerPhoto } = payload;
      if (!callId || !Array.isArray(targetUids)) return;

      socket.join(`call:${callId}`);
      if (!callParticipants.has(callId)) {
        callParticipants.set(callId, new Map());
      }
      callParticipants.get(callId)!.set(uid, {
        uid,
        name: callerName || socket.data.name,
        photo: callerPhoto || socket.data.photo,
        micMuted: false,
        cameraOff: type === 'audio',
        screenSharing: false,
      });

      for (const targetUid of targetUids) {
        if (targetUid !== uid) {
          io.to(`user:${targetUid}`).emit('call:incoming', {
            callId,
            conversationId,
            conversationName,
            callerId: uid,
            callerName: callerName || socket.data.name,
            callerPhoto: callerPhoto || socket.data.photo,
            type,
            participantUids: [uid, ...targetUids],
          });
        }
      }
    });

    socket.on('call:join', (payload: {
      callId: string;
      name: string;
      photo: string;
      cameraOff: boolean;
    }) => {
      const { callId, name, photo, cameraOff } = payload;
      if (!callId) return;
      socket.join(`call:${callId}`);

      if (!callParticipants.has(callId)) {
        callParticipants.set(callId, new Map());
      }
      const roomMap = callParticipants.get(callId)!;
      const existingPeers = Array.from(roomMap.values()).filter((p) => p.uid !== uid);

      const me = {
        uid,
        name: name || socket.data.name,
        photo: photo || socket.data.photo,
        micMuted: false,
        cameraOff: Boolean(cameraOff),
        screenSharing: false,
      };
      roomMap.set(uid, me);

      // Send existing peers to joiner so joiner initiates offers to them
      socket.emit('call:existing-peers', { callId, peers: existingPeers });
      // Notify existing peers
      socket.to(`call:${callId}`).emit('call:peer-joined', { callId, peer: me });
    });

    socket.on('call:reject', ({ callId, callerId }: { callId: string; callerId: string }) => {
      if (callerId) {
        io.to(`user:${callerId}`).emit('call:rejected', { callId, byUid: uid });
      }
    });

    socket.on('call:leave', ({ callId, targetUids }: { callId: string; targetUids?: string[] }) => {
      if (!callId) return;
      socket.leave(`call:${callId}`);
      const roomMap = callParticipants.get(callId);
      if (roomMap) {
        roomMap.delete(uid);
        socket.to(`call:${callId}`).emit('call:peer-left', { callId, uid });
        if (roomMap.size === 0) {
          callParticipants.delete(callId);
          if (Array.isArray(targetUids)) {
            for (const t of targetUids) {
              io.to(`user:${t}`).emit('call:ended', { callId, byUid: uid });
            }
          }
        }
      }
    });

    socket.on('call:end-all', ({ callId, targetUids }: { callId: string; targetUids: string[] }) => {
      if (!callId) return;
      io.to(`call:${callId}`).emit('call:ended', { callId, byUid: uid });
      if (Array.isArray(targetUids)) {
        for (const t of targetUids) {
          io.to(`user:${t}`).emit('call:ended', { callId, byUid: uid });
        }
      }
      callParticipants.delete(callId);
    });

    socket.on('webrtc:offer', ({ callId, targetUid, sdp }: { callId: string; targetUid: string; sdp: unknown }) => {
      if (!targetUid || !sdp) return;
      io.to(`user:${targetUid}`).emit('webrtc:offer', { callId, fromUid: uid, sdp });
    });

    socket.on('webrtc:answer', ({ callId, targetUid, sdp }: { callId: string; targetUid: string; sdp: unknown }) => {
      if (!targetUid || !sdp) return;
      io.to(`user:${targetUid}`).emit('webrtc:answer', { callId, fromUid: uid, sdp });
    });

    socket.on('webrtc:ice-candidate', ({ callId, targetUid, candidate }: { callId: string; targetUid: string; candidate: unknown }) => {
      if (!targetUid || !candidate) return;
      io.to(`user:${targetUid}`).emit('webrtc:ice-candidate', { callId, fromUid: uid, candidate });
    });

    socket.on('call:media-state', ({ callId, micMuted, cameraOff, screenSharing }: {
      callId: string;
      micMuted: boolean;
      cameraOff: boolean;
      screenSharing: boolean;
    }) => {
      const roomMap = callParticipants.get(callId);
      const peer = roomMap?.get(uid);
      if (peer) {
        peer.micMuted = micMuted;
        peer.cameraOff = cameraOff;
        peer.screenSharing = screenSharing;
      }
      socket.to(`call:${callId}`).emit('call:media-state', {
        callId,
        uid,
        micMuted,
        cameraOff,
        screenSharing,
      });
    });

    socket.on('call:host-mute', ({ callId, targetUid }: { callId: string; targetUid: string }) => {
      io.to(`user:${targetUid}`).emit('call:force-mute', { callId, byUid: uid });
    });

    socket.on('call:host-remove', ({ callId, targetUid }: { callId: string; targetUid: string }) => {
      io.to(`user:${targetUid}`).emit('call:removed', { callId, byUid: uid });
    });

    socket.on('disconnect', () => {
      const current = onlinePresence.get(uid);
      if (current) {
        current.sockets.delete(socket.id);
        if (current.sockets.size === 0) {
          onlinePresence.delete(uid);
          io.emit('presence:update', { uid, status: 'offline' });
        }
      }

      // Remove from any active call rooms
      callParticipants.forEach((roomMap, callId) => {
        if (roomMap.has(uid)) {
          roomMap.delete(uid);
          socket.to(`call:${callId}`).emit('call:peer-left', { callId, uid });
          if (roomMap.size === 0) {
            callParticipants.delete(callId);
          }
        }
      });
    });
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Skylink server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
