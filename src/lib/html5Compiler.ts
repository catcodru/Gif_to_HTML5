import JSZip from 'jszip';
import type {
  AdfoxPlacementConfig,
  BadgeCorner,
  BannerConfig,
  CompiledBanner,
  CreativeItem,
  DecodedFrame,
  DecodedSource,
  ImageEncoding,
  ValidationCheck,
  VideoEncoding,
} from '../types/banner';
import { PLATFORM_SPECS } from './platforms';
import { encodeFramesToHtml5Video, isWebCodecsVideoSupported } from './videoEncoder';

interface SampledFrame {
  imageData: ImageData;
  delayMs: number;
}

export function buildClickUrlWithUtm(config: BannerConfig): string {
  const raw = (config.clickUrl || 'https://example.ru').trim();
  if (!raw) return 'https://example.ru';
  try {
    const url = new URL(
      raw.startsWith('http://') || raw.startsWith('https://') ? raw : `https://${raw}`
    );
    if (config.utmSource.trim()) url.searchParams.set('utm_source', config.utmSource.trim());
    if (config.utmMedium.trim()) url.searchParams.set('utm_medium', config.utmMedium.trim());
    if (config.utmCampaign.trim()) url.searchParams.set('utm_campaign', config.utmCampaign.trim());
    return url.toString();
  } catch {
    return raw;
  }
}

export function sliceFramesByTrim(
  frames: DecodedFrame[],
  trimStartPct: number,
  trimEndPct: number
): DecodedFrame[] {
  if (frames.length <= 1) return frames;
  const safeStart = Math.max(0, Math.min(95, trimStartPct));
  const safeEnd = Math.max(safeStart + 5, Math.min(100, trimEndPct));
  const startIdx = Math.floor((safeStart / 100) * (frames.length - 1));
  const endIdx = Math.max(startIdx + 1, Math.ceil((safeEnd / 100) * frames.length));
  return frames.slice(startIdx, endIdx);
}

function sampleFrames(
  frames: DecodedFrame[],
  maxFrames: number,
  speedMultiplier: number
): SampledFrame[] {
  if (frames.length <= 1) {
    return frames.map((f) => ({
      imageData: f.imageData,
      delayMs: Math.max(40, Math.round(f.delayMs / speedMultiplier)),
    }));
  }

  const targetCount = Math.max(1, Math.min(frames.length, Math.round(maxFrames)));
  if (targetCount >= frames.length) {
    return frames.map((f) => ({
      imageData: f.imageData,
      delayMs: Math.max(30, Math.round(f.delayMs / speedMultiplier)),
    }));
  }

  const selectedIndices: number[] = [];
  for (let i = 0; i < targetCount; i++) {
    const idx = Math.round((i * (frames.length - 1)) / Math.max(1, targetCount - 1));
    if (selectedIndices.length === 0 || selectedIndices[selectedIndices.length - 1] !== idx) {
      selectedIndices.push(idx);
    }
  }

  const result: SampledFrame[] = [];
  for (let s = 0; s < selectedIndices.length; s++) {
    const startIdx = selectedIndices[s];
    const endIdx = s < selectedIndices.length - 1 ? selectedIndices[s + 1] : frames.length;
    let combinedDelay = 0;
    for (let j = startIdx; j < endIdx; j++) {
      combinedDelay += frames[j].delayMs;
    }
    result.push({
      imageData: frames[startIdx].imageData,
      delayMs: Math.max(40, Math.round(combinedDelay / speedMultiplier)),
    });
  }

  return result;
}

function drawFrameToRect(
  ctx: CanvasRenderingContext2D,
  frameCanvas: HTMLCanvasElement,
  srcW: number,
  srcH: number,
  destX: number,
  destY: number,
  destW: number,
  destH: number,
  fitMode: BannerConfig['fitMode'],
  bgColor: string
) {
  ctx.save();
  ctx.fillStyle = bgColor || '#0f172a';
  ctx.fillRect(destX, destY, destW, destH);
  ctx.beginPath();
  ctx.rect(destX, destY, destW, destH);
  ctx.clip();

  if (fitMode === 'stretch' || (srcW === destW && srcH === destH)) {
    ctx.drawImage(frameCanvas, 0, 0, srcW, srcH, destX, destY, destW, destH);
  } else {
    const scaleX = destW / srcW;
    const scaleY = destH / srcH;
    const scale = fitMode === 'cover' ? Math.max(scaleX, scaleY) : Math.min(scaleX, scaleY);
    const drawW = srcW * scale;
    const drawH = srcH * scale;
    const offsetX = destX + (destW - drawW) / 2;
    const offsetY = destY + (destH - drawH) / 2;
    ctx.drawImage(frameCanvas, 0, 0, srcW, srcH, offsetX, offsetY, drawW, drawH);
  }
  ctx.restore();
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Не удалось закодировать изображение.'));
        }
      },
      mime,
      quality
    );
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Ошибка чтения Blob.'));
    reader.readAsDataURL(blob);
  });
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function cornerCss(corner: BadgeCorner): string {
  switch (corner) {
    case 'top-left':
      return 'top:6px;left:6px;';
    case 'top-right':
      return 'top:6px;right:6px;';
    case 'bottom-left':
      return 'bottom:6px;left:6px;';
    case 'bottom-right':
    default:
      return 'bottom:6px;right:6px;';
  }
}

