// @wulu/plugin-ai — AI analysis plugin
//
// GTP (Go Text Protocol) client for communicating with AI engines
// like KataGo, Leela Zero, GNU Go, etc.
//
// GTP Spec: https://www.lysator.liu.se/~gunnar/gtp/

import type { ChildProcess } from 'node:child_process';
import { spawn } from 'node:child_process';
import type { GobanEngine } from '@wulu/core';

// ================================================================
// Types
// ================================================================

/** A single move candidate from AI analysis */
export interface MoveCandidate {
  x: number;
  y: number;
  winrate: number;
  scoreLead: number;
  visits: number;
  /** SGF coordinate string like "pd" */
  sgfCoord: string;
}

/** AI analysis result for a position */
export interface AnalysisResult {
  moveNumber: number;
  /** Current winrate (0-1) for the player to move */
  winrate: number;
  /** Score lead in points (positive = advantage for player to move) */
  scoreLead: number;
  /** Principal variation as SGF coordinates */
  principalVariation: string[];
  /** Top move candidates */
  candidates: MoveCandidate[];
}

/** GTP client configuration */
export interface GTPConfig {
  /** Path to the engine binary */
  enginePath: string;
  /** Engine arguments */
  args?: string[];
  /** Board size */
  boardSize?: number;
  /** Komi */
  komi?: number;
  /** Command timeout in ms */
  timeout?: number;
}

/** GTP response */
export interface GTPResponse {
  success: boolean;
  body: string;
  error?: string;
}

// ================================================================
// GTP Client
// ================================================================

/**
 * GTPClient — communicates with a Go engine via GTP protocol over stdin/stdout.
 *
 * ```ts
 * const client = new GTPClient({ enginePath: '/usr/bin/katago' });
 * await client.connect();
 * const resp = await client.genmove('black');
 * await client.disconnect();
 * ```
 */
export class GTPClient {
  private config: Required<GTPConfig>;
  private process: ChildProcess | null = null;
  private connected = false;
  private buffer = '';
  private pendingResolve: ((value: string) => void) | null = null;
  private pendingReject: ((reason: Error) => void) | null = null;
  private pendingTimer: ReturnType<typeof setTimeout> | null = null;
  private responseLines: string[] = [];

  constructor(config: GTPConfig) {
    this.config = {
      boardSize: 19,
      komi: 7.5,
      timeout: 30000,
      args: [],
      ...config,
      enginePath: config.enginePath,
    };
  }

  isConnected(): boolean {
    return this.connected;
  }

  /** Connect to the engine */
  async connect(): Promise<void> {
    if (this.connected) return;

    return new Promise((resolve, reject) => {
      try {
        this.process = spawn(this.config.enginePath, this.config.args, {
          stdio: ['pipe', 'pipe', 'pipe'],
        });

        this.process.on('error', (err) => {
          this.connected = false;
          reject(new Error(`[GTP] Failed to spawn engine: ${err.message}`));
        });

        this.process.on('exit', (code) => {
          this.connected = false;
          if (this.pendingReject) {
            this.pendingReject(new Error(`[GTP] Engine exited with code ${code}`));
          }
        });

        // Read stdout
        if (this.process.stdout) {
          this.process.stdout.on('data', (data: Buffer) => {
            this.handleData(data.toString());
          });
        }

        // Read stderr
        if (this.process.stderr) {
          this.process.stderr.on('data', (_data: Buffer) => {
            // Engine info/debug output, ignore for now
          });
        }

        this.connected = true;

        // Initialize engine
        this.sendCommand('protocol_version').catch(reject);
        this.sendCommand(`boardsize ${this.config.boardSize}`).catch(reject);
        this.sendCommand(`komi ${this.config.komi}`).then(() => resolve()).catch(reject);
      } catch (err) {
        reject(new Error(`[GTP] Failed to connect: ${(err as Error).message}`));
      }
    });
  }

  /** Disconnect from the engine */
  async disconnect(): Promise<void> {
    if (!this.connected) return;

    try {
      await this.sendCommand('quit');
    } catch {
      // Engine may exit before responding
    }

    this.connected = false;
    if (this.process) {
      this.process.kill();
      this.process = null;
    }
  }

  /** Send a raw GTP command and wait for response */
  async sendCommand(command: string): Promise<GTPResponse> {
    if (!this.connected || !this.process || !this.process.stdin) {
      throw new Error('[GTP] Not connected');
    }

    this.process.stdin.write(command + '\n');

    const response = await this.waitForResponse();

    if (response.startsWith('=')) {
      const body = response.slice(1).trimStart();
      return { success: true, body };
    } else if (response.startsWith('?')) {
      return { success: false, body: '', error: response.slice(1).trimStart() };
    } else {
      return { success: false, body: '', error: `Unexpected: ${response}` };
    }
  }

  /** Play a move */
  async playMove(color: 'black' | 'white', coord: string): Promise<GTPResponse> {
    return this.sendCommand(`play ${color} ${coord}`);
  }

  /** Ask engine to generate a move */
  async genmove(color: 'black' | 'white'): Promise<GTPResponse> {
    return this.sendCommand(`genmove ${color}`);
  }

  /** Undo last move */
  async undo(): Promise<GTPResponse> {
    return this.sendCommand('undo');
  }

  /** Clear the board */
  async clearBoard(): Promise<GTPResponse> {
    return this.sendCommand('clear_board');
  }

