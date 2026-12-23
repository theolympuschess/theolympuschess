/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * OlympusRemoteStockfishWorker
 * Drop-in remote Web Worker adapter for Stockfish 19 engine running on Olympus Server.
 */

import { defaultOlympusConnection } from './OlympusEngineConnection.js';

export class OlympusRemoteStockfishWorker {
  constructor(scriptUrlOrConfig = {}) {
    // Accepts either string script URL (like traditional Worker) or config object { connection, moduleId, options }
    let config = {};
    if (typeof scriptUrlOrConfig === 'string') {
      config = { moduleId: 'study' };
    } else {
      config = scriptUrlOrConfig;
    }

    this.connection = config.connection || defaultOlympusConnection;
    this.moduleId = config.moduleId || 'study';
    this.options = config.options || {};
    
    this.sessionId = null;
    this.generation = 0;
    this.isReady = false;
    this.messageQueue = [];
    this.eventListeners = {
      message: [],
      error: []
    };

    // Properties expected on Worker
    this.onmessage = null;
    this.onerror = null;

    this.initSession();
  }

  async initSession() {
    try {
      // Ensure connection is active
      if (this.connection.status !== 'authenticated' && this.connection.status !== 'connected') {
        this.connection.connect();
      }

      this.sessionId = await this.connection.createSession(
        this.moduleId,
        this.options,
        (msg) => {
          this.handleServerMessage(msg);
        }
      );

      this.isReady = true;
      console.log(`[OlympusWorker] Remote session created for module [${this.moduleId}]:`, this.sessionId);

      // Flush any queued postMessage commands
      while (this.messageQueue.length > 0) {
        const cmd = this.messageQueue.shift();
        this.executeCommand(cmd);
      }
    } catch (e) {
      console.error(`[OlympusWorker] Failed to create remote session for [${this.moduleId}]:`, e);
      const errEvent = { message: e.message, error: e };
      if (typeof this.onerror === 'function') this.onerror(errEvent);
      this.eventListeners.error.forEach(cb => cb(errEvent));
    }
  }

  postMessage(message) {
    // message is typically a UCI string like "uci", "isready", "position fen ...", "go depth 25", "stop", "quit"
    const cmdString = typeof message === 'string' ? message : (message.command || String(message));

    // Intercept position or go commands to increment generation if needed
    if (cmdString.startsWith('position')) {
      this.generation++;
    }

    if (!this.isReady || !this.sessionId) {
      this.messageQueue.push(cmdString);
    } else {
      this.executeCommand(cmdString);
    }
  }

  executeCommand(cmdString) {
    if (cmdString === 'quit' || cmdString === 'stop') {
      if (cmdString === 'stop') {
        this.connection.stopSession(this.sessionId, this.generation);
        return;
      } else if (cmdString === 'quit') {
        this.terminate();
        return;
      }
    }

    this.connection.sendUci(this.sessionId, this.generation, cmdString);
  }

  handleServerMessage(msg) {
    // msg has { data, sessionId, generation, sequence }
    const eventObj = {
      data: msg.data
    };

    if (typeof this.onmessage === 'function') {
      this.onmessage(eventObj);
    }

    this.eventListeners.message.forEach(cb => cb(eventObj));
  }

  terminate() {
    if (this.sessionId) {
      this.connection.closeSession(this.sessionId);
      this.sessionId = null;
    }
    this.isReady = false;
    this.messageQueue = [];
  }

  addEventListener(type, callback) {
    if (this.eventListeners[type]) {
      this.eventListeners[type].push(callback);
    }
  }

  removeEventListener(type, callback) {
    if (this.eventListeners[type]) {
      this.eventListeners[type] = this.eventListeners[type].filter(cb => cb !== callback);
    }
  }
}
