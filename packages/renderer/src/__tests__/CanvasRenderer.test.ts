/**
 * @vitest-environment happy-dom
 *
 * CanvasRenderer tests — requires a DOM environment (happy-dom).
 * Canvas rendering is mocked since happy-dom doesn't support Canvas API.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createEngine } from '@wulu/core';
import { CanvasRenderer, createRenderer } from '../index';

// Mock Canvas 2D context since happy-dom doesn't support it
function createMockContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  return {
    canvas,
    save: vi.fn(),
    restore: vi.fn(),
    scale: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    arcTo: vi.fn(),
    bezierCurveTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    rect: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    clearRect: vi.fn(),
    fillText: vi.fn(),
    strokeText: vi.fn(),
    measureText: vi.fn(() => ({ width: 10, actualBoundingBoxAscent: 10, actualBoundingBoxDescent: 2, fontBoundingBoxAscent: 10, fontBoundingBoxDescent: 2 })),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() } as any)),
    createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() } as any)),
    createPattern: vi.fn(),
    drawImage: vi.fn(),
    getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(), width: 0, height: 0, colorSpace: 'srgb' })),
    putImageData: vi.fn(),
    clip: vi.fn(),
    setTransform: vi.fn(),
    transform: vi.fn(),
    resetTransform: vi.fn(),
    getTransform: vi.fn(() => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 })),
    setLineDash: vi.fn(),
    getLineDash: vi.fn(() => []),
    isPointInPath: vi.fn(() => false),
    isPointInStroke: vi.fn(() => false),
    createImageData: vi.fn(() => ({ data: new Uint8ClampedArray(), width: 0, height: 0, colorSpace: 'srgb' })),
    // Styling properties
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    lineCap: 'butt' as CanvasLineCap,
    lineJoin: 'miter' as CanvasLineJoin,
    miterLimit: 10,
    lineDashOffset: 0,
    font: '10px sans-serif',
    textAlign: 'start' as CanvasTextAlign,
    textBaseline: 'alphabetic' as CanvasTextBaseline,
    direction: 'ltr' as CanvasDirection,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over' as GlobalCompositeOperation,
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'low' as ImageSmoothingQuality,
    shadowBlur: 0,
    shadowColor: 'rgba(0,0,0,0)',
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    filter: 'none',
    getContextAttributes: vi.fn(() => ({ alpha: true, desynchronized: false, colorSpace: 'srgb', willReadFrequently: false })),
    roundRect: vi.fn(),
    drawFocusIfNeeded: vi.fn(),
    scrollPathIntoView: vi.fn(),
  } as unknown as CanvasRenderingContext2D;
}

describe('CanvasRenderer', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    container.style.width = '560px';
    container.style.height = '560px';
    Object.defineProperty(container, 'clientWidth', { value: 560 });
    Object.defineProperty(container, 'clientHeight', { value: 560 });
    document.body.appendChild(container);

    // Mock canvas getContext
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
      this: HTMLCanvasElement,
      _contextType: string,
    ) {
      return createMockContext(this) as any;
    });
  });

  // --- Construction ---

  it('creates a CanvasRenderer instance', () => {
    const engine = createEngine({ size: 19 });
    const renderer = new CanvasRenderer(container, engine);
    expect(renderer).toBeDefined();
    expect(container.querySelectorAll('canvas').length).toBe(4);
    renderer.destroy();
  });

  it('creates renderer via factory createRenderer', () => {
    const engine = createEngine({ size: 19 });
    const renderer = createRenderer({ engine, container });
    expect(renderer).toBeInstanceOf(CanvasRenderer);
    renderer.destroy();
  });

  it('createRenderer accepts CSS selector string', () => {
    container.id = 'test-board';
    const engine = createEngine({ size: 19 });
    const renderer = createRenderer({ engine, container: '#test-board' });
    expect(renderer).toBeDefined();
    renderer.destroy();
  });

  it('createRenderer throws for missing container', () => {
    const engine = createEngine({ size: 19 });
    expect(() => createRenderer({ engine, container: '#nonexistent' })).toThrow(
      '[Wulu] Container not found',
    );
  });

  it('createRenderer throws for non-HTMLElement', () => {
    const engine = createEngine({ size: 19 });
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    expect(() => createRenderer({ engine, container: svg as any })).toThrow(
      '[Wulu] Container must be an HTMLElement',
    );
  });

  // --- Rendering ---

  it('render does not throw for empty board', () => {
    const engine = createEngine({ size: 19 });
    const renderer = new CanvasRenderer(container, engine);
    expect(() => {
      renderer.render(engine.getBoardState());
    }).not.toThrow();
    renderer.destroy();
  });

  it('render does not throw for 9x9 board', () => {
    const engine = createEngine({ size: 9 });
    const renderer = new CanvasRenderer(container, engine);
    expect(() => {
      renderer.render(engine.getBoardState());
    }).not.toThrow();
    renderer.destroy();
  });

  it('render does not throw for 13x13 board', () => {
    const engine = createEngine({ size: 13 });
    const renderer = new CanvasRenderer(container, engine);
    expect(() => {
      renderer.render(engine.getBoardState());
    }).not.toThrow();
    renderer.destroy();
  });

  // --- Theme ---

  it('setTheme changes the theme', () => {
    const engine = createEngine({ size: 19 });
    const renderer = new CanvasRenderer(container, engine);
    renderer.render(engine.getBoardState());
    expect(() => renderer.setTheme('walnut')).not.toThrow();
    expect(() => renderer.setTheme('high-contrast')).not.toThrow();
    expect(() => renderer.setTheme('nonexistent')).not.toThrow();
    renderer.destroy();
  });

  // --- Options ---

  it('setOptions updates options without error', () => {
    const engine = createEngine({ size: 19 });
    const renderer = new CanvasRenderer(container, engine);
    renderer.render(engine.getBoardState());
    expect(() => {
      renderer.setOptions({ showCoordinates: false });
      renderer.setOptions({ interactive: false });
      renderer.setOptions({ hoverPreview: false });
    }).not.toThrow();
    renderer.destroy();
  });

  // --- Interaction ---

  it('xy2ij converts pixel coordinates to board indices', () => {
    const engine = createEngine({ size: 19 });
    const renderer = new CanvasRenderer(container, engine);
    renderer.render(engine.getBoardState());

    const point = renderer.xy2ij(280, 280);
    expect(point).toHaveProperty('x');
    expect(point).toHaveProperty('y');
    expect(typeof point.x).toBe('number');
    expect(typeof point.y).toBe('number');
    renderer.destroy();
  });

  // --- Event System ---

  it('on and off manage event listeners', () => {
    const engine = createEngine({ size: 19 });
    const renderer = new CanvasRenderer(container, engine);
    const handler = () => {};
    renderer.on('click', handler);
    renderer.off('click', handler);
    renderer.destroy();
  });

  // --- Lifecycle ---

  it('redraw does not throw', () => {
    const engine = createEngine({ size: 19 });
    const renderer = new CanvasRenderer(container, engine);
    renderer.render(engine.getBoardState());
    expect(() => renderer.redraw()).not.toThrow();
    renderer.destroy();
  });

  it('destroy removes canvas elements', () => {
    const engine = createEngine({ size: 19 });
    const renderer = new CanvasRenderer(container, engine);
    renderer.destroy();
    expect(container.querySelectorAll('canvas').length).toBe(0);
  });

  it('resize does not throw', () => {
    const engine = createEngine({ size: 19 });
    const renderer = new CanvasRenderer(container, engine);
    renderer.render(engine.getBoardState());
    expect(() => renderer.resize()).not.toThrow();
    renderer.destroy();
  });

  // --- Engine Integration ---

  it('renders stones after engine.place()', () => {
    const engine = createEngine({ size: 19 });
    const renderer = new CanvasRenderer(container, engine);

    engine.place(3, 15);
    const state = engine.getBoardState();
    expect(() => renderer.render(state)).not.toThrow();
    expect(state.board[15][3]).toBe(1);

    renderer.destroy();
  });

  it('handles multiple stone placements', () => {
    const engine = createEngine({ size: 19 });
    const renderer = new CanvasRenderer(container, engine);

    for (let i = 0; i < 10; i++) {
      engine.place(i, 0);
      expect(() => renderer.render(engine.getBoardState())).not.toThrow();
    }

    renderer.destroy();
  });

  it('handles undo visually', () => {
    const engine = createEngine({ size: 19 });
    const renderer = new CanvasRenderer(container, engine);

    engine.place(3, 15);
    renderer.render(engine.getBoardState());
    engine.undo();
    expect(() => renderer.render(engine.getBoardState())).not.toThrow();

    renderer.destroy();
  });

  // --- Canvas Layers ---

  it('creates exactly 4 canvas layers', () => {
    const engine = createEngine({ size: 19 });
    const renderer = new CanvasRenderer(container, engine);
    const canvases = container.querySelectorAll('canvas');
    expect(canvases.length).toBe(4);
    canvases.forEach((canvas) => {
      expect(canvas.style.position).toBe('absolute');
    });
    renderer.destroy();
  });

  // --- Board correctness ---

  it('board renders with all 4 canvas layers having content', () => {
    const engine = createEngine({ size: 19 });
    const renderer = new CanvasRenderer(container, engine);
    renderer.render(engine.getBoardState());

    const canvases = container.querySelectorAll('canvas');
    expect(canvases.length).toBe(4);
    // All canvases should have non-zero dimensions
    canvases.forEach((canvas) => {
      expect(canvas.width).toBeGreaterThan(0);
      expect(canvas.height).toBeGreaterThan(0);
    });

    renderer.destroy();
  });
});