/** SGF (Smart Game Format) core types */

/** Raw AST node after parsing */
export interface SGFNode {
  properties: Record<string, string[]>;
  children: SGFNode[];
}

/** Flattened game tree node for consumer use */
export interface SGFGameTree {
  id: number;
  /** Property values — single string for single-value properties, string[] for multi-value */
  data: Record<string, string | string[]>;
  children: SGFGameTree[];
}

/** Single SGF property key-value */
export interface SGFProperty {
  ident: string;
  values: string[];
}

/** Options for parsing SGF content */
export interface ParseOptions {
  /** Character encoding override. 'auto' detects from CA property */
  encoding?: 'UTF-8' | 'CA' | 'auto';
  /** Strict mode validates required properties (GM, SZ) */
  strict?: boolean;
  /** Maximum file size in bytes (default: 10MB) */
  maxSize?: number;
}

/** Options for generating SGF string */
export interface GenerateOptions {
  /** Pretty-print with indentation */
  pretty?: boolean;
  /** Indentation string (default: two spaces) */
  indent?: string;
}