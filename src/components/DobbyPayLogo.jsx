import React, { useEffect, useState } from 'react';
import logoImg from '../assets/dobbypay-logo.png';
import logoSvg from '../assets/dobbypay-logo.svg';
import { fetchPublicBranding } from '../services/authService';

export default function DobbyPayLogo({ size = 'medium', className = '', onClick, variant = 'auto' }) {
  const isSmall = size === 'small';
  const isLarge = size === 'large';
  const height = isSmall ? '32px' : isLarge ? '56px' : '42px';
  const bundled = variant === 'png' ? logoImg : logoSvg;
  const [src, setSrc] = useState(bundled);

  useEffect(() => {
    let cancelled = false;
    const apply = async () => {
      try {
        const data = await fetchPublicBranding();
        if (!cancelled && data?.hasCustomLogo && data.logoUrl) {
          setSrc(data.logoUrl);
        }
      } catch (_) {
        /* keep bundled */
      }
    };
    apply();
    const onUpdate = () => apply();
    window.addEventListener('dobby-branding-updated', onUpdate);
    return () => {
      cancelled = true;
      window.removeEventListener('dobby-branding-updated', onUpdate);
    };
  }, []);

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
        onError={() => setSrc(bundled)}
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
