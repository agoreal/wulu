import type { BoardState, Point, StoneColor, IGobanEngine } from '@wulu/core';
import type { Theme, RendererEventHandler, RendererEvent, Marker } from '../RendererBase';
import { getTheme } from '../themes/index';

/** Move history entry for last-move marker */
interface MoveRecord {
  x: number;
  y: number;
  color: StoneColor;
}

/**
 * CanvasRenderer — 4-layer canvas renderer with full feature set.
 *
 * Layers:
 * 1. boardLayer  — background, grid, star points, coordinate labels
 * 2. shadowLayer — stone drop shadows
 * 3. stoneLayer  — black/white stones with gradients
 * 4. markerLayer — markers, arrows, last-move indicator, hover preview
 */
export class CanvasRenderer {
  private container: HTMLElement;
  private theme: Theme;
  private engine: IGobanEngine;
  private boardLayer: HTMLCanvasElement;
  private shadowLayer: HTMLCanvasElement;
  private stoneLayer: HTMLCanvasElement;
  private markerLayer: HTMLCanvasElement;
  private boardCtx: CanvasRenderingContext2D;
  private shadowCtx: CanvasRenderingContext2D;
  private stoneCtx: CanvasRenderingContext2D;
  private markerCtx: CanvasRenderingContext2D;
  private dpr: number;
  private cellSize = 0;
  private padding = 0;
  private boardSizePx = 0;
  private lastMove: MoveRecord | null = null;
  private boardState: BoardState | null = null;
  private listeners = new Map<RendererEvent, Set<RendererEventHandler>>();
  private hoverPoint: Point | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private domListeners: { type: string; handler: EventListener }[] = [];

  // Options
  private showCoordinates = true;
  private interactive = true;
  private hoverPreview = true;
  private useImageStones = false;
  private markers: Map<string, Marker[]> = new Map();

  // Cached stone textures (procedurally generated)
  private blackStoneImage: HTMLCanvasElement | null = null;
  private whiteStoneImage: HTMLCanvasElement | null = null;

  // Custom user-provided images
  private boardImage: HTMLImageElement | null = null;
  private customStoneBlack: HTMLImageElement | null = null;
  private customStoneWhite: HTMLImageElement | null = null;

