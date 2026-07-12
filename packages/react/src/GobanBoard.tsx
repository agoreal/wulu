import React, { forwardRef } from 'react';

export interface GobanBoardProps {
  style?: React.CSSProperties;
  className?: string;
}

export const GobanBoard = forwardRef<HTMLDivElement, GobanBoardProps>(
  function GobanBoard({ style, className }, ref) {
    return (
      <div
        ref={ref}
        className={className}
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: '1',
          overflow: 'hidden',
          ...style,
        }}
      />
    );
  },
);