function buildClickHandlerSnippet(config: BannerConfig, finalUrl: string, isPreview: boolean): string {
  const safeUrl = JSON.stringify(finalUrl);

  if (isPreview) {
    const apiLabel = JSON.stringify(PLATFORM_SPECS[config.platform].clickApiLabel);
    return `
      function triggerBannerClick(e) {
        if (e) e.preventDefault();
        window.parent.postMessage({
          type: 'ADFOXKIT_CLICK',
          apiUsed: ${apiLabel},
          targetUrl: ${safeUrl}
        }, '*');
      }`;
  }

  switch (config.platform) {
    case 'adfox_api':
      return `
      var clickTag = ${safeUrl};
      function getClickUrl() {
        try {
          if (window.yandexHTML5BannerApi && typeof window.yandexHTML5BannerApi.getClickURLNum === 'function') {
            var apiUrl = window.yandexHTML5BannerApi.getClickURLNum(1);
            if (apiUrl) return apiUrl;
          }
        } catch (err) {}
        var macro = '%banner.reference_mrc_user1%';
        if (macro && macro.indexOf('%banner.') !== 0) return macro;
        return window.clickTag || clickTag;
      }
      function triggerBannerClick(e) {
        if (e) e.preventDefault();
        window.open(getClickUrl(), '_blank', 'noopener');
      }`;
    case 'adfox_clicktag':
      return `
      var clickTag = ${safeUrl};
      function getClickUrl() {
        var macro = '%banner.reference_user1%';
        if (macro && macro.indexOf('%banner.') !== 0) return macro;
        return window.clickTag || clickTag;
      }
      function triggerBannerClick(e) {
        if (e) e.preventDefault();
        window.open(getClickUrl(), '_blank', 'noopener');
      }`;
    case 'yandex_direct':
      return `
      var clickTag = ${safeUrl};
      function getClickUrl() {
        try {
          if (window.yandexHTML5BannerApi && typeof window.yandexHTML5BannerApi.getClickURLNum === 'function') {
            return window.yandexHTML5BannerApi.getClickURLNum(1) || clickTag;
          }
        } catch (err) {}
        return clickTag;
      }
      function triggerBannerClick(e) {
        if (e) e.preventDefault();
        window.open(getClickUrl(), '_blank', 'noopener');
      }`;
    case 'google_ads':
      return `
      var clickTag = ${safeUrl};
      function triggerBannerClick(e) {
        if (e) e.preventDefault();
        window.open(window.clickTag || clickTag, '_blank', 'noopener');
      }`;
    case 'vk_mytarget':
      return `
      var clickTag = ${safeUrl};
      function getQueryParam(name) {
        var m = new RegExp('[?&]' + name + '=([^&]*)').exec(window.location.search);
        return m ? decodeURIComponent(m[1].replace(/\\+/g, ' ')) : '';
      }
      function triggerBannerClick(e) {
        if (e) e.preventDefault();
        var url = getQueryParam('link1') || window.clickTag || clickTag;
        window.open(url, '_blank', 'noopener');
      }`;
    case 'adriver':
      return `
      var clickTag = ${safeUrl};
      function triggerBannerClick(e) {
        if (e) e.preventDefault();
        if (typeof window.ar_callLink === 'function') {
          window.ar_callLink({ target: '_blank' });
          return;
        }
        window.open(window.clickTag || clickTag, '_blank', 'noopener');
      }`;
    case 'standalone':
    default:
      return `
      var clickTag = ${safeUrl};
      function triggerBannerClick(e) {
        if (e) e.preventDefault();
        window.open(clickTag, '_blank', 'noopener');
      }`;
  }
}

