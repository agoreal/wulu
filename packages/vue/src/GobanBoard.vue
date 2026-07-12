<template>
  <div ref="boardEl" class="goban-board" :style="containerStyle" />
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';

const props = defineProps<{
  style?: Record<string, string>;
}>();

const boardEl = ref<HTMLDivElement | null>(null);

const containerStyle = computed(() => ({
  position: 'relative' as const,
  width: '100%',
  aspectRatio: '1',
  overflow: 'hidden',
  ...props.style,
}));

defineExpose({ boardEl });
</script>