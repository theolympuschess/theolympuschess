/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Olympus Engine Connection Manager for The Olympus Chess Academy
 * Multiplexes multiple remote engine sessions over a shared authenticated WebSocket connection.
 */

export class OlympusEngineConnection {
  constructor(options = {}) {
    this.serverUrl = options.serverUrl || window.location.origin.replace(/^http/, 'ws') + '/ws/v1';
    this.accessToken = options.accessToken || null;
    this.ws = null;
    this.status = 'disconnected'; // disconnected, connecting, connected, authenticated, error
    this.sessions = new Map(); // sessionId -> { moduleId, handlers, options }
    this.pendingSessions = new Map(); // requestId -> { resolve, reject, moduleId }
    this.messageQueue = [];
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 10;
    this.reconnectDelay = 1000;
    this.pingInterval = null;
    this.listeners = {
      connect: [],
      disconnect: [],
      error: [],
      auth: []
    };
  }

  on(event, callback) {
    if (this.listeners[event]) {
      this.listeners[event].push(callback);
    }
  }

  off(event, callback) {
    if (this.listeners[event]) {
      this.listeners[event] = this.listeners[event].filter(cb => cb !== callback);
    }
  }

  emit(event, data) {
    if (this.listeners[event]) {
      this.listeners[event].forEach(cb => {
        try { cb(data); } catch (e) { console.error('Error in event listener:', e); }
      });
    }
  }

  connect(accessToken) {
    if (accessToken) {
      this.accessToken = accessToken;
    }
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this.status = 'connecting';
    console.log('[OlympusConnection] Connecting to remote engine server:', this.serverUrl);

    try {
      this.ws = new WebSocket(this.serverUrl);
    } catch (e) {
      console.error('[OlympusConnection] Failed to construct WebSocket:', e);
      this.status = 'error';
      this.emit('error', e);
      this.scheduleReconnect();
      return;
    }

    this.ws.onopen = () => {
      console.log('[OlympusConnection] WebSocket connected. Authenticating...');
      this.status = 'connected';
      this.reconnectAttempts = 0;
      this.authenticate();
      
      // Start ping heartbeat
      if (this.pingInterval) clearInterval(this.pingInterval);
      this.pingInterval = setInterval(() => {
        this.sendRaw({ type: 'connection.ping', timestamp: Date.now() });
      }, 25000);
    };

    this.ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        this.handleMessage(msg);
      } catch (e) {
        console.error('[OlympusConnection] Failed to parse message:', event.data, e);
      }
    };

    this.ws.onclose = (event) => {
      console.log('[OlympusConnection] WebSocket closed:', event.code, event.reason);
      this.status = 'disconnected';
      if (this.pingInterval) clearInterval(this.pingInterval);
      this.emit('disconnect', event);
      this.scheduleReconnect();
    };

    this.ws.onerror = (error) => {
      console.error('[OlympusConnection] WebSocket error:', error);
      this.status = 'error';
      this.emit('error', error);
    };
  }

  authenticate() {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.sendRaw({
      type: 'auth',
      accessToken: this.accessToken || 'guest-token-' + Math.random().toString(36).substring(2)
    });
  }

  sendRaw(data) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
    } else {
      this.messageQueue.push(data);
    }
  }

  flushQueue() {
    while (this.messageQueue.length > 0 && this.ws && this.ws.readyState === WebSocket.OPEN) {
      const data = this.messageQueue.shift();
      this.ws.send(JSON.stringify(data));
    }
  }

  scheduleReconnect() {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error('[OlympusConnection] Max reconnection attempts reached.');
      return;
    }
    const delay = Math.min(30000, this.reconnectDelay * Math.pow(1.5, this.reconnectAttempts));
    this.reconnectAttempts++;
    console.log(`[OlympusConnection] Reconnecting in ${Math.round(delay)}ms (attempt ${this.reconnectAttempts})...`);
    setTimeout(() => {
      if (this.status === 'disconnected') {
        this.connect();
      }
    }, delay);
  }

  handleMessage(msg) {
    switch (msg.type) {
      case 'auth.success':
        console.log('[OlympusConnection] Authentication successful for user:', msg.userId);
        this.status = 'authenticated';
        this.flushQueue();
        this.emit('auth', { success: true, userId: msg.userId });
        break;

      case 'auth.error':
        console.error('[OlympusConnection] Authentication failed:', msg.message);
        this.emit('auth', { success: false, error: msg.message });
        break;

      case 'session.created': {
        const pending = this.pendingSessions.get(msg.requestId);
        if (pending) {
          this.pendingSessions.delete(msg.requestId);
          this.sessions.set(msg.sessionId, {
            sessionId: msg.sessionId,
            moduleId: pending.moduleId,
            onMessage: pending.onMessage,
            options: pending.options
          });
          pending.resolve(msg.sessionId);
        }
        break;
      }

      case 'session.error': {
        const pending = this.pendingSessions.get(msg.requestId);
        if (pending) {
          this.pendingSessions.delete(msg.requestId);
          pending.reject(new Error(msg.message));
          break;
        }
        if (msg.sessionId) {
          this.sessions.delete(msg.sessionId);
        }
        this.emit('error', new Error(msg.message || 'Remote session error'));
        break;
      }

      case 'uci.output': {
        const session = this.sessions.get(msg.sessionId);
        if (session && typeof session.onMessage === 'function') {
          session.onMessage({
            data: msg.line,
            sessionId: msg.sessionId,
            generation: msg.generation,
            sequence: msg.sequence
          });
        }
        break;
      }

      case 'session.closed': {
        this.sessions.delete(msg.sessionId);
        break;
      }

      case 'connection.pong':
        // Heartbeat ACK
        break;

      default:
        console.log('[OlympusConnection] Unhandled message type:', msg.type, msg);
    }
  }

  createSession(moduleId, options = {}, onMessage) {
    return new Promise((resolve, reject) => {
      const requestId = 'req-' + Math.random().toString(36).substring(2, 11);
      this.pendingSessions.set(requestId, { resolve, reject, moduleId, onMessage, options });

      const requestPayload = {
        type: 'session.create',
        requestId,
        moduleId,
        mode: options.mode || 'interactive',
        options: {
          multiPV: options.multiPV || 5,
          hashMb: options.hashMb || 128,
          ...options
        }
      };

      if (this.ws && this.ws.readyState === WebSocket.OPEN && this.status === 'authenticated') {
        this.sendRaw(requestPayload);
      } else {
        // Queue until connected & authenticated
        const checkAuth = setInterval(() => {
          if (this.ws && this.ws.readyState === WebSocket.OPEN && this.status === 'authenticated') {
            clearInterval(checkAuth);
            this.sendRaw(requestPayload);
          } else if (this.status === 'disconnected') {
            clearInterval(checkAuth);
            this.pendingSessions.delete(requestId);
            reject(new Error('WebSocket disconnected during session creation'));
          }
        }, 100);
      }
    });
  }

  sendUci(sessionId, generation, command) {
    this.sendRaw({
      type: 'uci.command',
      sessionId,
      generation,
      command
    });
  }

  stopSession(sessionId, generation) {
    this.sendRaw({
      type: 'session.stop',
      sessionId,
      generation
    });
  }

  closeSession(sessionId) {
    this.sendRaw({
      type: 'session.close',
      sessionId
    });
    this.sessions.delete(sessionId);
  }
}

// Global singleton connection instance
export const defaultOlympusConnection = new OlympusEngineConnection();