function generateBannerHtml(options: {
  config: BannerConfig;
  width: number;
  height: number;
  cols: number;
  rows: number;
  frameCount: number;
  delays: number[];
  assetSrc: string;
  posterSrc: string;
  mediaKind: 'video' | 'sprite' | 'gif';
  videoMime?: string;
  isPreview: boolean;
}): string {
  const {
    config,
    width,
    height,
    cols,
    rows,
    frameCount,
    delays,
    assetSrc,
    posterSrc,
    mediaKind,
    videoMime,
    isPreview,
  } = options;
  const finalUrl = buildClickUrlWithUtm(config);
  const clickHandler = buildClickHandlerSnippet(config, finalUrl, isPreview);

  const maxLoops =
    config.loopMode === 'once'
      ? 1
      : config.loopMode === 'twice'
        ? 2
        : config.loopMode === 'thrice'
          ? 3
          : 0;
  const stopAfterMs = config.loopMode === 'limit_30s' ? 29800 : 0;

  const adLabelHtml = config.showAdLabel
    ? (() => {
        const eridPart = config.eridToken.trim()
          ? ` · erid: ${escapeHtml(config.eridToken.trim())}`
          : '';
        const titleAttr = [
          config.advertiserInfo.trim(),
          eridPart ? `erid: ${config.eridToken.trim()}` : '',
        ]
          .filter(Boolean)
          .join(' | ');
        return `<div class="ad-mark" title="${escapeHtml(titleAttr)}">${escapeHtml(
          config.adLabelText || 'Реклама'
        )}${eridPart}</div>`;
      })()
    : '';

  const ctaHtml =
    config.showCta && config.ctaText.trim()
      ? `<div class="ad-cta">${escapeHtml(config.ctaText.trim())}</div>`
      : '';

  const borderRule = config.showBorder
    ? `box-shadow:inset 0 0 0 1px ${config.borderColor};`
    : '';

  const useCrossfade = mediaKind === 'sprite' && config.smoothCrossfade && frameCount > 1;
  const avgDelay = delays.length > 0 ? delays.reduce((a, b) => a + b, 0) / delays.length : 100;
  const fadeMs = Math.min(180, Math.max(40, Math.round(avgDelay * 0.45)));

  const mediaStyle =
    mediaKind === 'video'
      ? `.vid{display:block;width:${width}px;height:${height}px;object-fit:cover;pointer-events:none;background:${config.backgroundColor};}`
      : mediaKind === 'gif'
        ? `.gif-img{display:block;width:${width}px;height:${height}px;object-fit:${
            config.fitMode === 'stretch' ? 'fill' : config.fitMode
          };}`
        : `.sprite{position:absolute;inset:0;width:${width}px;height:${height}px;background-image:url('${assetSrc}');background-repeat:no-repeat;background-size:${
            width * cols
          }px ${height * rows}px;will-change:background-position,opacity;}${
            useCrossfade ? `.sprite-top{transition:opacity ${fadeMs}ms linear;}` : ''
          }`;

  const mediaMarkup =
    mediaKind === 'video'
      ? `  <video id="vid" class="vid" width="${width}" height="${height}" autoplay muted playsinline ${
          maxLoops === 0 && stopAfterMs === 0 ? 'loop' : ''
        } preload="auto" poster="${posterSrc}"><source src="${assetSrc}" type="${
          videoMime || 'video/mp4'
        }"></video>`
      : mediaKind === 'gif'
        ? `  <img class="gif-img" src="${assetSrc}" alt="Banner" width="${width}" height="${height}">`
        : useCrossfade
          ? '  <div id="spriteA" class="sprite"></div>\n  <div id="spriteB" class="sprite sprite-top" style="opacity:0"></div>'
          : '  <div id="sprite" class="sprite"></div>';

  const playerScript =
    mediaKind === 'video'
      ? `
      var vid = document.getElementById('vid');
      var maxLoops = ${maxLoops};
      var stopAfterMs = ${stopAfterMs};
      var loops = 0;
      var stopTimer = null;

      function tryPlay() {
        var p = vid.play();
        if (p && typeof p.catch === 'function') p.catch(function(){});
      }

      if (maxLoops > 0 || stopAfterMs > 0) {
        vid.loop = false;
        vid.addEventListener('ended', function() {
          loops++;
          if (maxLoops > 0 && loops >= maxLoops) return;
          vid.currentTime = 0;
          tryPlay();
        });
      }

      if (stopAfterMs > 0) {
        stopTimer = setTimeout(function() { vid.pause(); }, stopAfterMs);
      }

      document.addEventListener('visibilitychange', function() {
        if (document.hidden) {
          vid.pause();
        } else if (maxLoops === 0 || loops < maxLoops) {
          tryPlay();
        }
      });

      ${
        isPreview
          ? `window.addEventListener('message', function(ev) {
              if (!ev.data || typeof ev.data !== 'object') return;
              if (ev.data.type === 'ADFOXKIT_REPLAY') {
                loops = 0;
                if (stopTimer) clearTimeout(stopTimer);
                if (stopAfterMs > 0) stopTimer = setTimeout(function() { vid.pause(); }, stopAfterMs);
                vid.currentTime = 0;
                tryPlay();
              } else if (ev.data.type === 'ADFOXKIT_TOGGLE_PAUSE') {
                if (vid.paused) tryPlay(); else vid.pause();
              }
            });`
          : ''
      }
      tryPlay();`
      : mediaKind === 'gif'
        ? ''
        : `
      var elA = document.getElementById('${useCrossfade ? 'spriteA' : 'sprite'}');
      var elB = ${useCrossfade ? "document.getElementById('spriteB')" : 'null'};
      var delays = ${JSON.stringify(delays)};
      var cols = ${cols};
      var w = ${width};
      var h = ${height};
      var totalFrames = ${frameCount};
      var maxLoops = ${maxLoops};
      var stopAfterMs = ${stopAfterMs};
      var frame = 0;
      var loops = 0;
      var elapsed = 0;
      var timer = null;
      var paused = false;
      var useB = false;

      function setPos(el, idx) {
        var col = idx % cols;
        var row = Math.floor(idx / cols);
        el.style.backgroundPosition = (-col * w) + 'px ' + (-row * h) + 'px';
      }

      function renderFrame(idx, instant) {
        if (!elB) {
          setPos(elA, idx);
          return;
        }
        if (instant) {
          setPos(elA, idx);
          elB.style.opacity = '0';
          useB = false;
          return;
        }
        if (!useB) {
          setPos(elB, idx);
          elB.style.opacity = '1';
          useB = true;
        } else {
          setPos(elA, idx);
          elB.style.opacity = '0';
          useB = false;
        }
      }

      function scheduleNext() {
        if (totalFrames <= 1 || paused) return;
        var d = delays[frame] || 100;
        timer = setTimeout(function() {
          elapsed += d;
          if (stopAfterMs > 0 && elapsed >= stopAfterMs) return;
          frame++;
          if (frame >= totalFrames) {
            loops++;
            if (maxLoops > 0 && loops >= maxLoops) {
              frame = totalFrames - 1;
              renderFrame(frame, false);
              return;
            }
            frame = 0;
          }
          renderFrame(frame, false);
          scheduleNext();
        }, d);
      }

      document.addEventListener('visibilitychange', function() {
        if (document.hidden) {
          paused = true;
          clearTimeout(timer);
        } else {
          paused = false;
          scheduleNext();
        }
      });

      ${
        isPreview
          ? `window.addEventListener('message', function(ev) {
              if (!ev.data || typeof ev.data !== 'object') return;
              if (ev.data.type === 'ADFOXKIT_REPLAY') {
                clearTimeout(timer);
                frame = 0; loops = 0; elapsed = 0; paused = false;
                renderFrame(0, true);
                scheduleNext();
              } else if (ev.data.type === 'ADFOXKIT_TOGGLE_PAUSE') {
                paused = !paused;
                clearTimeout(timer);
                if (!paused) scheduleNext();
              }
            });`
          : ''
      }

      renderFrame(0, true);
      scheduleNext();`;

  return `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="ad.size" content="width=${width},height=${height}">
<title>HTML5 Banner ${width}x${height}</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${width}px;height:${height}px;overflow:hidden;background:${config.backgroundColor};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif}
#banner{position:relative;display:block;width:${width}px;height:${height}px;overflow:hidden;cursor:pointer;text-decoration:none;${borderRule}}
${mediaStyle}
.ad-mark{position:absolute;${cornerCss(config.adLabelCorner)}z-index:4;padding:2px 5px;background:rgba(15,23,42,0.72);color:#f8fafc;font-size:10px;line-height:1.2;letter-spacing:0.01em;border-radius:2px;pointer-events:none;white-space:nowrap}
.ad-cta{position:absolute;${cornerCss(config.ctaCorner)}z-index:5;padding:5px 11px;background:${config.ctaBgColor};color:${config.ctaTextColor};font-size:12px;font-weight:600;line-height:1.2;border-radius:3px;pointer-events:none;white-space:nowrap}
</style>
</head>
<body>
<a id="banner" href="${escapeHtml(finalUrl)}" target="_blank" rel="noopener">
${mediaMarkup}
${adLabelHtml ? `  ${adLabelHtml}` : ''}
${ctaHtml ? `  ${ctaHtml}` : ''}
</a>
<script>
(function(){
  ${clickHandler}
  var banner = document.getElementById('banner');
  banner.addEventListener('click', triggerBannerClick);
  ${playerScript}
})();
</script>
</body>
</html>`;
}

