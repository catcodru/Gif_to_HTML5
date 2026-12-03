import { Muxer as Mp4Muxer, ArrayBufferTarget as Mp4ArrayBufferTarget } from 'mp4-muxer';
import { Muxer as WebMMuxer, ArrayBufferTarget as WebMArrayBufferTarget } from 'webm-muxer';
import type { BannerConfig, DecodedFrame, VideoEncoding } from '../types/banner';

export interface EncodedVideoResult {
  blob: Blob;
  format: VideoEncoding;
  mimeType: string;
  fileName: string;
  frameCount: number;
  fps: number;
  durationMs: number;
  width: number;
  height: number;
}

interface CandidateCodec {
  container: VideoEncoding;
  webCodecsString: string;
  mp4Codec?: 'avc' | 'vp9';
  webmCodec?: string;
}

const MP4_CANDIDATES: CandidateCodec[] = [
  { container: 'mp4', webCodecsString: 'avc1.42001f', mp4Codec: 'avc' },
  { container: 'mp4', webCodecsString: 'avc1.4d001f', mp4Codec: 'avc' },
  { container: 'mp4', webCodecsString: 'avc1.64001f', mp4Codec: 'avc' },
  { container: 'mp4', webCodecsString: 'avc1.42E01E', mp4Codec: 'avc' },
];

const WEBM_CANDIDATES: CandidateCodec[] = [
  { container: 'webm', webCodecsString: 'vp09.00.10.08', webmCodec: 'V_VP9' },
  { container: 'webm', webCodecsString: 'vp09.00.20.08', webmCodec: 'V_VP9' },
  { container: 'webm', webCodecsString: 'vp8', webmCodec: 'V_VP8' },
];

export function isWebCodecsVideoSupported(): boolean {
  return typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';
}

function drawResizedFrame(
  ctx: CanvasRenderingContext2D,
  srcCanvas: HTMLCanvasElement,
  srcW: number,
  srcH: number,
  destW: number,
  destH: number,
  fitMode: BannerConfig['fitMode'],
  bgColor: string
) {
  ctx.fillStyle = bgColor || '#0f172a';
  ctx.fillRect(0, 0, destW, destH);

  if (fitMode === 'stretch' || (srcW === destW && srcH === destH)) {
    ctx.drawImage(srcCanvas, 0, 0, srcW, srcH, 0, 0, destW, destH);
    return;
  }

  const scaleX = destW / srcW;
  const scaleY = destH / srcH;
  const scale = fitMode === 'cover' ? Math.max(scaleX, scaleY) : Math.min(scaleX, scaleY);
  const drawW = srcW * scale;
  const drawH = srcH * scale;
  const offsetX = (destW - drawW) / 2;
  const offsetY = (destH - drawH) / 2;
  ctx.drawImage(srcCanvas, 0, 0, srcW, srcH, offsetX, offsetY, drawW, drawH);
}

async function pickSupportedCodec(
  preferred: VideoEncoding,
  width: number,
  height: number,
  fps: number,
  bitrateBps: number
): Promise<{ candidate: CandidateCodec; config: VideoEncoderConfig } | null> {
  const ordered =
    preferred === 'mp4'
      ? [...MP4_CANDIDATES, ...WEBM_CANDIDATES]
      : [...WEBM_CANDIDATES, ...MP4_CANDIDATES];

  for (const candidate of ordered) {
    const config: VideoEncoderConfig = {
      codec: candidate.webCodecsString,
      width,
      height,
      framerate: fps,
      bitrate: bitrateBps,
      bitrateMode: 'variable',
    };

    try {
      const support = await VideoEncoder.isConfigSupported(config);
      if (support.supported) {
        return { candidate, config: support.config || config };
      }
    } catch {
      // Try without bitrateMode in case browser rejects it
      try {
        const simpleConfig: VideoEncoderConfig = {
          codec: candidate.webCodecsString,
          width,
          height,
          framerate: fps,
          bitrate: bitrateBps,
        };
        const support = await VideoEncoder.isConfigSupported(simpleConfig);
        if (support.supported) {
          return { candidate, config: support.config || simpleConfig };
        }
      } catch {
        // continue
      }
    }
  }
  return null;
}

