/**
 * Canvas Share Card Generator + Web/Android Native Share helper.
 */

function loadImage(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function generateShareCardBlob({
  title = 'DobbyPay Music',
  subtitle = '',
  nowPlaying = '',
  coverUrl = '',
  accent = '#FF6B00',
}) {
  const canvas = document.createElement('canvas');
  canvas.width = 600;
  canvas.height = 800;
  const ctx = canvas.getContext('2d');

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, 600, 800);
  grad.addColorStop(0, accent || '#FF6B00');
  grad.addColorStop(0.55, '#181029');
  grad.addColorStop(1, '#09090d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 600, 800);

  // Glass card panel
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(42, 48, 516, 704, 28);
  ctx.fill();
  ctx.stroke();

  // Cover art
  const img = await loadImage(coverUrl);
  if (img) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(90, 96, 420, 420, 20);
    ctx.clip();
    ctx.drawImage(img, 90, 96, 420, 420);
    ctx.restore();
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.roundRect(90, 96, 420, 420, 20);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 96px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('♪', 300, 336);
  }

  // Title & subtitle
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(String(title).slice(0, 30), 76, 575);

  if (subtitle) {
    ctx.fillStyle = '#d4d4d8';
    ctx.font = '20px sans-serif';
    ctx.fillText(String(subtitle).slice(0, 40), 76, 612);
  }

  if (nowPlaying) {
    ctx.fillStyle = '#4ade80';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(`▶ Now Playing: ${String(nowPlaying).slice(0, 34)}`, 76, 654);
  }

  // Branding
  ctx.fillStyle = '#a1a1aa';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('DOBBYPAY MUSIC • LISTEN TOGETHER', 76, 718);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

export async function shareTrackOrPlaylist({
  title,
  subtitle,
  nowPlaying,
  coverUrl,
  shareUrl,
  accent,
}) {
  const blob = await generateShareCardBlob({ title, subtitle, nowPlaying, coverUrl, accent });
  const text = `${title}${subtitle ? ` — ${subtitle}` : ''}\n${shareUrl || window.location.href}`;

  if (blob && typeof navigator !== 'undefined' && navigator.share) {
    try {
      const file = new File([blob], 'dobbypay-share-card.png', { type: 'image/png' });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        await navigator.share({ title, text, files: [file] });
        return { shared: true, method: 'native-file' };
      }
      await navigator.share({ title, text, url: shareUrl || window.location.href });
      return { shared: true, method: 'native-link' };
    } catch (_) {}
  }

  // Web fallback: copy link + download PNG card
  try {
    await navigator.clipboard?.writeText(shareUrl || window.location.href);
  } catch (_) {}

  if (blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'dobbypay-share-card.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return { shared: true, method: 'fallback-copy-download' };
}
