import { CanvasRenderer } from './renderers/CanvasRenderer';
import type { RendererOptions } from './RendererBase';

/**
 * Factory function to create a CanvasRenderer.
 *
 * This is the recommended entry point for most users.
 * It handles container resolution (string selector → HTMLElement) and defaults.
 *
 * @example
 * ```ts
 * import { createEngine } from '@wulu/core';
 * import { createRenderer } from '@wulu/renderer';
 *
 * const engine = createEngine({ size: 19 });
 * const renderer = createRenderer({
 *   engine,
 *   container: '#board',
 *   theme: 'kaya',
 * });
 * ```
 */
export function createRenderer(options: RendererOptions): CanvasRenderer {
  const {
    engine, container, theme, showCoordinates, interactive, hoverPreview,
    useImageStones, boardImage, stoneImageBlack, stoneImageWhite,
  } = options;

  const el = typeof container === 'string' ? document.querySelector(container) : container;

  if (!el) {
    throw new Error(
      `[Wulu] Container not found: ${typeof container === 'string' ? container : '(element)'}`,
    );
  }

  if (!(el instanceof HTMLElement)) {
    throw new Error('[Wulu] Container must be an HTMLElement or a valid CSS selector.');
  }

  return new CanvasRenderer(el, engine, {
    theme, showCoordinates, interactive, hoverPreview, useImageStones,
    boardImage, stoneImageBlack, stoneImageWhite,
  });
}