export async function compileBanner(
  decoded: DecodedSource,
  sourceBlob: Blob | null,
  config: BannerConfig
): Promise<CompiledBanner> {
  const spec = PLATFORM_SPECS[config.platform];
  const width = config.useOriginalSize
    ? decoded.width
    : Math.max(50, Math.round(config.targetWidth));
  const height = config.useOriginalSize
    ? decoded.height
    : Math.max(50, Math.round(config.targetHeight));

  const trimmedFrames = sliceFramesByTrim(decoded.frames, config.trimStartPct, config.trimEndPct);

  // Reusable source frame canvas
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = decoded.width;
  srcCanvas.height = decoded.height;
  const srcCtx = srcCanvas.getContext('2d');
  if (!srcCtx) throw new Error('Canvas 2D недоступен.');

  // Generate fallback image (poster)
  const posterIdx = Math.min(Math.max(0, config.posterFrameIndex), trimmedFrames.length - 1);
  const posterCanvas = document.createElement('canvas');
  posterCanvas.width = width;
  posterCanvas.height = height;
  const posterCtx = posterCanvas.getContext('2d');
  if (!posterCtx) throw new Error('Canvas 2D недоступен.');

  srcCtx.putImageData(trimmedFrames[posterIdx].imageData, 0, 0);
  drawFrameToRect(
    posterCtx,
    srcCanvas,
    decoded.width,
    decoded.height,
    0,
    0,
    width,
    height,
    config.fitMode,
    config.backgroundColor
  );
  const fallbackBlob = await canvasToBlob(posterCanvas, 'image/jpeg', 0.72);
  const fallbackUrl = URL.createObjectURL(fallbackBlob);
  const fallbackDataUrl = await blobToDataUrl(fallbackBlob);

  let assetBlob: Blob;
  let assetFileName: string;
  let actualFormat: ImageEncoding | VideoEncoding | 'gif' = config.imageFormat;
  let mediaKind: 'video' | 'sprite' | 'gif' = 'sprite';
  let videoMime: string | undefined;
  let cols = 1;
  let rows = 1;
  let frameCount = trimmedFrames.length;
  let delays: number[] = [];
  let cycleDurationMs = 1000;
  let fps = 1;

  // 1. HTML5 Video mode (MP4 H.264 / WebM VP9/VP8 via WebCodecs -> full 15-30 FPS under 150 KB!)
  let videoEncoded = null;
  if (config.packagingMode === 'video_html5' && decoded.isAnimated && isWebCodecsVideoSupported()) {
    try {
      videoEncoded = await encodeFramesToHtml5Video({
        frames: trimmedFrames,
        srcWidth: decoded.width,
        srcHeight: decoded.height,
        width,
        height,
        fitMode: config.fitMode,
        backgroundColor: config.backgroundColor,
        preferredFormat: config.videoFormat,
        targetFps: config.targetFps,
        bitrateKbps: config.videoBitrateKbps,
        speedMultiplier: config.speedMultiplier,
      });
    } catch {
      videoEncoded = null;
    }
  }

  if (videoEncoded) {
    mediaKind = 'video';
    assetBlob = videoEncoded.blob;
    assetFileName = videoEncoded.fileName;
    actualFormat = videoEncoded.format;
    videoMime = videoEncoded.mimeType;
    frameCount = videoEncoded.frameCount;
    fps = videoEncoded.fps;
    cycleDurationMs = videoEncoded.durationMs;
  } else if (config.packagingMode === 'raw_gif_wrapper' && sourceBlob) {
    mediaKind = 'gif';
    assetBlob = sourceBlob;
    assetFileName = 'banner.gif';
    actualFormat = 'gif';
    frameCount = decoded.frames.length;
    cycleDurationMs = decoded.totalDurationMs;
    fps = decoded.sourceFps;
  } else {
    // Sprite sheet mode (also graceful fallback if WebCodecs isn't available)
    mediaKind = 'sprite';
    const sampled = sampleFrames(trimmedFrames, config.maxFrames, config.speedMultiplier);
    frameCount = sampled.length;
    delays = sampled.map((f) => f.delayMs);
    cycleDurationMs = Math.max(40, delays.reduce((sum, d) => sum + d, 0));
    fps = +(frameCount / (cycleDurationMs / 1000)).toFixed(1);

    const maxDim = 4096;
    const maxRowsPerCol = Math.max(1, Math.floor(maxDim / height));
    rows = Math.min(frameCount, maxRowsPerCol);
    cols = Math.ceil(frameCount / rows);
    if (cols * width > maxDim) {
      cols = Math.max(1, Math.floor(maxDim / width));
      rows = Math.ceil(frameCount / cols);
    }

    const spriteCanvas = document.createElement('canvas');
    spriteCanvas.width = cols * width;
    spriteCanvas.height = rows * height;
    const spriteCtx = spriteCanvas.getContext('2d');
    if (!spriteCtx) throw new Error('Не удалось создать контекст спрайт-листа.');

    for (let i = 0; i < frameCount; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      srcCtx.putImageData(sampled[i].imageData, 0, 0);
      drawFrameToRect(
        spriteCtx,
        srcCanvas,
        decoded.width,
        decoded.height,
        col * width,
        row * height,
        width,
        height,
        config.fitMode,
        config.backgroundColor
      );
    }

    const targetMime = config.imageFormat === 'webp' ? 'image/webp' : 'image/jpeg';
    let encoded = await canvasToBlob(spriteCanvas, targetMime, config.quality);
    if (config.imageFormat === 'webp' && encoded.type !== 'image/webp') {
      encoded = await canvasToBlob(spriteCanvas, 'image/jpeg', config.quality);
      actualFormat = 'jpeg';
    } else {
      actualFormat = config.imageFormat;
    }
    assetBlob = encoded;
    assetFileName = actualFormat === 'webp' ? 'sprite.webp' : 'sprite.jpg';
  }

  let effectiveDurationSec = cycleDurationMs / 1000;
  if (config.loopMode === 'once') {
    effectiveDurationSec = cycleDurationMs / 1000;
  } else if (config.loopMode === 'twice') {
    effectiveDurationSec = (cycleDurationMs * 2) / 1000;
  } else if (config.loopMode === 'thrice') {
    effectiveDurationSec = (cycleDurationMs * 3) / 1000;
  } else if (config.loopMode === 'limit_30s') {
    effectiveDurationSec = Math.min(30, Math.max(cycleDurationMs / 1000, 30));
  } else {
    effectiveDurationSec = Infinity;
  }

  const assetDataUrl = await blobToDataUrl(assetBlob);
  const isSingleFile = config.packagingMode === 'single_file_html';
  const productionAssetSrc = isSingleFile ? assetDataUrl : assetFileName;
  const productionPosterSrc = isSingleFile ? fallbackDataUrl : spec.fallbackFilename;

  const htmlProduction = generateBannerHtml({
    config,
    width,
    height,
    cols,
    rows,
    frameCount,
    delays,
    assetSrc: productionAssetSrc,
    posterSrc: productionPosterSrc,
    mediaKind,
    videoMime,
    isPreview: false,
  });

  const htmlPreview = generateBannerHtml({
    config,
    width,
    height,
    cols,
    rows,
    frameCount,
    delays,
    assetSrc: assetDataUrl,
    posterSrc: fallbackDataUrl,
    mediaKind,
    videoMime,
    isPreview: true,
  });

  const singleFileHtml = isSingleFile
    ? htmlProduction
    : generateBannerHtml({
        config,
        width,
        height,
        cols,
        rows,
        frameCount,
        delays,
        assetSrc: assetDataUrl,
        posterSrc: fallbackDataUrl,
        mediaKind,
        videoMime,
        isPreview: false,
      });

  // Assemble real ZIP archive (STORE for already-compressed video/images avoids wasting CPU & overhead)
  const zip = new JSZip();
  const filesInZip: Array<{ name: string; bytes: number }> = [];

  const htmlBytes = new TextEncoder().encode(htmlProduction).byteLength;
  zip.file('index.html', htmlProduction, {
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });
  filesInZip.push({ name: 'index.html', bytes: htmlBytes });

  if (!isSingleFile) {
    zip.file(assetFileName, assetBlob, {
      compression: mediaKind === 'video' ? 'STORE' : 'DEFLATE',
      compressionOptions: { level: 6 },
    });
    filesInZip.push({ name: assetFileName, bytes: assetBlob.size });
  }

  zip.file(spec.fallbackFilename, fallbackBlob, { compression: 'STORE' });
  filesInZip.push({ name: spec.fallbackFilename, bytes: fallbackBlob.size });

  const zipBlob = await zip.generateAsync({ type: 'blob' });

  // Automated Validation Audit
  const checks: ValidationCheck[] = [];
  const maxBytes = config.maxWeightKb * 1024;
  const zipKb = (zipBlob.size / 1024).toFixed(1);

  if (zipBlob.size <= maxBytes) {
    checks.push({
      id: 'weight',
      label: 'Вес ZIP-архива',
      detail: `${zipKb} КБ из ${config.maxWeightKb} КБ (пройдено)`,
      status: 'pass',
    });
  } else {
    checks.push({
      id: 'weight',
      label: 'Вес ZIP-архива',
      detail: `${zipKb} КБ превышает лимит ${config.maxWeightKb} КБ — нажмите «Автоподбор»`,
      status: 'fail',
    });
  }

  if (decoded.isAnimated) {
    if (fps >= 12) {
      checks.push({
        id: 'fps',
        label: 'Плавность анимации (FPS)',
        detail: `${fps} FPS · ${frameCount} кадр. за ${(cycleDurationMs / 1000).toFixed(1)} сек`,
        status: 'pass',
      });
    } else if (fps >= 5) {
      checks.push({
        id: 'fps',
        label: 'Плавность анимации (FPS)',
        detail: `${fps} FPS — средняя плавность (для 25 FPS используйте режим HTML5 Видео)`,
        status: 'warn',
      });
    } else {
      checks.push({
        id: 'fps',
        label: 'Плавность анимации (FPS)',
        detail: `${fps} FPS — слишком мало кадров; выберите «HTML5 Видео (MP4/WebM)» или обрежьте таймлайн`,
        status: 'warn',
      });
    }
  }

  if (mediaKind === 'video' && !spec.supportsVideoInZip) {
    checks.push({
      id: 'video_policy',
      label: 'Поддержка <video> на площадке',
      detail: `${spec.shortName} не допускает локальное видео в ZIP — переключитесь на спрайт-лист`,
      status: 'fail',
    });
  } else {
    checks.push({
      id: 'format',
      label: 'Формат медиа',
      detail:
        mediaKind === 'video'
          ? `HTML5 <video> ${actualFormat.toUpperCase()} (${(assetBlob.size / 1024).toFixed(1)} КБ)`
          : `${actualFormat.toUpperCase()} (${(assetBlob.size / 1024).toFixed(1)} КБ)`,
      status: !spec.supportsWebP && actualFormat === 'webp' ? 'warn' : 'pass',
    });
  }

  checks.push({
    id: 'adsize',
    label: 'Мета-тег ad.size',
    detail: `width=${width},height=${height} встроен в <head>`,
    status: 'pass',
  });

  checks.push({
    id: 'clickapi',
    label: 'Клик-трекинг площадки',
    detail: `${spec.clickApiLabel}`,
    status: 'pass',
  });

  if (spec.maxDurationSec !== null) {
    const withinLimit =
      config.loopMode === 'limit_30s' ||
      (Number.isFinite(effectiveDurationSec) && effectiveDurationSec <= spec.maxDurationSec);
    checks.push({
      id: 'duration',
      label: `Длительность (до ${spec.maxDurationSec} сек)`,
      detail: withinLimit
        ? config.loopMode === 'limit_30s'
          ? 'Автостоп на 30-й секунде активен'
          : `${effectiveDurationSec.toFixed(1)} сек`
        : 'Бесконечный цикл — выберите «Стоп через 30 сек»',
      status: withinLimit ? 'pass' : 'fail',
    });
  }

  checks.push({
    id: 'fallback',
    label: `Заглушка ${spec.fallbackFilename}`,
    detail: `Включена в архив (${(fallbackBlob.size / 1024).toFixed(1)} КБ)`,
    status: 'pass',
  });

  if (spec.requiresBorderOnLight && !config.showBorder) {
    checks.push({
      id: 'border',
      label: 'Видимая рамка 1px',
      detail: 'Рекомендуется включить для модерации площадки',
      status: 'warn',
    });
  }

  if (config.showAdLabel && !config.eridToken.trim()) {
    checks.push({
      id: 'erid',
      label: 'Маркировка ЕРИР (ФЗ-38)',
      detail: 'Плашка «Реклама» включена; укажите токен erid перед запуском',
      status: 'warn',
    });
  } else if (config.showAdLabel && config.eridToken.trim()) {
    checks.push({
      id: 'erid',
      label: 'Маркировка ЕРИР (ФЗ-38)',
      detail: `Реклама · erid: ${config.eridToken.trim()}`,
      status: 'pass',
    });
  }

  const passedAllRequired = checks.every((c) => c.status !== 'fail');

  return {
    htmlProduction,
    htmlPreview,
    singleFileHtml,
    zipBlob,
    zipBytes: zipBlob.size,
    assetBytes: assetBlob.size,
    fallbackBlob,
    fallbackUrl,
    fallbackBytes: fallbackBlob.size,
    spriteDataUrl: assetDataUrl,
    width,
    height,
    frameCount,
    fps,
    cycleDurationMs,
    effectiveDurationSec,
    actualFormat,
    filesInZip,
    checks,
    passedAllRequired,
    compiledAt: Date.now(),
  };
}

