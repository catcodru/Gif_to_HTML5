export type PlatformId =
  | 'adfox_api'
  | 'adfox_clicktag'
  | 'yandex_direct'
  | 'google_ads'
  | 'vk_mytarget'
  | 'adriver'
  | 'standalone';

export type PackagingMode = 'video_html5' | 'sprite_zip' | 'single_file_html' | 'raw_gif_wrapper';

export type ImageEncoding = 'webp' | 'jpeg';

export type VideoEncoding = 'mp4' | 'webm';

export type LoopMode = 'infinite' | 'once' | 'twice' | 'thrice' | 'limit_30s';

export type FitMode = 'cover' | 'contain' | 'stretch';

export type BadgeCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export interface PlatformSpec {
  id: PlatformId;
  name: string;
  shortName: string;
  vendor: string;
  defaultMaxWeightKb: number;
  weightOptionsKb: number[];
  maxDurationSec: number | null;
  fallbackFilename: string;
  clickApiLabel: string;
  clickMacroExample: string;
  requiresAdSizeMeta: boolean;
  requiresBorderOnLight: boolean;
  supportsWebP: boolean;
  supportsVideoInZip: boolean;
  notes: string;
}

export interface DecodedFrame {
  imageData: ImageData;
  delayMs: number;
}

export interface DecodedSource {
  width: number;
  height: number;
  frames: DecodedFrame[];
  totalDurationMs: number;
  sourceFps: number;
  originalBytes: number;
  mimeType: string;
  isAnimated: boolean;
}

export interface BannerConfig {
  platform: PlatformId;
  packagingMode: PackagingMode;
  maxWeightKb: number;

  // Geometry
  useOriginalSize: boolean;
  targetWidth: number;
  targetHeight: number;
  fitMode: FitMode;
  backgroundColor: string;

  // Video Optimization (HTML5 <video> MP4/WebM)
  videoFormat: VideoEncoding;
  targetFps: number; // 10 - 30
  videoBitrateKbps: number; // 50 - 1500

  // Sprite Optimization
  imageFormat: ImageEncoding;
  quality: number; // 0.25 - 0.95
  maxFrames: number; // 1 - 120
  smoothCrossfade: boolean;

  // Timeline
  trimStartPct: number; // 0 - 90
  trimEndPct: number; // 10 - 100
  speedMultiplier: number; // 0.5 - 2.0
  loopMode: LoopMode;
  posterFrameIndex: number; // 0-based index in sampled frames

  // Click & Tracking
  clickUrl: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;

  // Compliance & Overlays
  showBorder: boolean;
  borderColor: string;
  showAdLabel: boolean;
  adLabelText: string;
  eridToken: string;
  advertiserInfo: string;
  adLabelCorner: BadgeCorner;

  showCta: boolean;
  ctaText: string;
  ctaBgColor: string;
  ctaTextColor: string;
  ctaCorner: BadgeCorner;
}

export type CheckSeverity = 'pass' | 'warn' | 'fail';

export interface ValidationCheck {
  id: string;
  label: string;
  detail: string;
  status: CheckSeverity;
}

export interface CompiledBanner {
  htmlProduction: string;
  htmlPreview: string;
  singleFileHtml: string;
  zipBlob: Blob;
  zipBytes: number;
  assetBytes: number;
  fallbackBlob: Blob;
  fallbackUrl: string;
  fallbackBytes: number;
  spriteDataUrl: string;
  width: number;
  height: number;
  frameCount: number;
  fps: number;
  cycleDurationMs: number;
  effectiveDurationSec: number;
  actualFormat: ImageEncoding | VideoEncoding | 'gif';
  filesInZip: Array<{ name: string; bytes: number }>;
  checks: ValidationCheck[];
  passedAllRequired: boolean;
  compiledAt: number;
}

export interface CreativeItem {
  id: string;
  name: string;
  fileName: string;
  sourceUrl: string;
  sourceBlob: Blob | null;
  decoded: DecodedSource | null;
  config: BannerConfig;
  compiled: CompiledBanner | null;
  status: 'idle' | 'decoding' | 'compiling' | 'ready' | 'error';
  errorMessage?: string;
  isPreloaded?: boolean;
}

export interface ClickLogEntry {
  id: string;
  timestamp: string;
  apiUsed: string;
  targetUrl: string;
  bannerName: string;
}

export interface AdfoxPlacementConfig {
  ownerId: string;
  containerId: string;
  p1: string;
  p2: string;
  campaignId: string;
  bannerTypeId: string;
  templateId: string;
  adaptive: boolean;
}
