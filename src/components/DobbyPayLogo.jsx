import React from 'react';
import logoImg from '../assets/dobbypay-logo.png';
import logoSvg from '../assets/dobbypay-logo.svg';

export default function DobbyPayLogo({ size = 'medium', className = '', onClick, variant = 'auto' }) {
  const isSmall = size === 'small';
  const isLarge = size === 'large';
  const height = isSmall ? '32px' : isLarge ? '56px' : '42px';
  // Prefer the transparent SVG mark (Dobby Music); PNG for raster callers.
  const src = variant === 'png' ? logoImg : logoSvg;

  return (
    <div
      className={`dobby-pay-logo ${className}`}
      onClick={onClick}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        cursor: onClick ? 'pointer' : 'default',
        userSelect: 'none',
      }}
    >
      <img
        src={src}
        alt="Dobby Music"
        style={{
          height,
          width: 'auto',
          maxWidth: isLarge ? '280px' : isSmall ? '150px' : '200px',
          objectFit: 'contain',
          filter: 'drop-shadow(0 2px 8px rgba(255, 107, 0, 0.28))',
        }}
      />
    </div>
  );
}