export async function autoOptimizeToBudget(
  decoded: DecodedSource,
  sourceBlob: Blob | null,
  baseConfig: BannerConfig
): Promise<{ config: BannerConfig; compiled: CompiledBanner }> {
  const spec = PLATFORM_SPECS[baseConfig.platform];
  const targetBytes = baseConfig.maxWeightKb * 1024;

  // Choose video_html5 automatically for multi-frame GIFs on video-capable platforms (Adfox, VK, AdRiver, Standalone)
  const canUseVideo =
    decoded.isAnimated &&
    spec.supportsVideoInZip &&
    isWebCodecsVideoSupported() &&
    (baseConfig.packagingMode === 'video_html5' ||
      (baseConfig.packagingMode === 'raw_gif_wrapper' && decoded.originalBytes > targetBytes));

  const workingBase: BannerConfig = {
    ...baseConfig,
    packagingMode: !spec.supportsVideoInZip && baseConfig.packagingMode === 'video_html5'
      ? 'sprite_zip'
      : baseConfig.packagingMode === 'raw_gif_wrapper' && decoded.originalBytes > targetBytes
        ? canUseVideo
          ? 'video_html5'
          : 'sprite_zip'
        : baseConfig.packagingMode,
    imageFormat: spec.supportsWebP ? baseConfig.imageFormat : 'jpeg',
    loopMode:
      spec.maxDurationSec !== null && baseConfig.loopMode === 'infinite'
        ? 'limit_30s'
        : baseConfig.loopMode,
  };

  // High-FPS Video Auto-Fit: keep native 20-25 FPS and calculate exact bitrate for the ZIP budget!
  if (workingBase.packagingMode === 'video_html5' && decoded.isAnimated && isWebCodecsVideoSupported()) {
    const trimmed = sliceFramesByTrim(
      decoded.frames,
      workingBase.trimStartPct,
      workingBase.trimEndPct
    );
    const trimmedMs = trimmed.reduce(
      (sum, f) => sum + Math.max(16, f.delayMs / workingBase.speedMultiplier),
      0
    );
    const durationSec = Math.max(0.5, trimmedMs / 1000);

    // Reserve ~16 KB for fallback.jpg + index.html + container overhead
    const videoBudgetBytes = Math.max(24_000, targetBytes - 18_000);
    const idealKbps = Math.max(40, Math.min(1200, Math.floor((videoBudgetBytes * 8) / (durationSec * 1000))));
    const nativeFps = Math.max(15, Math.min(25, Math.round(decoded.sourceFps || 25)));

    const bitrateMultipliers = [0.95, 0.78, 0.62, 0.48, 0.36];
    let bestConfig = workingBase;
    let bestCompiled: CompiledBanner | null = null;

    for (let i = 0; i < bitrateMultipliers.length; i++) {
      const mult = bitrateMultipliers[i];
      const attemptFps = i < 3 ? nativeFps : Math.max(15, Math.round(nativeFps * 0.75));
      const attemptKbps = Math.max(32, Math.round(idealKbps * mult));
      const nextCfg: BannerConfig = {
        ...workingBase,
        targetFps: attemptFps,
        videoBitrateKbps: attemptKbps,
      };
      const compiled = await compileBanner(decoded, sourceBlob, nextCfg);
      bestConfig = nextCfg;
      bestCompiled = compiled;
      if (compiled.zipBytes <= targetBytes) {
        return { config: nextCfg, compiled };
      }
    }

    // If MP4 still exceeded tight budget, try WebM VP9 (typically 30% smaller at same quality!)
    if (workingBase.videoFormat === 'mp4') {
      const webmCfg: BannerConfig = {
        ...workingBase,
        videoFormat: 'webm',
        targetFps: nativeFps,
        videoBitrateKbps: Math.max(32, Math.round(idealKbps * 0.8)),
      };
      const compiled = await compileBanner(decoded, sourceBlob, webmCfg);
      if (compiled.zipBytes <= targetBytes || !bestCompiled || compiled.zipBytes < bestCompiled.zipBytes) {
        return { config: webmCfg, compiled };
      }
    }

    if (bestCompiled) {
      return { config: bestConfig, compiled: bestCompiled };
    }
  }

  // Sprite sheet fallback auto-fit (for Yandex Direct / Google Ads or manual sprite mode)
  const preferredFormat: ImageEncoding = spec.supportsWebP ? workingBase.imageFormat : 'jpeg';
  const trimmed = sliceFramesByTrim(decoded.frames, workingBase.trimStartPct, workingBase.trimEndPct);
  const maxAvailableFrames = Math.min(trimmed.length, 48);

  const candidates: Array<{ frames: number; quality: number; format: ImageEncoding }> = [
    { frames: Math.min(36, maxAvailableFrames), quality: 0.72, format: preferredFormat },
    { frames: Math.min(28, maxAvailableFrames), quality: 0.64, format: preferredFormat },
    { frames: Math.min(24, maxAvailableFrames), quality: 0.56, format: preferredFormat },
    { frames: Math.min(20, maxAvailableFrames), quality: 0.5, format: preferredFormat },
    { frames: Math.min(16, maxAvailableFrames), quality: 0.45, format: preferredFormat },
    { frames: Math.min(12, maxAvailableFrames), quality: 0.42, format: preferredFormat },
    { frames: Math.min(10, maxAvailableFrames), quality: 0.38, format: preferredFormat },
    { frames: Math.min(8, maxAvailableFrames), quality: 0.34, format: preferredFormat },
    { frames: Math.min(6, maxAvailableFrames), quality: 0.32, format: preferredFormat },
  ];

  let lastConfig = workingBase;
  let lastCompiled: CompiledBanner | null = null;

  for (const cand of candidates) {
    const nextConfig: BannerConfig = {
      ...workingBase,
      maxFrames: Math.max(1, cand.frames),
      quality: cand.quality,
      imageFormat: spec.supportsWebP ? cand.format : 'jpeg',
    };
    const result = await compileBanner(decoded, sourceBlob, nextConfig);
    lastConfig = nextConfig;
    lastCompiled = result;
    if (result.zipBytes <= targetBytes) {
      return { config: nextConfig, compiled: result };
    }
  }

  return {
    config: lastConfig,
    compiled: lastCompiled || (await compileBanner(decoded, sourceBlob, lastConfig)),
  };
}