  /** Get final score */
  async finalScore(): Promise<GTPResponse> {
    return this.sendCommand('final_score');
  }

  /** Get engine name */
  async engineName(): Promise<string> {
    const resp = await this.sendCommand('name');
    return resp.success ? resp.body : 'unknown';
  }

  // --- Private ---

  private handleData(data: string): void {
    this.buffer += data;

    // Process complete lines
    let newlineIdx: number;
    while ((newlineIdx = this.buffer.indexOf('\n')) !== -1) {
      const line = this.buffer.slice(0, newlineIdx).trimEnd();
      this.buffer = this.buffer.slice(newlineIdx + 1);

      if (this.pendingResolve) {
        this.responseLines.push(line);

        if (line === '') {
          // Empty line = end of response
          this.resolvePending();
          return;
        }
      }
    }
  }

  private waitForResponse(): Promise<string> {
    return new Promise((resolve, reject) => {
      this.pendingResolve = resolve;
      this.pendingReject = reject;
      this.responseLines = [];

      this.pendingTimer = setTimeout(() => {
        if (this.pendingReject) {
          this.pendingReject(new Error('[GTP] Response timeout'));
          this.pendingResolve = null;
          this.pendingReject = null;
          this.responseLines = [];
        }
      }, this.config.timeout);
    });
  }

  private resolvePending(): void {
    if (this.pendingTimer) {
      clearTimeout(this.pendingTimer);
      this.pendingTimer = null;
    }
    const resolve = this.pendingResolve;
    const lines = this.responseLines.join('\n');
    this.pendingResolve = null;
    this.pendingReject = null;
    this.responseLines = [];
    if (resolve) {
      resolve(lines);
    }
  }
}

// ================================================================
// GTP Response Parsers (pure functions)
// ================================================================

/** Parse a genmove response: "= A1" or "= pass" → { x, y } or { pass: true } */
export function parseGenmoveResponse(body: string): { x: number; y: number } | { pass: true } | null {
  const trimmed = body.trim().toLowerCase();
  if (trimmed === 'pass' || trimmed === 'resign') {
    return { pass: true };
  }
  return gtpCoordToPoint(trimmed);
}

/** Parse a final_score response: "= B+3.5" or "= W+Resign" */
export function parseFinalScore(body: string): { winner: 'B' | 'W'; margin: number | 'resign' } | null {
  const match = body.trim().match(/^([BW])\+(\S+)/);
  if (!match) return null;
  const winner = match[1] as 'B' | 'W';
  const marginStr = match[2];
  if (marginStr.toLowerCase() === 'resign' || marginStr.toLowerCase() === 'r') {
    return { winner, margin: 'resign' };
  }
  const margin = parseFloat(marginStr);
  if (isNaN(margin)) return null;
  return { winner, margin };
}

/** Convert GTP coordinate (e.g., "pd") to board (x, y) */
export function gtpCoordToPoint(coord: string): { x: number; y: number } | null {
  const match = coord.trim().toLowerCase().match(/^([a-z])([a-z])$/);
  if (!match) return null;
  const rawX = match[1].charCodeAt(0) - 'a'.charCodeAt(0);
  const rawY = match[2].charCodeAt(0) - 'a'.charCodeAt(0);
  return {
    x: rawX >= 8 ? rawX - 1 : rawX,
    y: rawY >= 8 ? rawY - 1 : rawY,
  };
}

/** Convert board (x, y) to GTP coordinate (e.g., "pd") */
export function pointToGTPCoord(x: number, y: number): string {
  const col = x >= 8 ? x + 1 : x;
  const row = y >= 8 ? y + 1 : y;
  return String.fromCharCode('a'.charCodeAt(0) + col) + String.fromCharCode('a'.charCodeAt(0) + row);
}

// ================================================================
// AI Analysis Adapter
// ================================================================

/**
 * AIAdapter — bridges a GobanEngine with a GTPClient.
 */
export class AIAdapter {
  private engine: GobanEngine;
  private client: GTPClient;

  constructor(engine: GobanEngine, client: GTPClient) {
    this.engine = engine;
    this.client = client;
  }

  /** Generate the next move for the current player */
  async generateMove(): Promise<{ x: number; y: number } | { pass: true } | null> {
    const state = this.engine.getBoardState();
    const color = state.currentPlayer === 1 ? 'black' : 'white';

    const resp = await this.client.genmove(color);
    if (!resp.success) return null;

    return parseGenmoveResponse(resp.body);
  }

  /** Synchronize the full board state to the engine */
  async syncBoard(): Promise<void> {
    await this.client.clearBoard();

    const moveTree = this.engine.getMoveTree();
    let node = moveTree.root;
    const moves: Array<{ x: number; y: number; color: 'black' | 'white' }> = [];

    while (node.children.length > 0) {
      node = node.children[0];
      if (node.move) {
        moves.push({
          x: node.move.x,
          y: node.move.y,
          color: node.move.color === 1 ? 'black' : 'white',
        });
      }
    }

    for (const move of moves) {
      const coord = pointToGTPCoord(move.x, move.y);
      await this.client.playMove(move.color, coord);
    }
  }
}

// ================================================================
// Factory functions
// ================================================================

export function createGTPClient(config: GTPConfig): GTPClient {
  return new GTPClient(config);
}

export function createAIAdapter(engine: GobanEngine, client: GTPClient): AIAdapter {
  return new AIAdapter(engine, client);
}