import { writable } from 'svelte/store';
import { createEngine, type EngineConfig } from '@wulu/core';
import { CanvasRenderer } from '@wulu/renderer';
import type { GobanEngine } from '@wulu/core';

export interface UseGobanOptions extends EngineConfig {
  theme?: string;
  interactive?: boolean;
  showCoordinates?: boolean;
  onMove?: (data: any) => void;
}

export function useGoban(options: UseGobanOptions) {
  let engine: GobanEngine | null = null;
  let renderer: CanvasRenderer | null = null;
  const moveNumber = writable(0);

  function boardRef(node: HTMLElement) {
    engine = createEngine({
      size: options.size,
      rules: options.rules,
      komi: options.komi,
    });

    renderer = new CanvasRenderer(node, engine, {
      theme: options.theme,
      interactive: options.interactive,
      showCoordinates: options.showCoordinates,
    });

    engine.on('move', () => {
      moveNumber.set(engine!.getCurrentMoveNumber());
      options.onMove?.({});
    });

    engine.on('navigation', () => {
      moveNumber.set(engine!.getCurrentMoveNumber());
    });

    renderer.render(engine.getBoardState());

    return {
      destroy() {
        renderer?.destroy();
      },
    };
  }

  return { boardRef, engine, moveNumber };
}