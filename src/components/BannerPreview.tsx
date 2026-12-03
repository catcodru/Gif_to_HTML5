import React, { useEffect, useRef, useState } from 'react';
import {
  RotateCcw,
  Pause,
  Play,
  Download,
  Copy,
  Check,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  MousePointerClick,
  FileArchive,
  FileCode2,
  Image as ImageIcon,
  Wand2,
} from 'lucide-react';
import type { ClickLogEntry, CreativeItem } from '../types/banner';
import { formatBytes } from '../lib/html5Compiler';
import { PLATFORM_SPECS } from '../lib/platforms';

interface BannerPreviewProps {
  item: CreativeItem | null;
  clickLogs: ClickLogEntry[];
  onClearLogs: () => void;
  onDownloadZip: () => void;
  onDownloadSingleHtml: () => void;
  onDownloadFallback: () => void;
  onAutoOptimize: () => void;
  isOptimizing: boolean;
}

type PreviewTab = 'sandbox' | 'compare' | 'fallback' | 'code';
type CanvasBg = 'light' | 'dark' | 'checker' | 'editorial';

export const BannerPreview: React.FC<BannerPreviewProps> = ({
  item,
  clickLogs,
  onClearLogs,
  onDownloadZip,
  onDownloadSingleHtml,
  onDownloadFallback,
  onAutoOptimize,
  isOptimizing,
}) => {
  const [viewTab, setViewTab] = useState<PreviewTab>('sandbox');
  const [canvasBg, setCanvasBg] = useState<CanvasBg>('light');
  const [scale, setScale] = useState<number>(1);
  const [paused, setPaused] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    setPaused(false);
  }, [item?.compiled?.compiledAt, item?.id]);

  if (!item) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-10 text-center bg-[#F8FAFC]">
        <p className="text-base font-semibold text-slate-800">Выберите или загрузите GIF-креатив</p>
        <p className="text-sm text-slate-500 mt-1.5 max-w-md">
          Загрузите GIF в левой панели, чтобы автоматически декодировать кадры, сжать вес под лимиты
          Adfox и протестировать HTML5-баннер в песочнице.
        </p>
      </div>
    );
  }

  const compiled = item.compiled;
  const decoded = item.decoded;
  const spec = PLATFORM_SPECS[item.config.platform];
  const savingsPct =
    decoded && compiled && decoded.originalBytes > 0
      ? ((decoded.originalBytes - compiled.zipBytes) / decoded.originalBytes) * 100
      : 0;
  const overBudget = compiled ? compiled.zipBytes > item.config.maxWeightKb * 1024 : false;

  const handleReplay = () => {
    setPaused(false);
    iframeRef.current?.contentWindow?.postMessage({ type: 'ADFOXKIT_REPLAY' }, '*');
  };

  const handleTogglePause = () => {
    setPaused((prev) => !prev);
    iframeRef.current?.contentWindow?.postMessage({ type: 'ADFOXKIT_TOGGLE_PAUSE' }, '*');
  };

  const handleCopyCode = async () => {
    if (!compiled) return;
    await navigator.clipboard.writeText(compiled.htmlProduction);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const stageBgClass =
    canvasBg === 'dark'
      ? 'bg-slate-900'
      : canvasBg === 'checker'
        ? 'checkerboard-bg'
        : canvasBg === 'editorial'
          ? 'bg-slate-100'
          : 'bg-white';

  return (
    <section className="flex-1 min-w-0 flex flex-col bg-[#F8FAFC] overflow-y-auto">
      {/* Top Metric Strip (Zero-Pill, Tabular Numerals) */}
      <div className="bg-white border-b border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-base font-bold text-slate-900 truncate">{item.name}</h1>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 mt-1 tabular-nums">
            <span>{spec.name}</span>
            {decoded && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">
                  {compiled?.width ?? decoded.width}×{compiled?.height ?? decoded.height} px
                </span>
                <span aria-hidden="true">·</span>
                <span>Исходник: {formatBytes(decoded.originalBytes)}</span>
              </>
            )}
            {compiled && (
              <>
                <span aria-hidden="true">·</span>
                <span className={overBudget ? 'text-red-700 font-semibold' : 'text-emerald-700 font-semibold'}>
                  ZIP: {formatBytes(compiled.zipBytes)} / {item.config.maxWeightKb} КБ
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Сжатие: {savingsPct >= 0 ? `−${savingsPct.toFixed(1)}%` : `+${Math.abs(savingsPct).toFixed(1)}%`}
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    compiled.fps >= 12
                      ? 'font-mono font-semibold text-emerald-700'
                      : 'font-mono font-semibold text-amber-700'
                  }
                >
                  {compiled.fps} FPS ({compiled.actualFormat.toUpperCase()})
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {compiled.frameCount} кадр.
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {overBudget && (
            <button
              type="button"
              onClick={onAutoOptimize}
              disabled={isOptimizing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#E5482B] hover:bg-[#cc3b21] rounded-md transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <Wand2 className="w-3.5 h-3.5" />
              {isOptimizing ? 'Оптимизация...' : `Сжать до ${item.config.maxWeightKb} КБ`}
            </button>
          )}
          <button
            type="button"
            onClick={onDownloadSingleHtml}
            disabled={!compiled}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            HTML-файл
          </button>
          <button
            type="button"
            onClick={onDownloadZip}
            disabled={!compiled}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            ZIP для {spec.shortName}
          </button>
        </div>
      </div>

      {/* Preview Controls Toolbar */}
      <div className="px-6 py-3 border-b border-slate-200 bg-white/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              ['sandbox', 'HTML5 Песочница'],
              ['compare', 'Сравнение с GIF'],
              ['fallback', `Заглушка ${spec.fallbackFilename}`],
              ['code', 'Код index.html'],
            ] as Array<[PreviewTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setViewTab(id)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                viewTab === id
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {viewTab !== 'code' && (
          <div className="flex items-center gap-3 text-xs">
            <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-md">
              {(
                [
                  ['light', 'Светлый'],
                  ['dark', 'Тёмный'],
                  ['checker', 'Сетка'],
                  ['editorial', 'Страница'],
                ] as Array<[CanvasBg, string]>
              ).map(([bg, label]) => (
                <button
                  key={bg}
                  type="button"
                  onClick={() => setCanvasBg(bg)}
                  className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                    canvasBg === bg ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-md font-mono tabular-nums">
              {[0.75, 1, 1.25].map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setScale(z)}
                  className={`px-2 py-1 text-[11px] font-medium rounded transition-colors ${
                    scale === z ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {Math.round(z * 100)}%
                </button>
              ))}
            </div>

            {viewTab === 'sandbox' && compiled && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleTogglePause}
                  aria-label={paused ? 'Воспроизвести' : 'Пауза'}
                  className="p-1.5 rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  title={paused ? 'Воспроизвести' : 'Пауза'}
                >
                  {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={handleReplay}
                  aria-label="Сначала"
                  className="p-1.5 rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  title="Запустить с первого кадра"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Main Viewport Stage */}
      <div className="p-6">
        {item.status === 'error' ? (
          <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-sm text-red-800">
            {item.errorMessage || 'Ошибка обработки файла.'}
          </div>
        ) : !compiled ? (
          <div className="rounded-lg border border-slate-200 bg-white h-56 flex items-center justify-center text-sm text-slate-500">
            Декодирование кадров и компиляция HTML5-баннера...
          </div>
        ) : viewTab === 'code' ? (
          <div className="rounded-lg border border-slate-200 bg-slate-950 text-slate-100 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800 text-xs">
              <span className="font-mono text-slate-300">
                index.html · {formatBytes(new TextEncoder().encode(compiled.htmlProduction).byteLength)}
              </span>
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 transition-colors"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedCode ? 'Скопировано' : 'Копировать HTML'}
              </button>
            </div>
            <pre className="p-4 text-xs font-mono leading-relaxed overflow-x-auto max-h-[420px] text-slate-200">
              <code>{compiled.htmlProduction}</code>
            </pre>
          </div>
        ) : (
          <div
            className={`rounded-lg border border-slate-200 overflow-x-auto min-h-[240px] flex flex-col items-center justify-center p-8 transition-colors ${stageBgClass}`}
          >
            {canvasBg === 'editorial' && viewTab === 'sandbox' && (
              <div className="w-full max-w-[740px] mb-5 space-y-2 pointer-events-none select-none opacity-65">
                <div className="h-3 w-44 bg-slate-300 rounded-xs" />
                <div className="h-2.5 w-full bg-slate-200 rounded-xs" />
                <div className="h-2.5 w-5/6 bg-slate-200 rounded-xs" />
              </div>
            )}

            {viewTab === 'sandbox' && (
              <div className="flex flex-col items-center">
                <div
                  style={{
                    width: `${compiled.width * scale}px`,
                    height: `${compiled.height * scale}px`,
                  }}
                  className="relative overflow-hidden shadow-sm"
                >
                  <iframe
                    ref={iframeRef}
                    key={`${item.id}-${compiled.compiledAt}`}
                    title={`HTML5 превью ${item.name}`}
                    srcDoc={compiled.htmlPreview}
                    sandbox="allow-scripts"
                    scrolling="no"
                    width={compiled.width}
                    height={compiled.height}
                    style={{
                      width: `${compiled.width}px`,
                      height: `${compiled.height}px`,
                      transform: `scale(${scale})`,
                      transformOrigin: 'top left',
                      border: 'none',
                      display: 'block',
                    }}
                  />
                </div>
                <p
                  className={`text-[11px] mt-3 tabular-nums ${
                    canvasBg === 'dark' ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  Кликните по баннеру для проверки перехвата {spec.clickApiLabel}
                </p>
              </div>
            )}

            {viewTab === 'compare' && (
              <div className="flex flex-col items-center gap-6 w-full">
                <div className="flex flex-col items-center">
                  <div
                    className={`text-xs font-medium mb-2 tabular-nums ${
                      canvasBg === 'dark' ? 'text-slate-300' : 'text-slate-700'
                    }`}
                  >
                    HTML5 Результат · {formatBytes(compiled.zipBytes)} ({compiled.actualFormat.toUpperCase()},{' '}
                    {compiled.fps} FPS, {compiled.frameCount} кадр.)
                  </div>
                  <div
                    style={{
                      width: `${compiled.width * scale}px`,
                      height: `${compiled.height * scale}px`,
                    }}
                    className="overflow-hidden shadow-sm"
                  >
                    <iframe
                      key={`cmp-${item.id}-${compiled.compiledAt}`}
                      title="Сравнение HTML5"
                      srcDoc={compiled.htmlPreview}
                      sandbox="allow-scripts"
                      scrolling="no"
                      width={compiled.width}
                      height={compiled.height}
                      style={{
                        width: `${compiled.width}px`,
                        height: `${compiled.height}px`,
                        transform: `scale(${scale})`,
                        transformOrigin: 'top left',
                        border: 'none',
                        display: 'block',
                      }}
                    />
                  </div>
                </div>

                <div className="flex flex-col items-center">
                  <div
                    className={`text-xs font-medium mb-2 tabular-nums ${
                      canvasBg === 'dark' ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    Исходный GIF · {decoded ? formatBytes(decoded.originalBytes) : ''} (
                    {decoded?.sourceFps ?? 0} FPS, {decoded?.frames.length ?? 0} кадр.)
                  </div>
                  <img
                    src={item.sourceUrl}
                    alt={`Оригинал ${item.name}`}
                    referrerPolicy="no-referrer"
                    style={{
                      width: `${compiled.width * scale}px`,
                      height: `${compiled.height * scale}px`,
                      objectFit: item.config.fitMode === 'stretch' ? 'fill' : item.config.fitMode,
                    }}
                    className="block shadow-sm"
                  />
                </div>
              </div>
            )}

            {viewTab === 'fallback' && (
              <div className="flex flex-col items-center">
                <img
                  src={compiled.fallbackUrl}
                  alt={`Заглушка ${spec.fallbackFilename}`}
                  referrerPolicy="no-referrer"
                  style={{
                    width: `${compiled.width * scale}px`,
                    height: `${compiled.height * scale}px`,
                  }}
                  className="block shadow-sm border border-slate-200"
                />
                <div className="flex items-center gap-3 mt-3">
                  <span
                    className={`text-xs tabular-nums ${
                      canvasBg === 'dark' ? 'text-slate-300' : 'text-slate-600'
                    }`}
                  >
                    {spec.fallbackFilename} · {formatBytes(compiled.fallbackBytes)} · кадр #
                    {item.config.posterFrameIndex + 1}
                  </span>
                  <button
                    type="button"
                    onClick={onDownloadFallback}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#E5482B] hover:underline"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    Скачать JPG
                  </button>
                </div>
              </div>
            )}

            {canvasBg === 'editorial' && viewTab === 'sandbox' && (
              <div className="w-full max-w-[740px] mt-5 space-y-2 pointer-events-none select-none opacity-65">
                <div className="h-2.5 w-11/12 bg-slate-200 rounded-xs" />
                <div className="h-2.5 w-3/4 bg-slate-200 rounded-xs" />
              </div>
            )}
          </div>
        )}

        {/* ClickTag Sandbox Interceptor Log */}
        {clickLogs.length > 0 && (
          <div className="mt-4 px-4 py-3 rounded-lg border border-emerald-200 bg-emerald-50/70 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 min-w-0 text-xs">
              <MousePointerClick className="w-4 h-4 text-emerald-700 shrink-0" />
              <div className="min-w-0 truncate">
                <span className="font-semibold text-emerald-900">Клик перехвачен</span>
                <span className="mx-1.5 text-emerald-700">·</span>
                <span className="font-mono text-emerald-800">{clickLogs[0].apiUsed}</span>
                <span className="mx-1.5 text-emerald-700">→</span>
                <span className="font-mono text-emerald-900">{clickLogs[0].targetUrl}</span>
                <span className="ml-2 text-emerald-700 tabular-nums">({clickLogs[0].timestamp})</span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClearLogs}
              className="text-xs font-medium text-emerald-800 hover:underline whitespace-nowrap shrink-0"
            >
              Очистить
            </button>
          </div>
        )}

        {/* Validation Checklist & Archive Contents (Flat 2-column grid, no nested cards) */}
        {compiled && (
          <div className="mt-6 grid grid-cols-1 xl:grid-cols-12 gap-6">
            <div className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h2 className="text-sm font-semibold text-slate-900">
                  Технический аудит ({spec.shortName})
                </h2>
                <span
                  className={`text-xs font-semibold ${
                    compiled.passedAllRequired ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {compiled.passedAllRequired ? 'Готов к загрузке' : 'Требуется правка'}
                </span>
              </div>

              <ul className="divide-y divide-slate-100 mt-1">
                {compiled.checks.map((check) => (
                  <li key={check.id} className="py-2.5 flex items-start justify-between gap-4 text-xs">
                    <div className="flex items-start gap-2 min-w-0">
                      {check.status === 'pass' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      ) : check.status === 'warn' ? (
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <p className="font-medium text-slate-900">{check.label}</p>
                        <p className="text-slate-500 mt-0.5">{check.detail}</p>
                      </div>
                    </div>
                    <span
                      className={`font-medium shrink-0 ${
                        check.status === 'pass'
                          ? 'text-emerald-700'
                          : check.status === 'warn'
                            ? 'text-amber-700'
                            : 'text-red-700'
                      }`}
                    >
                      {check.status === 'pass'
                        ? 'Пройдено'
                        : check.status === 'warn'
                          ? 'Внимание'
                          : 'Ошибка'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <h2 className="text-sm font-semibold text-slate-900">Состав ZIP-архива</h2>
                  <span className="text-xs font-mono tabular-nums text-slate-600">
                    {formatBytes(compiled.zipBytes)}
                  </span>
                </div>

                {/* Weight Budget Bar */}
                <div className="mt-4 mb-4">
                  <div className="flex items-center justify-between text-xs mb-1.5 tabular-nums">
                    <span className="text-slate-600">Заполнение лимита площадки</span>
                    <span className={overBudget ? 'font-semibold text-red-700' : 'font-semibold text-slate-900'}>
                      {Math.round((compiled.zipBytes / (item.config.maxWeightKb * 1024)) * 100)}%
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-200 ${
                        overBudget
                          ? 'bg-red-600'
                          : compiled.zipBytes > item.config.maxWeightKb * 1024 * 0.85
                            ? 'bg-amber-500'
                            : 'bg-emerald-600'
                      }`}
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(4, (compiled.zipBytes / (item.config.maxWeightKb * 1024)) * 100)
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-slate-500 border-b border-slate-100">
                      <th className="py-1.5 font-medium">Файл</th>
                      <th className="py-1.5 font-medium text-right">Размер</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {compiled.filesInZip.map((f) => (
                      <tr key={f.name}>
                        <td className="py-2 text-slate-800">{f.name}</td>
                        <td className="py-2 text-right text-slate-600">{formatBytes(f.bytes)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="pt-4 mt-4 border-t border-slate-100 space-y-2">
                <button
                  type="button"
                  onClick={onDownloadZip}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#E5482B] hover:bg-[#cc3b21] rounded-md transition-colors"
                >
                  <FileArchive className="w-4 h-4" />
                  Скачать готовый ZIP ({formatBytes(compiled.zipBytes)})
                </button>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Архив готов для прямой загрузки в интерфейс {spec.vendor} без ручной правки кода.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
