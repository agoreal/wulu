<script lang="ts">
  export let style: string = '';
  let boardEl: HTMLDivElement;
</script>

<div
  bind:this={boardEl}
  class="goban-board"
  style="position: relative; width: 100%; aspect-ratio: 1; overflow: hidden; {style}"
></div>