export function sanitizeSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/\.[^.]+$/, '')
      .replace(/[^a-z0-9а-яё_-]+/gi, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'banner'
  );
}

export async function buildBatchMasterZip(items: CreativeItem[]): Promise<Blob> {
  const masterZip = new JSZip();
  const manifestRows: Array<Record<string, unknown>> = [];
  const csvLines = [
    'name,platform,width,height,original_kb,zip_kb,savings_pct,fps,frames,format,click_url,erid,status',
  ];

  for (const item of items) {
    if (!item.compiled) continue;
    const slug = sanitizeSlug(item.name);
    const zipFilename = `${slug}_${item.config.platform}_${item.compiled.width}x${item.compiled.height}.zip`;
    masterZip.file(zipFilename, item.compiled.zipBlob);

    const origKb = item.decoded ? +(item.decoded.originalBytes / 1024).toFixed(1) : 0;
    const zipKb = +(item.compiled.zipBytes / 1024).toFixed(1);
    const savingsPct = origKb > 0 ? +(((origKb - zipKb) / origKb) * 100).toFixed(1) : 0;

    manifestRows.push({
      file: zipFilename,
      creativeName: item.name,
      platform: item.config.platform,
      dimensions: `${item.compiled.width}x${item.compiled.height}`,
      originalKb: origKb,
      compiledZipKb: zipKb,
      savingsPercent: savingsPct,
      fps: item.compiled.fps,
      frames: item.compiled.frameCount,
      format: item.compiled.actualFormat,
      clickUrl: buildClickUrlWithUtm(item.config),
      erid: item.config.eridToken || null,
      validationPassed: item.compiled.passedAllRequired,
    });

    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    csvLines.push(
      [
        esc(item.name),
        esc(item.config.platform),
        item.compiled.width,
        item.compiled.height,
        origKb,
        zipKb,
        savingsPct,
        item.compiled.fps,
        item.compiled.frameCount,
        esc(item.compiled.actualFormat),
        esc(buildClickUrlWithUtm(item.config)),
        esc(item.config.eridToken),
        esc(item.compiled.passedAllRequired ? 'PASS' : 'NEEDS_REVIEW'),
      ].join(',')
    );
  }

  masterZip.file(
    'adfox-manifest.json',
    JSON.stringify({ generatedAt: new Date().toISOString(), banners: manifestRows }, null, 2)
  );
  masterZip.file('trafficking-report.csv', '\uFEFF' + csvLines.join('\n'));

  return masterZip.generateAsync({ type: 'blob', compression: 'STORE' });
}

