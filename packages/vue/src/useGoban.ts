import { ref, onMounted, onUnmounted, type Ref } from 'vue';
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
  const boardRef = ref<HTMLDivElement | null>(null) as Ref<HTMLDivElement>;
  const engine = ref<GobanEngine | null>(null);
  const renderer = ref<CanvasRenderer | null>(null);
  const moveNumber = ref(0);

  onMounted(() => {
    if (!boardRef.value) return;

    const eng = createEngine({
      size: options.size,
      rules: options.rules,
      komi: options.komi,
    });

    const rend = new CanvasRenderer(boardRef.value, eng, {
      theme: options.theme,
      interactive: options.interactive,
      showCoordinates: options.showCoordinates,
    });

    engine.value = eng;
    renderer.value = rend;

    eng.on('move', () => {
      moveNumber.value = eng.getCurrentMoveNumber();
      options.onMove?.({});
    });

    eng.on('navigation', () => {
      moveNumber.value = eng.getCurrentMoveNumber();
    });

    rend.render(eng.getBoardState());
  });

  onUnmounted(() => {
    renderer.value?.destroy();
  });

  return { boardRef, engine, moveNumber };
}