  constructor(
    container: HTMLElement,
    engine: IGobanEngine,
    options: {
      theme?: string;
      showCoordinates?: boolean;
      interactive?: boolean;
      hoverPreview?: boolean;
      useImageStones?: boolean;
      boardImage?: string;
      stoneImageBlack?: string;
      stoneImageWhite?: string;
    } = {},
  ) {
    this.container = container;
    this.engine = engine;
    this.theme = getTheme(options.theme ?? 'kaya');
    this.showCoordinates = options.showCoordinates ?? true;
    this.interactive = options.interactive ?? true;
    this.hoverPreview = options.hoverPreview ?? true;
    this.useImageStones = options.useImageStones ?? false;
    this.dpr = window.devicePixelRatio || 1;

    // Create 4 canvas layers
    this.boardLayer = this.createCanvas();
    this.shadowLayer = this.createCanvas();
    this.stoneLayer = this.createCanvas();
    this.markerLayer = this.createCanvas();

    this.boardCtx = this.boardLayer.getContext('2d')!;
    this.shadowCtx = this.shadowLayer.getContext('2d')!;
    this.stoneCtx = this.stoneLayer.getContext('2d')!;
    this.markerCtx = this.markerLayer.getContext('2d')!;

    // Generate stone textures if using image-based stones
    if (this.useImageStones) {
      this.generateStoneTextures();
    }

    // Load custom images if provided
    if (options.boardImage) {
      this.loadBoardImage(options.boardImage);
    }
    if (options.stoneImageBlack && options.stoneImageWhite) {
      this.loadStoneImages(options.stoneImageBlack, options.stoneImageWhite);
    }

    container.appendChild(this.boardLayer);
    container.appendChild(this.shadowLayer);
    container.appendChild(this.stoneLayer);
    container.appendChild(this.markerLayer);

    // Bind engine events
    engine.on('move', (data: any) => {
      this.lastMove = { x: data.x, y: data.y, color: data.color };
      this.boardState = engine.getBoardState();
      if (this.boardState) this.render(this.boardState);
    });

    engine.on('navigation', () => {
      this.boardState = engine.getBoardState();
      if (this.boardState) this.render(this.boardState);
    });

    // Bind interaction
    if (this.interactive) {
      this.bindInteraction();
    }

    // Auto-resize when container changes size
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.resize();
      });
      this.resizeObserver.observe(container);
    }
  }

  // ================================================================
  // Public API
  // ================================================================

  render(state: BoardState): void {
    this.boardState = state;
    this.calculateDimensions(state.size);
    // Clear dynamic layers before drawing
    this.clearLayer(this.shadowCtx);
    this.clearLayer(this.stoneCtx);
    this.clearLayer(this.markerCtx);
    this.drawBoard(state);
    this.drawShadows(state);
    this.drawStones(state);
    this.drawMarkers(state);
  }

  setTheme(name: string): void {
    this.theme = getTheme(name);
    if (this.useImageStones) {
      this.generateStoneTextures();
    }
    this.redraw();
  }

  setOptions(options: Partial<{
    showCoordinates: boolean;
    interactive: boolean;
    hoverPreview: boolean;
    useImageStones: boolean;
    boardImage: string;
    stoneImageBlack: string;
    stoneImageWhite: string;
  }>): void {
    if (options.showCoordinates !== undefined) this.showCoordinates = options.showCoordinates;
    if (options.interactive !== undefined) this.interactive = options.interactive;
    if (options.hoverPreview !== undefined) this.hoverPreview = options.hoverPreview;
    if (options.useImageStones !== undefined) {
      this.useImageStones = options.useImageStones;
      if (this.useImageStones && !this.blackStoneImage) {
        this.generateStoneTextures();
      }
    }
    if (options.boardImage !== undefined) {
      this.loadBoardImage(options.boardImage);
    }
    if (options.stoneImageBlack !== undefined && options.stoneImageWhite !== undefined) {
      this.loadStoneImages(options.stoneImageBlack, options.stoneImageWhite);
    }
    this.redraw();
  }

  /**
   * Set SGF markers to be rendered on the board.
   * @param markers Map from "x,y" coordinate string to array of markers.
   */
  setMarkers(markers: Map<string, Marker[]>): void {
    this.markers = markers;
    if (this.boardState) {
      this.clearLayer(this.markerCtx);
      this.drawMarkers(this.boardState);
    }
  }

  /** Clear all SGF markers */
  clearMarkers(): void {
    this.markers = new Map();
    if (this.boardState) {
      this.clearLayer(this.markerCtx);
      this.drawMarkers(this.boardState);
    }
  }

  redraw(): void {
    this.clearLayer(this.boardCtx);
    this.clearLayer(this.shadowCtx);
    this.clearLayer(this.stoneCtx);
    this.clearLayer(this.markerCtx);
    if (this.boardState) {
      this.render(this.boardState);
    }
  }

  destroy(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    // Remove DOM event listeners
    for (const { type, handler } of this.domListeners) {
      this.markerLayer.removeEventListener(type, handler);
    }
    this.domListeners = [];
    this.boardLayer.remove();
    this.shadowLayer.remove();
    this.stoneLayer.remove();
    this.markerLayer.remove();
    this.listeners.clear();
    // Clear image references
    this.boardImage = null;
    this.customStoneBlack = null;
    this.customStoneWhite = null;
    this.blackStoneImage = null;
    this.whiteStoneImage = null;
  }

  resize(): void {
    if (this.boardState) {
      this.render(this.boardState);
    }
  }

  xy2ij(px: number, py: number): Point {
    const rect = this.boardLayer.getBoundingClientRect();
    const scaleX = this.boardSizePx / rect.width;
    const scaleY = this.boardSizePx / rect.height;
    const x = Math.round((px * scaleX - this.padding) / this.cellSize);
    const y = Math.round((py * scaleY - this.padding) / this.cellSize);
    return { x, y };
  }

  on(event: RendererEvent, handler: RendererEventHandler): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(handler);
  }

  off(event: RendererEvent, handler: RendererEventHandler): void {
    this.listeners.get(event)?.delete(handler);
  }

  private emit(event: RendererEvent, data: any): void {
    this.listeners.get(event)?.forEach((h) => h(data));
  }

  // ================================================================
  // Canvas Setup
  // ================================================================

  private createCanvas(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.style.position = 'absolute';
    canvas.style.top = '0';
    canvas.style.left = '0';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.pointerEvents = 'none'; // events handled by markerLayer only
    return canvas;
  }

  private calculateDimensions(size: number): void {
    const containerWidth = this.container.clientWidth;
    const containerHeight = this.container.clientHeight;
    const maxSize = Math.min(containerWidth, containerHeight);

    // Snap cellSize to integer to eliminate sub-pixel rendering:
    // - grid lines at integer positions → consistent thickness
    // - stone centers at integer positions → no aliasing
    // - boardSizePx becomes multiple of (size+1) → exact DPR ratio
    this.cellSize = Math.round(maxSize / (size + 1));
    this.boardSizePx = this.cellSize * (size + 1);
    this.padding = this.cellSize;

    const canvasSize = this.boardSizePx * this.dpr;
    for (const canvas of [this.boardLayer, this.shadowLayer, this.stoneLayer, this.markerLayer]) {
      canvas.width = canvasSize;
      canvas.height = canvasSize;
      canvas.style.width = this.boardSizePx + 'px';
      canvas.style.height = this.boardSizePx + 'px';
    }
  }

  // ================================================================
  // Layer 1: Board
  // ================================================================

  private drawBoard(state: BoardState): void {
    const ctx = this.boardCtx;
    const size = state.size;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Background — image or solid color
    if (this.boardImage) {
      ctx.drawImage(this.boardImage, 0, 0, this.boardSizePx, this.boardSizePx);
    } else {
      ctx.fillStyle = this.theme.boardBg;
      ctx.fillRect(0, 0, this.boardSizePx, this.boardSizePx);
    }

    // Outer border (2 physical pixels)
    ctx.strokeStyle = this.theme.boardOuterBorder;
    ctx.lineWidth = 2 / this.dpr;
    ctx.strokeRect(
      this.padding - this.cellSize * 0.1,
      this.padding - this.cellSize * 0.1,
      (size - 1) * this.cellSize + this.cellSize * 0.2,
      (size - 1) * this.cellSize + this.cellSize * 0.2,
    );

    // Grid lines (1 physical pixel = hairline)
    // Offset by 0.5 physical pixels to land on pixel center, not boundary
    const hairline = 0.5 / this.dpr;
    ctx.strokeStyle = this.theme.boardLine;
    ctx.lineWidth = 1 / this.dpr;
    for (let i = 0; i < size; i++) {
      const pos = this.padding + i * this.cellSize + hairline;
      const start = this.padding + hairline;
      const end = this.padding + (size - 1) * this.cellSize + hairline;
      ctx.beginPath();
      ctx.moveTo(start, pos);
      ctx.lineTo(end, pos);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(pos, start);
      ctx.lineTo(pos, end);
      ctx.stroke();
    }

    // Star points (hoshi)
    ctx.fillStyle = this.theme.starPoint;
    for (const [sx, sy] of getStarPoints(size)) {
      ctx.beginPath();
      ctx.arc(
        this.padding + sx * this.cellSize,
        this.padding + sy * this.cellSize,
        this.cellSize * 0.1,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }

    // Coordinate labels
    if (this.showCoordinates) {
      this.drawCoordinates(ctx, size);
    }

    ctx.restore();
  }

  private drawCoordinates(ctx: CanvasRenderingContext2D, size: number): void {
    ctx.font = `${this.cellSize * 0.35}px ${this.theme.coordFontFamily}`;
    ctx.fillStyle = this.theme.coordColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const labelOffset = this.cellSize * 0.7;

    for (let i = 0; i < size; i++) {
      const pos = this.padding + i * this.cellSize;

      // Column labels (A-Z, skip I)
      const colLabel = indexToLabel(i);
      ctx.fillText(colLabel, pos, this.padding - labelOffset);
      ctx.fillText(colLabel, pos, this.padding + (size - 1) * this.cellSize + labelOffset);

      // Row labels (1-19, top-to-bottom reversed)
      const rowLabel = String(size - i);
      ctx.fillText(rowLabel, this.padding - labelOffset, pos);
      ctx.fillText(rowLabel, this.padding + (size - 1) * this.cellSize + labelOffset, pos);
    }
  }

  // ================================================================
  // Layer 2: Shadows
  // ================================================================

  private drawShadows(state: BoardState): void {
    const ctx = this.shadowCtx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    const radius = this.cellSize * 0.45;
    const shadowOffset = this.cellSize * 0.06;

    for (let y = 0; y < state.size; y++) {
      for (let x = 0; x < state.size; x++) {
        if (state.board[y][x] === 0) continue;

        const cx = this.padding + x * this.cellSize + shadowOffset;
        const cy = this.padding + y * this.cellSize + shadowOffset;

        const gradient = ctx.createRadialGradient(cx, cy, radius * 0.3, cx, cy, radius * 1.1);
        gradient.addColorStop(0, this.theme.shadowColor);
        gradient.addColorStop(0.7, 'rgba(0,0,0,0.08)');
        gradient.addColorStop(1, 'rgba(0,0,0,0)');

        ctx.beginPath();
        ctx.arc(cx, cy, radius * 1.1, 0, Math.PI * 2);
        ctx.fillStyle = gradient;
        ctx.fill();
      }
    }

    ctx.restore();
  }

  // ================================================================
  // Layer 3: Stones
  // ================================================================

  private drawStones(state: BoardState): void {
    const ctx = this.stoneCtx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    const radius = this.cellSize * 0.45;

    for (let y = 0; y < state.size; y++) {
      for (let x = 0; x < state.size; x++) {
        const color = state.board[y][x];
        if (color === 0) continue;

        const cx = this.padding + x * this.cellSize;
        const cy = this.padding + y * this.cellSize;

        this.drawStone(ctx, cx, cy, radius, color);
      }
    }

    ctx.restore();
  }

  private drawStone(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    color: StoneColor,
  ): void {
    const isBlack = color === 1;

    // Custom user-provided stone images take priority
    if (isBlack && this.customStoneBlack) {
      this.drawImageStone(ctx, cx, cy, radius, isBlack);
      return;
    }
    if (!isBlack && this.customStoneWhite) {
      this.drawImageStone(ctx, cx, cy, radius, isBlack);
      return;
    }

    // Procedural stone textures
    if (this.useImageStones && this.blackStoneImage && this.whiteStoneImage) {
      this.drawImageStone(ctx, cx, cy, radius, isBlack);
      return;
    }

    this.drawGradientStone(ctx, cx, cy, radius, isBlack);
  }

  /**
   * Procedural stone texture generation using offscreen canvas.
   * Creates realistic clamshell (white) and slate (black) stone textures.
   * No external image files needed.
   */
  private generateStoneTextures(): void {
    const texSize = 128; // texture resolution
    const dpr = Math.max(1, this.dpr);

    this.blackStoneImage = this.createStoneTexture(texSize, dpr, {
      base: this.theme.stoneBlack,
      highlight: this.theme.stoneBlackHighlight,
      border: this.theme.stoneBlackBorder,
    });
    this.whiteStoneImage = this.createStoneTexture(texSize, dpr, {
      base: this.theme.stoneWhite,
      highlight: this.theme.stoneWhiteHighlight,
      border: this.theme.stoneWhiteBorder,
    });
  }

  private createStoneTexture(
    size: number,
    dpr: number,
    colors: { base: string; highlight: string; border: string },
  ): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(dpr, dpr);

    const cx = size / 2;
    const cy = size / 2;
    const r = size / 2 - 1; // 1px margin for border

    // Base fill
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = colors.base;
    ctx.fill();

    // Add subtle noise texture
    const imageData = ctx.getImageData(0, 0, size * dpr, size * dpr);
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
      // Apply subtle grain with ~3% variance
      const noise = (Math.random() - 0.5) * 15;
      data[i] = Math.min(255, Math.max(0, data[i] + noise));
      data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + noise));
      data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + noise));
    }
    ctx.putImageData(imageData, 0, 0);

    // Highlight gradient (top-left reflection)
    const hlX = cx - r * 0.3;
    const hlY = cy - r * 0.3;
    const gradient = ctx.createRadialGradient(hlX, hlY, r * 0.05, cx, cy, r);
    gradient.addColorStop(0, colors.highlight);
    gradient.addColorStop(0.6, colors.base);
    // Darken edge
    gradient.addColorStop(1, this.darken(colors.base, 0.85));
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = gradient;
    ctx.fill();

    // Thin border
    ctx.beginPath();
    ctx.arc(cx, cy, r - 0.5, 0, Math.PI * 2);
    ctx.strokeStyle = colors.border;
    ctx.lineWidth = 1;
    ctx.stroke();

    return canvas;
  }

  /** Darken a hex color by a factor (0-1) */
  private darken(hex: string, factor: number): string {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    const f = Math.max(0, Math.min(1, factor));
    return `rgb(${Math.round(r * f)},${Math.round(g * f)},${Math.round(b * f)})`;
  }

  private drawImageStone(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    isBlack: boolean,
  ): void {
    const img = isBlack
      ? (this.customStoneBlack ?? this.blackStoneImage!)
      : (this.customStoneWhite ?? this.whiteStoneImage!);
    const size = radius * 2;
    ctx.drawImage(img, cx - radius, cy - radius, size, size);
  }

  private drawGradientStone(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    isBlack: boolean,
  ): void {
    const borderColor = isBlack ? this.theme.stoneBlackBorder : this.theme.stoneWhiteBorder;
    const stoneColor = isBlack ? this.theme.stoneBlack : this.theme.stoneWhite;
    const highlightColor = isBlack ? this.theme.stoneBlackHighlight : this.theme.stoneWhiteHighlight;

    // Border — drawn as filled circle (slightly larger) instead of stroke.
    // fill() anti-aliases curves smoothly; stroke() at 1px looks jagged.
    const borderWidth = 1 / this.dpr;
    ctx.beginPath();
    ctx.arc(cx, cy, radius + borderWidth, 0, Math.PI * 2);
    ctx.fillStyle = borderColor;
    ctx.fill();

    // Stone body
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = stoneColor;
    ctx.fill();

    // Highlight gradient (top-left light reflection)
    const hlX = cx - radius * 0.3;
    const hlY = cy - radius * 0.3;
    const gradient = ctx.createRadialGradient(hlX, hlY, radius * 0.05, cx, cy, radius);
    gradient.addColorStop(0, highlightColor);
    gradient.addColorStop(1, stoneColor);
    ctx.fillStyle = gradient;
    ctx.fill();
  }

  // ================================================================
  // Custom Image Loading
  // ================================================================

  /** Load a custom board background image from a URL or data-URI */
  loadBoardImage(src: string): void {
    if (!src) {
      this.boardImage = null;
      this.redraw();
      return;
    }
    const img = new Image();
    img.onload = () => {
      this.boardImage = img;
      this.redraw();
    };
    img.onerror = () => {
      console.warn(`[Wulu] Failed to load board image: ${src}`);
    };
    img.src = src;
  }

  /** Load custom stone images from URLs or data-URIs */
  loadStoneImages(blackSrc: string, whiteSrc: string): void {
    if (!blackSrc || !whiteSrc) {
      this.customStoneBlack = null;
      this.customStoneWhite = null;
      this.redraw();
      return;
    }
    let loaded = 0;
    const tryRedraw = () => {
      loaded++;
      if (loaded === 2) this.redraw();
    };

    const blackImg = new Image();
    blackImg.onload = () => {
      this.customStoneBlack = blackImg;
      tryRedraw();
    };
    blackImg.onerror = () => {
      console.warn(`[Wulu] Failed to load black stone image: ${blackSrc}`);
      tryRedraw();
    };
    blackImg.src = blackSrc;

    const whiteImg = new Image();
    whiteImg.onload = () => {
      this.customStoneWhite = whiteImg;
      tryRedraw();
    };
    whiteImg.onerror = () => {
      console.warn(`[Wulu] Failed to load white stone image: ${whiteSrc}`);
      tryRedraw();
    };
    whiteImg.src = whiteSrc;
  }

  // ================================================================
  // Layer 4: Markers
  // ================================================================

  private drawMarkers(state: BoardState): void {
    const ctx = this.markerCtx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    const radius = this.cellSize * 0.45;

    // Last move marker
    if (this.lastMove) {
      const cx = this.padding + this.lastMove.x * this.cellSize;
      const cy = this.padding + this.lastMove.y * this.cellSize;
      const isBlack = this.lastMove.color === 1;

      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.35, 0, Math.PI * 2);
      ctx.fillStyle = isBlack ? '#ffffff' : this.theme.lastMoveColor;
      ctx.fill();
      ctx.strokeStyle = isBlack ? this.theme.lastMoveColor : 'transparent';
      ctx.lineWidth = 1 / this.dpr;
      ctx.stroke();
    }

    // SGF markers (TR, SQ, CR, MA, LB)
    this.drawSGFMarkers(ctx, state);

    // Hover preview (only on empty intersections)
    if (this.hoverPoint && this.hoverPreview) {
      const isEmpty = state.board[this.hoverPoint.y]?.[this.hoverPoint.x] === 0;
      if (isEmpty) {
        const hx = this.padding + this.hoverPoint.x * this.cellSize;
        const hy = this.padding + this.hoverPoint.y * this.cellSize;
        const isBlack = state.currentPlayer === 1;

        ctx.globalAlpha = 0.4;
        ctx.beginPath();
        ctx.arc(hx, hy, radius, 0, Math.PI * 2);
        ctx.fillStyle = isBlack ? this.theme.stoneBlack : this.theme.stoneWhite;
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    ctx.restore();
  }

  /**
   * Draw SGF markers: TR (triangle), SQ (square), CR (circle), MA (cross), LB (label).
   */
  private drawSGFMarkers(ctx: CanvasRenderingContext2D, state: BoardState): void {
    if (this.markers.size === 0) return;

    const markerColor = this.theme.markerColor || '#e74c3c';
    const half = this.cellSize * 0.38;

    for (const [key, marks] of this.markers.entries()) {
      const [x, y] = key.split(',').map(Number);
      if (x < 0 || x >= state.size || y < 0 || y >= state.size) continue;

      const cx = this.padding + x * this.cellSize;
      const cy = this.padding + y * this.cellSize;

      for (const mark of marks) {
        const color = mark.color || markerColor;
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = Math.max(2, this.cellSize * 0.08);

        switch (mark.type) {
          case 'triangle': {
            ctx.beginPath();
            ctx.moveTo(cx, cy - half);
            ctx.lineTo(cx + half * 0.87, cy + half * 0.5);
            ctx.lineTo(cx - half * 0.87, cy + half * 0.5);
            ctx.closePath();
            ctx.stroke();
            break;
          }
          case 'square': {
            ctx.fillRect(cx - half, cy - half, half * 2, half * 2);
            break;
          }
          case 'circle': {
            ctx.beginPath();
            ctx.arc(cx, cy, half * 0.8, 0, Math.PI * 2);
            ctx.stroke();
            break;
          }
          case 'cross': {
            ctx.beginPath();
            ctx.moveTo(cx - half, cy - half);
            ctx.lineTo(cx + half, cy + half);
            ctx.moveTo(cx + half, cy - half);
            ctx.lineTo(cx - half, cy + half);
            ctx.stroke();
            break;
          }
          case 'letter':
          case 'number': {
            const label = mark.label || '';
            ctx.font = `bold ${this.cellSize * 0.5}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = color;
            ctx.fillText(label, cx, cy + 1);
            break;
          }
        }
      }
    }
  }

  // ================================================================
  // Interaction
  // ================================================================

  private bindInteraction(): void {
    // Enable pointer events on the top layer only
    this.markerLayer.style.pointerEvents = 'auto';

    const clickHandler = (e: Event) => {
      const me = e as MouseEvent;
      const rect = this.markerLayer.getBoundingClientRect();
      const px = me.clientX - rect.left;
      const py = me.clientY - rect.top;
      const point = this.xy2ij(px, py);

      if (point.x >= 0 && point.x < (this.boardState?.size ?? 19) &&
          point.y >= 0 && point.y < (this.boardState?.size ?? 19)) {
        this.emit('click', point);
        // Forward to engine
        try {
          this.engine.place(point.x, point.y);
        } catch (_) {
          // Illegal move — engine throws, renderer just ignores
        }
      }
    };

    const moveHandler = (e: Event) => {
      if (!this.hoverPreview) return;
      const me = e as MouseEvent;
      const rect = this.markerLayer.getBoundingClientRect();
      const px = me.clientX - rect.left;
      const py = me.clientY - rect.top;
      const point = this.xy2ij(px, py);

      if (point.x >= 0 && point.x < (this.boardState?.size ?? 19) &&
          point.y >= 0 && point.y < (this.boardState?.size ?? 19)) {
        if (!this.hoverPoint || this.hoverPoint.x !== point.x || this.hoverPoint.y !== point.y) {
          this.hoverPoint = point;
          this.emit('hover', point);
          if (this.boardState) {
            this.clearLayer(this.markerCtx);
            this.drawMarkers(this.boardState);
          }
        }
      } else if (this.hoverPoint) {
        this.hoverPoint = null;
        this.emit('hover-out', {});
        if (this.boardState) {
          this.clearLayer(this.markerCtx);
          this.drawMarkers(this.boardState);
        }
      }
    };

    const leaveHandler = () => {
      this.hoverPoint = null;
      this.emit('hover-out', {});
      if (this.boardState) {
        this.clearLayer(this.markerCtx);
        this.drawMarkers(this.boardState);
      }
    };

    this.markerLayer.addEventListener('click', clickHandler);
    this.markerLayer.addEventListener('mousemove', moveHandler);
    this.markerLayer.addEventListener('mouseleave', leaveHandler);

    this.domListeners.push(
      { type: 'click', handler: clickHandler },
      { type: 'mousemove', handler: moveHandler },
      { type: 'mouseleave', handler: leaveHandler },
    );
  }

  // ================================================================
  // Helpers
  // ================================================================

  private clearLayer(ctx: CanvasRenderingContext2D): void {
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }
}

// ================================================================
// Star Points
// ================================================================

function getStarPoints(size: number): [number, number][] {
  if (size === 19) {
    return [
      [3, 3], [3, 9], [3, 15],
      [9, 3], [9, 9], [9, 15],
      [15, 3], [15, 9], [15, 15],
    ];
  }
  if (size === 13) {
    return [
      [3, 3], [3, 6], [3, 9],
      [6, 3], [6, 6], [6, 9],
      [9, 3], [9, 6], [9, 9],
    ];
  }
  if (size === 9) {
    return [
      [2, 2], [2, 4], [2, 6],
      [4, 2], [4, 4], [4, 6],
      [6, 2], [6, 4], [6, 6],
    ];
  }
  return [];
}

// ================================================================
// Coordinate Label
// ================================================================

function indexToLabel(i: number): string {
  // Skip 'I' as per Go convention
  const code = 'A'.charCodeAt(0) + i;
  return code >= 73 ? String.fromCharCode(code + 1) : String.fromCharCode(code);
}