export async function encodeFramesToHtml5Video(options: {
  frames: DecodedFrame[];
  srcWidth: number;
  srcHeight: number;
  width: number;
  height: number;
  fitMode: BannerConfig['fitMode'];
  backgroundColor: string;
  preferredFormat: VideoEncoding;
  targetFps: number;
  bitrateKbps: number;
  speedMultiplier: number;
}): Promise<EncodedVideoResult | null> {
  if (!isWebCodecsVideoSupported() || options.frames.length === 0) {
    return null;
  }

  // Video codecs require even pixel dimensions
  const encW = options.width % 2 === 0 ? options.width : options.width + 1;
  const encH = options.height % 2 === 0 ? options.height : options.height + 1;
  const fps = Math.max(8, Math.min(30, Math.round(options.targetFps)));
  const bitrateBps = Math.max(28_000, Math.round(options.bitrateKbps * 1000));

  const picked = await pickSupportedCodec(options.preferredFormat, encW, encH, fps, bitrateBps);
  if (!picked) {
    return null;
  }

  // Build cumulative source timeline (scaled by speedMultiplier)
  const timeline: Array<{ frame: DecodedFrame; endMs: number }> = [];
  let totalDurationMs = 0;
  for (const f of options.frames) {
    const scaledDelay = Math.max(16, f.delayMs / options.speedMultiplier);
    totalDurationMs += scaledDelay;
    timeline.push({ frame: f, endMs: totalDurationMs });
  }

  const frameIntervalMs = 1000 / fps;
  const outputFrameCount = Math.max(2, Math.round(totalDurationMs / frameIntervalMs));

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = options.srcWidth;
  srcCanvas.height = options.srcHeight;
  const srcCtx = srcCanvas.getContext('2d');

  const encCanvas = document.createElement('canvas');
  encCanvas.width = encW;
  encCanvas.height = encH;
  const encCtx = encCanvas.getContext('2d');

  if (!srcCtx || !encCtx) {
    return null;
  }

  let encodeError: Error | null = null;
  const isMp4 = picked.candidate.container === 'mp4';

  const mp4Target = isMp4 ? new Mp4ArrayBufferTarget() : null;
  const mp4Muxer =
    isMp4 && mp4Target
      ? new Mp4Muxer({
          target: mp4Target,
          video: {
            codec: picked.candidate.mp4Codec || 'avc',
            width: encW,
            height: encH,
            frameRate: fps,
          },
          fastStart: 'in-memory',
        })
      : null;

  const webmTarget = !isMp4 ? new WebMArrayBufferTarget() : null;
  const webmMuxer =
    !isMp4 && webmTarget
      ? new WebMMuxer({
          target: webmTarget,
          video: {
            codec: picked.candidate.webmCodec || 'V_VP9',
            width: encW,
            height: encH,
            frameRate: fps,
          },
        })
      : null;

  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      if (mp4Muxer) {
        mp4Muxer.addVideoChunk(chunk, meta);
      } else if (webmMuxer) {
        webmMuxer.addVideoChunk(chunk, meta);
      }
    },
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });

  encoder.configure(picked.config);

  const keyFrameEvery = Math.max(fps * 2, 30);
  const frameDurationUs = Math.round(1_000_000 / fps);
  let timelineCursor = 0;

  for (let i = 0; i < outputFrameCount; i++) {
    if (encodeError) break;

    const sampleTimeMs = i * frameIntervalMs;
    while (
      timelineCursor < timeline.length - 1 &&
      timeline[timelineCursor].endMs <= sampleTimeMs
    ) {
      timelineCursor++;
    }

    const srcFrame = timeline[timelineCursor].frame;
    srcCtx.putImageData(srcFrame.imageData, 0, 0);
    drawResizedFrame(
      encCtx,
      srcCanvas,
      options.srcWidth,
      options.srcHeight,
      encW,
      encH,
      options.fitMode,
      options.backgroundColor
    );

    const timestampUs = Math.round(i * frameDurationUs);
    const vf = new VideoFrame(encCanvas, {
      timestamp: timestampUs,
      duration: frameDurationUs,
    });

    // Apply light backpressure so encoder queue stays bounded
    while (encoder.encodeQueueSize > 8 && !encodeError) {
      await new Promise((r) => setTimeout(r, 4));
    }

    encoder.encode(vf, { keyFrame: i === 0 || i % keyFrameEvery === 0 });
    vf.close();
  }

  if (encodeError) {
    try {
      encoder.close();
    } catch {
      // ignore
    }
    throw encodeError;
  }

  await encoder.flush();
  encoder.close();

  if (mp4Muxer && mp4Target) {
    mp4Muxer.finalize();
    const blob = new Blob([mp4Target.buffer], { type: 'video/mp4' });
    return {
      blob,
      format: 'mp4',
      mimeType: 'video/mp4',
      fileName: 'banner.mp4',
      frameCount: outputFrameCount,
      fps,
      durationMs: Math.round(outputFrameCount * frameIntervalMs),
      width: encW,
      height: encH,
    };
  }

  if (webmMuxer && webmTarget) {
    webmMuxer.finalize();
    const blob = new Blob([webmTarget.buffer], { type: 'video/webm' });
    return {
      blob,
      format: 'webm',
      mimeType: 'video/webm',
      fileName: 'banner.webm',
      frameCount: outputFrameCount,
      fps,
      durationMs: Math.round(outputFrameCount * frameIntervalMs),
      width: encW,
      height: encH,
    };
  }

  return null;
}
