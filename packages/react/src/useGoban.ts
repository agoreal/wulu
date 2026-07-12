import { useRef, useEffect, useState } from 'react';
import { createEngine, type EngineConfig } from '@wulu/core';
import { CanvasRenderer } from '@wulu/renderer';
import type { GobanEngine } from '@wulu/core';

export interface UseGobanOptions extends EngineConfig {
  theme?: string;
  interactive?: boolean;
  showCoordinates?: boolean;
  onMove?: (data: any) => void;
}

export interface UseGobanReturn {
  boardRef: React.RefObject<HTMLDivElement>;
  engine: GobanEngine;
  moveNumber: number;
}

export function useGoban(options: UseGobanOptions): UseGobanReturn {
  const boardRef = useRef<HTMLDivElement>(null!);
  const engineRef = useRef<GobanEngine | null>(null);
  const rendererRef = useRef<CanvasRenderer | null>(null);
  const [moveNumber, setMoveNumber] = useState(0);

  useEffect(() => {
    if (!boardRef.current) return;

    const engine = createEngine({
      size: options.size,
      rules: options.rules,
      komi: options.komi,
    });

    const renderer = new CanvasRenderer(boardRef.current, engine, {
      theme: options.theme,
      interactive: options.interactive,
      showCoordinates: options.showCoordinates,
    });

    engineRef.current = engine;
    rendererRef.current = renderer;

    // Track move number (renderer handles visual updates internally)
    engine.on('move', () => {
      setMoveNumber(engine.getCurrentMoveNumber());
      options.onMove?.({});
    });

    engine.on('navigation', () => {
      setMoveNumber(engine.getCurrentMoveNumber());
    });

    // Initial render
    renderer.render(engine.getBoardState());

    return () => {
      renderer.destroy();
    };
  }, [options.size]);

  return { boardRef: boardRef as any, engine: engineRef.current!, moveNumber };
}