export function generateAdfoxEmbedCode(placement: AdfoxPlacementConfig): string {
  const adaptiveBlock = placement.adaptive
    ? `,
      ['desktop', 'tablet', 'phone'],
      {
        tabletWidth: 830,
        phoneWidth: 480,
        isAutoReloads: false
      }`
    : '';

  return `<!-- Adfox HTML5 Placement: ${placement.containerId} -->
<div id="${placement.containerId}"></div>
<script>
  window.yaContextCb = window.yaContextCb || [];
  window.yaContextCb.push(function () {
    Ya.adfoxCode.${placement.adaptive ? 'createAdaptive' : 'create'}({
      ownerId: ${placement.ownerId || '123456'},
      containerId: '${placement.containerId || 'adfox_banner_1'}',
      params: {
        p1: '${placement.p1 || 'abcd'}',
        p2: '${placement.p2 || 'efgh'}'
      }${adaptiveBlock}
    });
  });
</script>`;
}

export function generateAdfoxApiUploadScript(
  placement: AdfoxPlacementConfig,
  item: CreativeItem | null
): string {
  const slug = item ? sanitizeSlug(item.name) : 'banner';
  const width = item?.compiled?.width ?? 600;
  const height = item?.compiled?.height ?? 100;
  const zipFile = `${slug}_${item?.config.platform ?? 'adfox_api'}_${width}x${height}.zip`;
  const clickUrl = item ? buildClickUrlWithUtm(item.config) : 'https://example.ru';
  const erid = item?.config.eridToken?.trim() || '2VtzqXXXXXXX';

  return `#!/usr/bin/env node
/**
 * Автоматическая загрузка собранного HTML5 ZIP-баннера в Яндекс Adfox API v1
 * Запуск: ADFOX_API_TOKEN="ваш_токен" node adfox-upload.mjs ./${zipFile}
 */
import fs from 'node:fs';
import path from 'node:path';

const TOKEN = process.env.ADFOX_API_TOKEN;
if (!TOKEN) {
  console.error('Укажите переменную окружения ADFOX_API_TOKEN');
  process.exit(1);
}

const zipPath = process.argv[2] || './${zipFile}';
const zipBuffer = fs.readFileSync(zipPath);

const form = new FormData();
form.append('object', 'account');
form.append('action', 'add');
form.append('actionObject', 'banner');
form.append('campaignID', '${placement.campaignId || '1000001'}');
form.append('bannerTypeID', '${placement.bannerTypeId || '42'}');
form.append('templateID', '${placement.templateId || '1234'}');
form.append('name', '${item?.name || 'HTML5 Banner'} (${width}x${height})');
form.append('parameter1', ${JSON.stringify(clickUrl)});
form.append('erid', ${JSON.stringify(erid)});
form.append('user1', new Blob([zipBuffer], { type: 'application/zip' }), path.basename(zipPath));

const res = await fetch('https://adfox.yandex.ru/api/v1', {
  method: 'POST',
  headers: {
    'X-Yandex-API-Key': TOKEN
  },
  body: form
});

const xmlText = await res.text();
console.log('HTTP', res.status);
console.log(xmlText);
`;
}

