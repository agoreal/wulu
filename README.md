# Wulu (乌鹭)

> MIT-licensed, TypeScript-first Go board component library. Framework-agnostic.

Wulu provides a complete set of tools for building Go (围棋/Baduk/Weiqi) applications.

## Packages

| Package | Description |
|---------|-------------|
| `@wulu/sgf` | Zero-dependency SGF FF[4] parser & generator |
| `@wulu/core` | Headless Go engine (BoardState, MoveTree, RulesEngine, scoring) |
| `@wulu/renderer` | 4-layer Canvas renderer with 6 themes & SGF markers |
| `@wulu/react` | React adapter (useGoban hook + GobanBoard component) |
| `@wulu/vue` | Vue 3 adapter (useGoban composable + GobanBoard component) |
| `@wulu/svelte` | Svelte adapter (useGoban + GobanBoard component) |
| `@wulu/plugin-ai` | AI analysis plugin (GTP protocol) |
| `@wulu/plugin-puzzle` | Tsumego puzzle plugin |

## Quick Start

```bash
npm install @wulu/core @wulu/renderer
# For React: npm install @wulu/react
# For Vue: npm install @wulu/vue
# For Svelte: npm install @wulu/svelte
```

### React

```tsx
import { useGoban, GobanBoard } from '@wulu/react';

function App() {
  const { boardRef, engine } = useGoban({ size: 19 });

  return (
    <div>
      <GobanBoard ref={boardRef} />
      <button onClick={() => engine.pass()}>Pass</button>
    </div>
  );
}
```

### Vue

```vue
<script setup>
import { useGoban } from '@wulu/vue';
import GobanBoard from '@wulu/vue/GobanBoard.vue';

const { boardRef, engine } = useGoban({ size: 19 });
</script>
<template>
  <GobanBoard :ref="boardRef" />
</template>
```

### Svelte

```svelte
<script>
import { useGoban } from '@wulu/svelte';
import GobanBoard from '@wulu/svelte/GobanBoard.svelte';

const { boardRef, engine, moveNumber } = useGoban({ size: 19 });
</script>
<GobanBoard use:boardRef />
```

### Vanilla JS

```javascript
import { createEngine } from '@wulu/core';
import { createRenderer } from '@wulu/renderer';

const engine = createEngine({ size: 19, rules: 'chinese', komi: 7.5 });
const renderer = createRenderer({
  engine,
  container: document.getElementById('board'),
  theme: 'kaya',
  showCoordinates: true,
  hoverPreview: true,
  useImageStones: true,
});

renderer.render(engine.getBoardState());
```

## Core API

### Engine

```typescript
import { createEngine, GobanMoveError } from '@wulu/core';

const engine = createEngine({ size: 19 }); // 9, 13, 19

engine.place(3, 15);        // Place a stone (throws GobanMoveError on illegal move)
engine.pass();               // Pass
engine.resign();             // Resign
engine.undo();               // Undo last move
engine.redo();               // Redo (supports branch index)
engine.jumpTo(5);            // Jump to move #5
engine.jumpToPath([0, 1]);   // Navigate variants

const state = engine.getBoardState();
// state.board[y][x] — 0=empty, 1=black, 2=white
// state.currentPlayer, state.prisoners, state.size, state.koPoint

// Events
engine.on('move', ({ x, y, color, captured }) => {});
engine.on('pass', ({ color }) => {});
engine.on('resign', ({ color }) => {});
engine.on('navigation', ({ moveNumber }) => {});
```

### Rules & Scoring

```typescript
import { RulesEngine } from '@wulu/core';

const re = new RulesEngine('chinese', 7.5); // 'chinese' | 'japanese' | 'korean' | 'aga'
re.computeScore(boardState); // { black: number, white: number, result: string }
re.computeTerritory(boardState); // StoneColor[][] — territory grid
```

### Renderer

```typescript
import { createRenderer } from '@wulu/renderer';

const renderer = createRenderer({ engine, container, theme: 'kaya' });

// 6 built-in themes: kaya, kaya-dark, bamboo, walnut, flat, high-contrast
renderer.setTheme('kaya-dark');
renderer.setOptions({ useImageStones: true, hoverPreview: false });

// SGF markers (TR, SQ, CR, MA, LB)
const markers = new Map();
markers.set('3,15', [{ type: 'triangle', color: '#e74c3c' }]);
markers.set('15,3', [{ type: 'letter', label: 'A', color: '#2563eb' }]);
renderer.setMarkers(markers);
renderer.clearMarkers();

// Events
renderer.on('click', ({ x, y }) => {});
renderer.on('hover', ({ x, y }) => {});
renderer.on('hover-out', () => {});
```

### SGF

```typescript
import { parseSGF, generateSGF } from '@wulu/sgf';

const tree = parseSGF('(;GM[1]SZ[19];B[pd];W[dp])');
// tree.data.GM, tree.data.SZ, tree.children[0].data.B, etc.

const sgf = generateSGF(tree);
```

### Puzzle

```typescript
import { PuzzleManager } from '@wulu/plugin-puzzle';

const puzzle = PuzzleManager.fromSGF(sgfContent);
puzzle.checkMove(x, y); // { correct: boolean, finished: boolean, wrongMoves: Point[] }
puzzle.getHint();       // { x, y, color: string } | null
```

## Architecture

```
┌──────────────┐
│   markerLayer   │  Hover preview, last move marker, SGF markers
├──────────────┤
│   stoneLayer    │  Black & white stones (procedural texture or flat)
├──────────────┤
│  shadowLayer    │  Stone drop shadows
├──────────────┤
│  boardLayer     │  Board background, grid lines, star points, coordinates
└──────────────┘
```

Each layer is an independent Canvas — only the layers that need updating are redrawn.

## Development

```bash
git clone https://github.com/Agoreal/wulu.git
cd wulu
pnpm install
pnpm build
pnpm test          # 179 tests
pnpm demo          # Open demo at http://localhost:5173
```

## License

MIT