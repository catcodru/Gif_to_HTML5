import React, { useState } from 'react';
import { Wand2, Layers } from 'lucide-react';
import type {
  BadgeCorner,
  BannerConfig,
  CreativeItem,
  FitMode,
  ImageEncoding,
  LoopMode,
  PackagingMode,
  PlatformId,
  VideoEncoding,
} from '../types/banner';
import { PLATFORM_LIST, PLATFORM_SPECS, STANDARD_AD_SIZES } from '../lib/platforms';

interface CompilerInspectorProps {
  item: CreativeItem | null;
  totalItemsCount: number;
  onUpdateConfig: (patch: Partial<BannerConfig>) => void;
  onAutoOptimize: () => void;
  onApplyToAll: () => void;
  isOptimizing: boolean;
}

type InspectorTab = 'platform' | 'optimize' | 'compliance';

const CORNER_OPTIONS: Array<{ value: BadgeCorner; label: string }> = [
  { value: 'top-left', label: 'Сверху слева' },
  { value: 'top-right', label: 'Сверху справа' },
  { value: 'bottom-left', label: 'Снизу слева' },
  { value: 'bottom-right', label: 'Снизу справа' },
];

export const CompilerInspector: React.FC<CompilerInspectorProps> = ({
  item,
  totalItemsCount,
  onUpdateConfig,
  onAutoOptimize,
  onApplyToAll,
  isOptimizing,
}) => {
  const [tab, setTab] = useState<InspectorTab>('platform');

  if (!item) {
    return (
      <aside className="w-full lg:w-[348px] shrink-0 bg-white border-t lg:border-t-0 lg:border-l border-slate-200 p-6 text-xs text-slate-400">
        Параметры сборки появятся после выбора креатива.
      </aside>
    );
  }

  const config = item.config;
  const spec = PLATFORM_SPECS[config.platform];
  const totalSourceFrames = item.decoded?.frames.length ?? 24;
  const totalSourceSec = item.decoded ? item.decoded.totalDurationMs / 1000 : 1;
  const trimmedDurationSec =
    (totalSourceSec * Math.max(5, config.trimEndPct - config.trimStartPct)) /
    100 /
    config.speedMultiplier;

  const handlePlatformChange = (platformId: PlatformId) => {
    const nextSpec = PLATFORM_SPECS[platformId];
    const patch: Partial<BannerConfig> = {
      platform: platformId,
      maxWeightKb: nextSpec.defaultMaxWeightKb,
    };
    if (!nextSpec.supportsVideoInZip && config.packagingMode === 'video_html5') {
      patch.packagingMode = 'sprite_zip';
    } else if (nextSpec.supportsVideoInZip && config.packagingMode === 'sprite_zip' && totalSourceFrames > 30) {
      patch.packagingMode = 'video_html5';
    }
    if (!nextSpec.supportsWebP && config.imageFormat === 'webp') {
      patch.imageFormat = 'jpeg';
    }
    if (nextSpec.maxDurationSec !== null && config.loopMode === 'infinite') {
      patch.loopMode = 'limit_30s';
    }
    if (nextSpec.requiresBorderOnLight) {
      patch.showBorder = true;
    }
    onUpdateConfig(patch);
  };

  return (
    <aside className="w-full lg:w-[356px] shrink-0 bg-white border-t lg:border-t-0 lg:border-l border-slate-200 flex flex-col">
      {/* Segmented Inspector Tabs */}
      <div className="p-3 border-b border-slate-200">
        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              ['platform', 'Площадка'],
              ['optimize', 'FPS / Сжатие'],
              ['compliance', 'Ссылки / ЕРИР'],
            ] as Array<[InspectorTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === id
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Tab Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs">
        {tab === 'platform' && (
          <>
            <div>
              <label className="block font-semibold text-slate-800 mb-1.5" htmlFor="platform-select">
                Рекламная площадка
              </label>
              <select
                id="platform-select"
                value={config.platform}
                onChange={(e) => handlePlatformChange(e.target.value as PlatformId)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-slate-900"
              >
                {PLATFORM_LIST.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">{spec.notes}</p>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-semibold text-slate-800">Лимит веса ZIP-архива</span>
                <span className="font-mono text-slate-500 tabular-nums">{config.maxWeightKb} КБ</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {spec.weightOptionsKb.map((kb) => (
                  <button
                    key={kb}
                    type="button"
                    onClick={() => onUpdateConfig({ maxWeightKb: kb })}
                    className={`px-3 py-1.5 rounded-md font-mono tabular-nums border transition-colors ${
                      config.maxWeightKb === kb
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {kb} КБ
                  </button>
                ))}
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={onAutoOptimize}
                disabled={isOptimizing || !item.decoded}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 font-semibold text-white bg-[#E5482B] hover:bg-[#cc3b21] rounded-md transition-colors disabled:opacity-50"
              >
                <Wand2 className="w-3.5 h-3.5" />
                {isOptimizing
                  ? 'Подбор параметров...'
                  : `Автоподбор под лимит ${config.maxWeightKb} КБ`}
              </button>
              <p className="text-[11px] text-slate-500 mt-1.5">
                Подбирает оптимальный битрейт при сохранении 20–25 FPS, чтобы архив уложился в лимит.
              </p>
            </div>

            <div className="pt-4 border-t border-slate-100">
              <span className="block font-semibold text-slate-800 mb-1.5">Режим сборки HTML5</span>
              <div className="space-y-1.5">
                {(
                  [
                    [
                      'video_html5',
                      'HTML5 Видео MP4 / WebM (до 25–30 FPS)',
                      'Межкадровое сжатие для Adfox: плавная анимация в 150 КБ',
                    ],
                    [
                      'sprite_zip',
                      'Спрайт-лист WebP / JPEG (ZIP)',
                      'Для Яндекс Директ / Google Ads и коротких баннеров',
                    ],
                    [
                      'single_file_html',
                      'Один файл index.html (inline)',
                      'Для вставки кодом без отдельных ассетов',
                    ],
                    [
                      'raw_gif_wrapper',
                      'Оригинальный GIF в HTML5-обёртке',
                      'Без перекодирования (для лёгких GIF)',
                    ],
                  ] as Array<[PackagingMode, string, string]>
                ).map(([mode, title, desc]) => (
                  <label
                    key={mode}
                    className={`flex items-start gap-2.5 p-2.5 rounded-md border cursor-pointer transition-colors ${
                      config.packagingMode === mode
                        ? 'border-slate-900 bg-slate-50'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="packagingMode"
                      checked={config.packagingMode === mode}
                      onChange={() => onUpdateConfig({ packagingMode: mode })}
                      className="mt-0.5 accent-slate-900"
                    />
                    <div>
                      <div className="font-medium text-slate-900">{title}</div>
                      <div className="text-[11px] text-slate-500">{desc}</div>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800">Размеры баннера</span>
                <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.useOriginalSize}
                    onChange={(e) => onUpdateConfig({ useOriginalSize: e.target.checked })}
                    className="accent-slate-900"
                  />
                  <span>Оригинал</span>
                </label>
              </div>

              {!config.useOriginalSize && (
                <>
                  <select
                    value={`${config.targetWidth}x${config.targetHeight}`}
                    onChange={(e) => {
                      const [w, h] = e.target.value.split('x').map(Number);
                      if (w && h) onUpdateConfig({ targetWidth: w, targetHeight: h });
                    }}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-slate-900"
                  >
                    <option value={`${config.targetWidth}x${config.targetHeight}`}>
                      Текущий: {config.targetWidth} × {config.targetHeight}
                    </option>
                    {STANDARD_AD_SIZES.map((s) => (
                      <option key={s.label} value={`${s.width}x${s.height}`}>
                        {s.label}
                      </option>
                    ))}
                  </select>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Ширина (px)</label>
                      <input
                        type="number"
                        min={50}
                        max={1920}
                        value={config.targetWidth}
                        onChange={(e) =>
                          onUpdateConfig({ targetWidth: Math.max(50, Number(e.target.value) || 600) })
                        }
                        className="w-full px-2.5 py-1.5 font-mono border border-slate-300 rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Высота (px)</label>
                      <input
                        type="number"
                        min={30}
                        max={1200}
                        value={config.targetHeight}
                        onChange={(e) =>
                          onUpdateConfig({ targetHeight: Math.max(30, Number(e.target.value) || 100) })
                        }
                        className="w-full px-2.5 py-1.5 font-mono border border-slate-300 rounded-md"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Масштабирование</label>
                    <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-md">
                      {(
                        [
                          ['cover', 'Cover'],
                          ['contain', 'Contain'],
                          ['stretch', 'Stretch'],
                        ] as Array<[FitMode, string]>
                      ).map(([fit, label]) => (
                        <button
                          key={fit}
                          type="button"
                          onClick={() => onUpdateConfig({ fitMode: fit })}
                          className={`py-1 rounded text-[11px] font-medium ${
                            config.fitMode === fit
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </>
        )}

        {tab === 'optimize' && (
          <>
            {config.packagingMode === 'video_html5' ? (
              <>
                <div>
                  <span className="block font-semibold text-slate-800 mb-1.5">Кодек HTML5-видео</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        ['mp4', 'MP4 (H.264)', 'Safari, iOS, Chrome, Adfox'],
                        ['webm', 'WebM (VP9)', 'Минимальный вес файла'],
                      ] as Array<[VideoEncoding, string, string]>
                    ).map(([fmt, label, sub]) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => onUpdateConfig({ videoFormat: fmt })}
                        className={`px-3 py-2 rounded-md border text-left transition-colors ${
                          config.videoFormat === fmt
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <div className="font-semibold">{label}</div>
                        <div
                          className={`text-[10px] mt-0.5 ${
                            config.videoFormat === fmt ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          {sub}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5 tabular-nums">
                    <label htmlFor="fps-range" className="font-semibold text-slate-800">
                      Частота кадров (FPS)
                    </label>
                    <span className="font-mono font-semibold text-slate-900">{config.targetFps} FPS</span>
                  </div>
                  <input
                    id="fps-range"
                    type="range"
                    min={10}
                    max={30}
                    step={1}
                    value={config.targetFps}
                    onChange={(e) => onUpdateConfig({ targetFps: Number(e.target.value) })}
                    className="w-full accent-slate-900"
                  />
                  <div className="flex items-center gap-1.5 mt-2">
                    {[15, 20, 25, 30].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => onUpdateConfig({ targetFps: val })}
                        className={`flex-1 py-1 rounded border text-[11px] font-mono tabular-nums transition-colors ${
                          config.targetFps === val
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {val}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5 tabular-nums">
                    <label htmlFor="bitrate-range" className="font-semibold text-slate-800">
                      Битрейт видео
                    </label>
                    <span className="font-mono text-slate-700">{config.videoBitrateKbps} кбит/с</span>
                  </div>
                  <input
                    id="bitrate-range"
                    type="range"
                    min={40}
                    max={800}
                    step={10}
                    value={config.videoBitrateKbps}
                    onChange={(e) => onUpdateConfig({ videoBitrateKbps: Number(e.target.value) })}
                    className="w-full accent-slate-900"
                  />
                  <div className="flex justify-between text-[11px] text-slate-400 mt-1">
                    <span>Компактнее (40)</span>
                    <span>Чётче (800 кбит/с)</span>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <span className="block font-semibold text-slate-800 mb-1.5">Формат спрайт-листа</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        ['webp', 'WebP (минимальный вес)'],
                        ['jpeg', 'JPEG (100% совместимость)'],
                      ] as Array<[ImageEncoding, string]>
                    ).map(([fmt, label]) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => onUpdateConfig({ imageFormat: fmt })}
                        className={`px-3 py-2 rounded-md border text-left transition-colors ${
                          config.imageFormat === fmt
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <div className="font-semibold uppercase">{fmt}</div>
                        <div
                          className={`text-[10px] mt-0.5 ${
                            config.imageFormat === fmt ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          {label.split('(')[1]?.replace(')', '')}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5 tabular-nums">
                    <label htmlFor="quality-range" className="font-semibold text-slate-800">
                      Качество сжатия
                    </label>
                    <span className="font-mono text-slate-700">{Math.round(config.quality * 100)}%</span>
                  </div>
                  <input
                    id="quality-range"
                    type="range"
                    min={25}
                    max={95}
                    step={1}
                    value={Math.round(config.quality * 100)}
                    onChange={(e) => onUpdateConfig({ quality: Number(e.target.value) / 100 })}
                    className="w-full accent-slate-900"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5 tabular-nums">
                    <label htmlFor="frames-range" className="font-semibold text-slate-800">
                      Количество кадров в спрайте
                    </label>
                    <span className="font-mono text-slate-700">
                      {Math.min(config.maxFrames, totalSourceFrames)} / {totalSourceFrames}
                    </span>
                  </div>
                  <input
                    id="frames-range"
                    type="range"
                    min={1}
                    max={Math.max(1, Math.min(90, totalSourceFrames))}
                    step={1}
                    value={Math.min(config.maxFrames, totalSourceFrames)}
                    onChange={(e) => onUpdateConfig({ maxFrames: Number(e.target.value) })}
                    className="w-full accent-slate-900"
                  />
                </div>

                <label className="flex items-center justify-between cursor-pointer">
                  <span className="font-medium text-slate-800">Плавный кроссфейд между кадрами</span>
                  <input
                    type="checkbox"
                    checked={config.smoothCrossfade}
                    onChange={(e) => onUpdateConfig({ smoothCrossfade: e.target.checked })}
                    className="accent-slate-900"
                  />
                </label>
              </>
            )}

            {/* Timeline Trim Controls */}
            <div className="pt-4 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between tabular-nums">
                <span className="font-semibold text-slate-800">Обрезка таймлайна</span>
                <span className="font-mono text-slate-600">
                  {trimmedDurationSec.toFixed(1)} сек из {totalSourceSec.toFixed(1)} сек
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1 tabular-nums">
                    Старт ({config.trimStartPct}%)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, config.trimEndPct - 10)}
                    step={5}
                    value={config.trimStartPct}
                    onChange={(e) => onUpdateConfig({ trimStartPct: Number(e.target.value) })}
                    className="w-full accent-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1 tabular-nums">
                    Конец ({config.trimEndPct}%)
                  </label>
                  <input
                    type="range"
                    min={Math.min(100, config.trimStartPct + 10)}
                    max={100}
                    step={5}
                    value={config.trimEndPct}
                    onChange={(e) => onUpdateConfig({ trimEndPct: Number(e.target.value) })}
                    className="w-full accent-slate-900"
                  />
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5 tabular-nums">
                <label htmlFor="speed-range" className="font-semibold text-slate-800">
                  Скорость анимации
                </label>
                <span className="font-mono text-slate-700">{config.speedMultiplier.toFixed(2)}×</span>
              </div>
              <input
                id="speed-range"
                type="range"
                min={50}
                max={200}
                step={5}
                value={Math.round(config.speedMultiplier * 100)}
                onChange={(e) => onUpdateConfig({ speedMultiplier: Number(e.target.value) / 100 })}
                className="w-full accent-slate-900"
              />
            </div>

            <div>
              <label htmlFor="loop-mode" className="block font-semibold text-slate-800 mb-1.5">
                Зацикливание анимации
              </label>
              <select
                id="loop-mode"
                value={config.loopMode}
                onChange={(e) => onUpdateConfig({ loopMode: e.target.value as LoopMode })}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-slate-900"
              >
                <option value="infinite">Бесконечно (стандарт Adfox)</option>
                <option value="limit_30s">Автостоп через 30 сек (Директ / Google)</option>
                <option value="once">1 цикл и стоп на финальном кадре</option>
                <option value="twice">2 цикла и стоп</option>
                <option value="thrice">3 цикла и стоп</option>
              </select>
            </div>

            <div className="pt-4 border-t border-slate-100">
              <div className="flex items-center justify-between mb-1.5 tabular-nums">
                <label htmlFor="poster-range" className="font-semibold text-slate-800">
                  Кадр для заглушки ({spec.fallbackFilename})
                </label>
                <span className="font-mono text-slate-700">#{config.posterFrameIndex + 1}</span>
              </div>
              <input
                id="poster-range"
                type="range"
                min={0}
                max={Math.max(0, totalSourceFrames - 1)}
                step={1}
                value={Math.min(config.posterFrameIndex, Math.max(0, totalSourceFrames - 1))}
                onChange={(e) => onUpdateConfig({ posterFrameIndex: Number(e.target.value) })}
                className="w-full accent-slate-900"
              />
            </div>
          </>
        )}

        {tab === 'compliance' && (
          <>
            <div className="space-y-3">
              <div>
                <label htmlFor="click-url" className="block font-semibold text-slate-800 mb-1">
                  Целевая ссылка (clickTag / Fallback URL)
                </label>
                <input
                  id="click-url"
                  type="url"
                  value={config.clickUrl}
                  onChange={(e) => onUpdateConfig({ clickUrl: e.target.value })}
                  placeholder="https://site.ru/promo"
                  className="w-full px-3 py-2 font-mono text-xs border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">utm_source</label>
                  <input
                    type="text"
                    value={config.utmSource}
                    onChange={(e) => onUpdateConfig({ utmSource: e.target.value })}
                    placeholder="adfox"
                    className="w-full px-2 py-1.5 font-mono text-[11px] border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">utm_medium</label>
                  <input
                    type="text"
                    value={config.utmMedium}
                    onChange={(e) => onUpdateConfig({ utmMedium: e.target.value })}
                    placeholder="cpm"
                    className="w-full px-2 py-1.5 font-mono text-[11px] border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">utm_campaign</label>
                  <input
                    type="text"
                    value={config.utmCampaign}
                    onChange={(e) => onUpdateConfig({ utmCampaign: e.target.value })}
                    placeholder="promo"
                    className="w-full px-2 py-1.5 font-mono text-[11px] border border-slate-300 rounded-md"
                  />
                </div>
              </div>
            </div>

            {/* ERID / ФЗ-38 */}
            <div className="pt-4 border-t border-slate-100 space-y-2.5">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="font-semibold text-slate-800">Маркировка «Реклама» / ЕРИР</span>
                <input
                  type="checkbox"
                  checked={config.showAdLabel}
                  onChange={(e) => onUpdateConfig({ showAdLabel: e.target.checked })}
                  className="accent-slate-900"
                />
              </label>

              {config.showAdLabel && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Текст плашки</label>
                      <input
                        type="text"
                        value={config.adLabelText}
                        onChange={(e) => onUpdateConfig({ adLabelText: e.target.value })}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Угол размещения</label>
                      <select
                        value={config.adLabelCorner}
                        onChange={(e) =>
                          onUpdateConfig({ adLabelCorner: e.target.value as BadgeCorner })
                        }
                        className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-md"
                      >
                        {CORNER_OPTIONS.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Токен erid (ОРД)</label>
                    <input
                      type="text"
                      value={config.eridToken}
                      onChange={(e) => onUpdateConfig({ eridToken: e.target.value })}
                      placeholder="Например: 2VtzqX8k9Lm"
                      className="w-full px-2.5 py-1.5 font-mono text-xs border border-slate-300 rounded-md"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      Рекламодатель / ИНН (в title)
                    </label>
                    <input
                      type="text"
                      value={config.advertiserInfo}
                      onChange={(e) => onUpdateConfig({ advertiserInfo: e.target.value })}
                      placeholder="ООО «Компания», ИНН 7700000000"
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Border 1px */}
            <div className="pt-4 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={config.showBorder}
                    onChange={(e) => onUpdateConfig({ showBorder: e.target.checked })}
                    className="accent-slate-900"
                  />
                  <span>Внутренняя рамка 1px</span>
                </label>
                {config.showBorder && (
                  <input
                    type="color"
                    value={config.borderColor}
                    onChange={(e) => onUpdateConfig({ borderColor: e.target.value })}
                    aria-label="Цвет рамки"
                    className="w-7 h-6 border border-slate-300 rounded cursor-pointer"
                  />
                )}
              </div>
            </div>

            {/* Optional CTA overlay */}
            <div className="pt-4 border-t border-slate-100 space-y-2.5">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="font-semibold text-slate-800">Кнопка CTA поверх баннера</span>
                <input
                  type="checkbox"
                  checked={config.showCta}
                  onChange={(e) => onUpdateConfig({ showCta: e.target.checked })}
                  className="accent-slate-900"
                />
              </label>

              {config.showCta && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Текст кнопки</label>
                      <input
                        type="text"
                        value={config.ctaText}
                        onChange={(e) => onUpdateConfig({ ctaText: e.target.value })}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Позиция</label>
                      <select
                        value={config.ctaCorner}
                        onChange={(e) =>
                          onUpdateConfig({ ctaCorner: e.target.value as BadgeCorner })
                        }
                        className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-md"
                      >
                        {CORNER_OPTIONS.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <label className="inline-flex items-center gap-2 text-[11px] text-slate-600">
                      <span>Фон:</span>
                      <input
                        type="color"
                        value={config.ctaBgColor}
                        onChange={(e) => onUpdateConfig({ ctaBgColor: e.target.value })}
                        className="w-7 h-6 border border-slate-300 rounded cursor-pointer"
                      />
                    </label>
                    <label className="inline-flex items-center gap-2 text-[11px] text-slate-600">
                      <span>Текст:</span>
                      <input
                        type="color"
                        value={config.ctaTextColor}
                        onChange={(e) => onUpdateConfig({ ctaTextColor: e.target.value })}
                        className="w-7 h-6 border border-slate-300 rounded cursor-pointer"
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Footer Batch Sync Action */}
      {totalItemsCount > 1 && (
        <div className="p-4 border-t border-slate-200 bg-slate-50/70">
          <button
            type="button"
            onClick={onApplyToAll}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors"
          >
            <Layers className="w-3.5 h-3.5" />
            Применить настройки ко всем ({totalItemsCount})
          </button>
        </div>
      )}
    </aside>
  );
};