export function generateBatchConfigJson(items: CreativeItem[]): string {
  return JSON.stringify(
    {
      schema: 'adfoxkit-pipeline/v1',
      exportedAt: new Date().toISOString(),
      creatives: items.map((item) => ({
        name: item.name,
        sourceFile: item.fileName,
        platform: item.config.platform,
        maxWeightKb: item.config.maxWeightKb,
        dimensions: item.compiled
          ? { width: item.compiled.width, height: item.compiled.height }
          : { width: item.config.targetWidth, height: item.config.targetHeight },
        optimization: {
          packagingMode: item.config.packagingMode,
          actualFormat: item.compiled?.actualFormat ?? item.config.videoFormat,
          fps: item.compiled?.fps ?? item.config.targetFps,
          videoBitrateKbps: item.config.videoBitrateKbps,
          imageFormat: item.config.imageFormat,
          quality: item.config.quality,
          maxFrames: item.config.maxFrames,
          trimStartPct: item.config.trimStartPct,
          trimEndPct: item.config.trimEndPct,
          speedMultiplier: item.config.speedMultiplier,
          loopMode: item.config.loopMode,
        },
        tracking: {
          clickUrl: buildClickUrlWithUtm(item.config),
          erid: item.config.eridToken || '',
          advertiser: item.config.advertiserInfo || '',
        },
      })),
    },
    null,
    2
  );
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} КБ`;
  return `${(kb / 1024).toFixed(2)} МБ`;
}
