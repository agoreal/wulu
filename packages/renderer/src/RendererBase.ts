import type { IGobanEngine } from '@wulu/core';

/** A single marker on the board */
export interface Marker {
  type: 'circle' | 'triangle' | 'square' | 'cross' | 'letter' | 'number';
  label?: string;
  color?: string;
}

/** Theme definition */
export interface Theme {
  name: string;
  boardBg: string;
  boardLine: string;
  boardOuterBorder: string;
  starPoint: string;
  stoneBlack: string;
  stoneBlackBorder: string;
  stoneBlackHighlight: string;
  stoneWhite: string;
  stoneWhiteBorder: string;
  stoneWhiteHighlight: string;
  shadowColor: string;
  markerColor: string;
  lastMoveColor: string;
  coordColor: string;
  coordFontFamily: string;
}

/** Renderer configuration */
export interface RendererOptions {
  engine: IGobanEngine;
  container: HTMLElement | string;
  theme?: string;
  showCoordinates?: boolean;
  interactive?: boolean;
  hoverPreview?: boolean;
  useImageStones?: boolean;
  /** URL or data-URI of custom board background image */
  boardImage?: string;
  /** URL or data-URI of custom black stone image */
  stoneImageBlack?: string;
  /** URL or data-URI of custom white stone image */
  stoneImageWhite?: string;
}

/** Event types emitted by the renderer */
export type RendererEvent = 'click' | 'hover' | 'hover-out';

/** Event handler type */
export type RendererEventHandler = (data: any) => void;