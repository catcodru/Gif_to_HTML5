import { useCallback, useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import type {
  AdfoxPlacementConfig,
  BannerConfig,
  ClickLogEntry,
  CreativeItem,
  PlatformId,
} from './types/banner';
import { createDefaultConfig, PLATFORM_SPECS } from './lib/platforms';
import { decodeMediaBlob } from './lib/gifDecoder';
import {
  autoOptimizeToBudget,
  buildBatchMasterZip,
  compileBanner,
  sanitizeSlug,
} from './lib/html5Compiler';
import { CreativeRail, type SavedPreset } from './components/CreativeRail';
import { BannerPreview } from './components/BannerPreview';
import { CompilerInspector } from './components/CompilerInspector';
import { BatchQueueView } from './components/BatchQueueView';
import { IntegrationHubView } from './components/IntegrationHubView';
import { PlatformSpecsView } from './components/PlatformSpecsView';

type AppTab = 'builder' | 'queue' | 'integration' | 'specs';

const PRELOADED_SAMPLES = [
  {
    id: 'sample-skb-3',
    name: 'С.К.Б групп — Новогодний',
    fileName: 'skb_group_winter_600x100.gif',
    url: '/assets/aistudio/______-___-3_e228abaf.gif',
  },
  {
    id: 'sample-park-2',
    name: 'Новогодняя площадь',
    fileName: 'winter_square_600x100.gif',
    url: '/assets/aistudio/______-___-2_efb4963b.gif',
  },
];

const PRESETS_STORAGE_KEY = 'adfoxkit_presets_v1';
const PLACEMENT_STORAGE_KEY = 'adfoxkit_placement_v1';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('builder');
  const [items, setItems] = useState<CreativeItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [clickLogs, setClickLogs] = useState<ClickLogEntry[]>([]);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [isBatchBusy, setIsBatchBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [presets, setPresets] = useState<SavedPreset[]>(() => {
    try {
      const raw = localStorage.getItem(PRESETS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as SavedPreset[]) : [];
    } catch {
      return [];
    }
  });

  const [placement, setPlacement] = useState<AdfoxPlacementConfig>(() => {
    try {
      const raw = localStorage.getItem(PLACEMENT_STORAGE_KEY);
      if (raw) return JSON.parse(raw) as AdfoxPlacementConfig;
    } catch {
      // ignore
    }
    return {
      ownerId: '245678',
      containerId: 'adfox_1764758201',
      p1: 'czkpw',
      p2: 'gxmh',
      campaignId: '1045821',
      bannerTypeId: '42',
      templateId: '1234',
      adaptive: false,
    };
  });

  const compileTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const itemsRef = useRef<CreativeItem[]>(items);
  itemsRef.current = items;

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 2800);
  }, []);

  // Persist presets and placement config
  useEffect(() => {
    try {
      localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(presets));
    } catch {
      // ignore quota errors
    }
  }, [presets]);

  useEffect(() => {
    try {
      localStorage.setItem(PLACEMENT_STORAGE_KEY, JSON.stringify(placement));
    } catch {
      // ignore quota errors
    }
  }, [placement]);

  // Listen for ClickTag events from sandboxed iframe preview
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!event.data || typeof event.data !== 'object') return;
      if (event.data.type === 'ADFOXKIT_CLICK') {
        const current = itemsRef.current.find((i) => i.id === activeId);
        const now = new Date();
        const ts = now.toLocaleTimeString('ru-RU', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        setClickLogs((prev) => [
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            timestamp: ts,
            apiUsed: String(event.data.apiUsed || 'clickTag'),
            targetUrl: String(event.data.targetUrl || ''),
            bannerName: current?.name || 'Баннер',
          },
          ...prev.slice(0, 14),
        ]);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [activeId]);

  // Decode + auto-compile a single creative item
  const processCreativeBlob = useCallback(
    async (id: string, blob: Blob, fileName: string, baseConfig: BannerConfig) => {
      try {
        const decoded = await decodeMediaBlob(blob, fileName);
        const initialConfig: BannerConfig = {
          ...baseConfig,
          targetWidth: decoded.width,
          targetHeight: decoded.height,
        };

        setItems((prev) =>
          prev.map((item) =>
            item.id === id
              ? { ...item, sourceBlob: blob, decoded, config: initialConfig, status: 'compiling' }
              : item
          )
        );

        const optimized = await autoOptimizeToBudget(decoded, blob, initialConfig);

        setItems((prev) =>
          prev.map((item) => {
            if (item.id !== id) return item;
            if (item.compiled?.fallbackUrl) {
              URL.revokeObjectURL(item.compiled.fallbackUrl);
            }
            return {
              ...item,
              config: optimized.config,
              compiled: optimized.compiled,
              status: 'ready',
              errorMessage: undefined,
            };
          })
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Ошибка обработки файла.';
        setItems((prev) =>
          prev.map((item) =>
            item.id === id ? { ...item, status: 'error', errorMessage: msg } : item
          )
        );
      }
    },
    []
  );

  // Preload the two user-attached GIFs on mount
  useEffect(() => {
    let cancelled = false;

    const initialPlaceholders: CreativeItem[] = PRELOADED_SAMPLES.map((s) => ({
      id: s.id,
      name: s.name,
      fileName: s.fileName,
      sourceUrl: s.url,
      sourceBlob: null,
      decoded: null,
      config: createDefaultConfig(),
      compiled: null,
      status: 'decoding',
      isPreloaded: true,
    }));

    setItems(initialPlaceholders);
    setActiveId(PRELOADED_SAMPLES[0].id);

    (async () => {
      for (const sample of PRELOADED_SAMPLES) {
        if (cancelled) break;
        try {
          const res = await fetch(sample.url);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const blob = await res.blob();
          if (cancelled) break;
          await processCreativeBlob(sample.id, blob, sample.fileName, createDefaultConfig());
        } catch (err) {
          if (cancelled) break;
          setItems((prev) =>
            prev.map((item) =>
              item.id === sample.id
                ? {
                    ...item,
                    status: 'error',
                    errorMessage:
                      err instanceof Error ? err.message : 'Не удалось загрузить исходный GIF.',
                  }
                : item
            )
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [processCreativeBlob]);

  const activeItem = items.find((i) => i.id === activeId) ?? items[0] ?? null;

  const recompileItem = useCallback(async (id: string, nextConfig: BannerConfig) => {
    const target = itemsRef.current.find((i) => i.id === id);
    if (!target || !target.decoded) return;

    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, status: 'compiling' } : i)));

    try {
      const compiled = await compileBanner(target.decoded, target.sourceBlob, nextConfig);
      setItems((prev) =>
        prev.map((i) => {
          if (i.id !== id) return i;
          if (i.compiled?.fallbackUrl) {
            URL.revokeObjectURL(i.compiled.fallbackUrl);
          }
          return { ...i, compiled, status: 'ready', errorMessage: undefined };
        })
      );
    } catch (err) {
      setItems((prev) =>
        prev.map((i) =>
          i.id === id
            ? {
                ...i,
                status: 'error',
                errorMessage: err instanceof Error ? err.message : 'Ошибка компиляции.',
              }
            : i
        )
      );
    }
  }, []);

  const handleUpdateActiveConfig = useCallback(
    (patch: Partial<BannerConfig>) => {
      if (!activeItem) return;
      const targetId = activeItem.id;
      const nextConfig = { ...activeItem.config, ...patch };

      setItems((prev) =>
        prev.map((i) => (i.id === targetId ? { ...i, config: nextConfig } : i))
      );

      if (compileTimerRef.current) window.clearTimeout(compileTimerRef.current);
      compileTimerRef.current = window.setTimeout(() => {
        recompileItem(targetId, nextConfig);
      }, 180);
    },
    [activeItem, recompileItem]
  );

  const handleUploadFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      const templateConfig = activeItem?.config ?? createDefaultConfig();
      const newItems: CreativeItem[] = files.map((file, index) => {
        const id = `upload-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`;
        const cleanName = file.name.replace(/\.[^.]+$/, '');
        return {
          id,
          name: cleanName || `Креатив ${index + 1}`,
          fileName: file.name,
          sourceUrl: URL.createObjectURL(file),
          sourceBlob: file,
          decoded: null,
          config: { ...templateConfig },
          compiled: null,
          status: 'decoding',
        };
      });

      setItems((prev) => [...newItems, ...prev]);
      setActiveId(newItems[0].id);

      for (let i = 0; i < files.length; i++) {
        await processCreativeBlob(newItems[i].id, files[i], files[i].name, newItems[i].config);
      }

      showNotice(`Загружено и собрано файлов: ${files.length}`);
    },
    [activeItem, processCreativeBlob, showNotice]
  );

  const handleRemoveItem = useCallback(
    (id: string) => {
      const target = itemsRef.current.find((i) => i.id === id);
      if (target) {
        if (!target.isPreloaded && target.sourceUrl.startsWith('blob:')) {
          URL.revokeObjectURL(target.sourceUrl);
        }
        if (target.compiled?.fallbackUrl) {
          URL.revokeObjectURL(target.compiled.fallbackUrl);
        }
      }
      setItems((prev) => {
        const remaining = prev.filter((i) => i.id !== id);
        if (activeId === id) {
          setActiveId(remaining[0]?.id ?? null);
        }
        return remaining;
      });
    },
    [activeId]
  );

  const handleAutoOptimizeActive = useCallback(async () => {
    if (!activeItem || !activeItem.decoded) return;
    setIsOptimizing(true);
    try {
      const optimized = await autoOptimizeToBudget(
        activeItem.decoded,
        activeItem.sourceBlob,
        activeItem.config
      );
      setItems((prev) =>
        prev.map((i) => {
          if (i.id !== activeItem.id) return i;
          if (i.compiled?.fallbackUrl) URL.revokeObjectURL(i.compiled.fallbackUrl);
          return {
            ...i,
            config: optimized.config,
            compiled: optimized.compiled,
            status: 'ready',
          };
        })
      );
      showNotice(
        `Собрано под лимит: ${(optimized.compiled.zipBytes / 1024).toFixed(1)} КБ · ${
          optimized.compiled.fps
        } FPS (${optimized.compiled.actualFormat.toUpperCase()})`
      );
    } finally {
      setIsOptimizing(false);
    }
  }, [activeItem, showNotice]);

  const handleApplyToAll = useCallback(async () => {
    if (!activeItem) return;
    setIsBatchBusy(true);
    const sourceCfg = activeItem.config;

    try {
      for (const item of itemsRef.current) {
        if (!item.decoded) continue;
        const nextCfg: BannerConfig = {
          ...sourceCfg,
          targetWidth: sourceCfg.useOriginalSize ? item.decoded.width : sourceCfg.targetWidth,
          targetHeight: sourceCfg.useOriginalSize ? item.decoded.height : sourceCfg.targetHeight,
        };
        setItems((prev) =>
          prev.map((i) => (i.id === item.id ? { ...i, config: nextCfg, status: 'compiling' } : i))
        );
        const compiled = await compileBanner(item.decoded, item.sourceBlob, nextCfg);
        setItems((prev) =>
          prev.map((i) => {
            if (i.id !== item.id) return i;
            if (i.compiled?.fallbackUrl) URL.revokeObjectURL(i.compiled.fallbackUrl);
            return { ...i, compiled, status: 'ready' };
          })
        );
      }
      showNotice(`Настройки применены ко всем креативам (${itemsRef.current.length})`);
    } finally {
      setIsBatchBusy(false);
    }
  }, [activeItem, showNotice]);

  const handleAutoOptimizeAll = useCallback(async () => {
    setIsBatchBusy(true);
    try {
      for (const item of itemsRef.current) {
        if (!item.decoded) continue;
        setItems((prev) =>
          prev.map((i) => (i.id === item.id ? { ...i, status: 'compiling' } : i))
        );
        const optimized = await autoOptimizeToBudget(item.decoded, item.sourceBlob, item.config);
        setItems((prev) =>
          prev.map((i) => {
            if (i.id !== item.id) return i;
            if (i.compiled?.fallbackUrl) URL.revokeObjectURL(i.compiled.fallbackUrl);
            return {
              ...i,
              config: optimized.config,
              compiled: optimized.compiled,
              status: 'ready',
            };
          })
        );
      }
      showNotice('Все баннеры оптимизированы под лимиты площадок');
    } finally {
      setIsBatchBusy(false);
    }
  }, [showNotice]);

  const handleBulkSetPlatform = useCallback(
    async (platformId: PlatformId) => {
      const spec = PLATFORM_SPECS[platformId];
      setIsBatchBusy(true);
      try {
        for (const item of itemsRef.current) {
          if (!item.decoded) continue;
          const nextCfg: BannerConfig = {
            ...item.config,
            platform: platformId,
            maxWeightKb: spec.defaultMaxWeightKb,
            packagingMode: !spec.supportsVideoInZip
              ? 'sprite_zip'
              : item.decoded.frames.length > 30
                ? 'video_html5'
                : item.config.packagingMode,
            imageFormat: !spec.supportsWebP ? 'jpeg' : item.config.imageFormat,
            loopMode:
              spec.maxDurationSec !== null && item.config.loopMode === 'infinite'
                ? 'limit_30s'
                : item.config.loopMode,
          };
          setItems((prev) =>
            prev.map((i) => (i.id === item.id ? { ...i, config: nextCfg, status: 'compiling' } : i))
          );
          const optimized = await autoOptimizeToBudget(item.decoded, item.sourceBlob, nextCfg);
          setItems((prev) =>
            prev.map((i) => {
              if (i.id !== item.id) return i;
              if (i.compiled?.fallbackUrl) URL.revokeObjectURL(i.compiled.fallbackUrl);
              return {
                ...i,
                config: optimized.config,
                compiled: optimized.compiled,
                status: 'ready',
              };
            })
          );
        }
        showNotice(`Все креативы пересобраны под ${spec.name}`);
      } finally {
        setIsBatchBusy(false);
      }
    },
    [showNotice]
  );

  const handleDownloadItemZip = useCallback(
    (item: CreativeItem) => {
      if (!item.compiled) return;
      const slug = sanitizeSlug(item.name);
      const filename = `${slug}_${item.config.platform}_${item.compiled.width}x${item.compiled.height}.zip`;
      triggerDownload(item.compiled.zipBlob, filename);
      showNotice(`Скачан архив ${filename}`);
    },
    [showNotice]
  );

  const handleDownloadSingleHtml = useCallback(() => {
    if (!activeItem?.compiled) return;
    const slug = sanitizeSlug(activeItem.name);
    const filename = `${slug}_${activeItem.compiled.width}x${activeItem.compiled.height}.html`;
    const blob = new Blob([activeItem.compiled.singleFileHtml], {
      type: 'text/html;charset=utf-8',
    });
    triggerDownload(blob, filename);
    showNotice(`Скачан standalone-файл ${filename}`);
  }, [activeItem, showNotice]);

  const handleDownloadFallback = useCallback(() => {
    if (!activeItem?.compiled) return;
    const spec = PLATFORM_SPECS[activeItem.config.platform];
    const slug = sanitizeSlug(activeItem.name);
    triggerDownload(activeItem.compiled.fallbackBlob, `${slug}_${spec.fallbackFilename}`);
  }, [activeItem]);

  const handleDownloadMasterBundle = useCallback(async () => {
    const readyItems = itemsRef.current.filter((i) => i.compiled);
    if (readyItems.length === 0) return;
    setIsBatchBusy(true);
    try {
      const masterBlob = await buildBatchMasterZip(readyItems);
      const dateStr = new Date().toISOString().slice(0, 10);
      triggerDownload(masterBlob, `adfoxkit_batch_${dateStr}.zip`);
      showNotice(`Скачан пакет из ${readyItems.length} баннеров (ZIP + CSV + JSON)`);
    } finally {
      setIsBatchBusy(false);
    }
  }, [showNotice]);

  const handleSavePreset = useCallback(
    (name: string) => {
      if (!activeItem) return;
      const next: SavedPreset = {
        id: `preset-${Date.now()}`,
        name,
        config: { ...activeItem.config },
      };
      setPresets((prev) => [next, ...prev]);
      showNotice(`Шаблон «${name}» сохранён`);
    },
    [activeItem, showNotice]
  );

  const handleApplyPreset = useCallback(
    (preset: SavedPreset) => {
      handleUpdateActiveConfig({
        ...preset.config,
        useOriginalSize: activeItem?.config.useOriginalSize ?? true,
      });
      showNotice(`Применён шаблон «${preset.name}»`);
    },
    [activeItem, handleUpdateActiveConfig, showNotice]
  );

  const handleDeletePreset = useCallback((id: string) => {
    setPresets((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const handleSelectPlatformFromSpecs = useCallback(
    (platformId: PlatformId) => {
      const spec = PLATFORM_SPECS[platformId];
      if (activeItem) {
        handleUpdateActiveConfig({
          platform: platformId,
          maxWeightKb: spec.defaultMaxWeightKb,
          packagingMode: !spec.supportsVideoInZip
            ? 'sprite_zip'
            : (activeItem.decoded?.frames.length ?? 0) > 30
              ? 'video_html5'
              : activeItem.config.packagingMode,
          imageFormat: !spec.supportsWebP ? 'jpeg' : activeItem.config.imageFormat,
          loopMode:
            spec.maxDurationSec !== null && activeItem.config.loopMode === 'infinite'
              ? 'limit_30s'
              : activeItem.config.loopMode,
        });
      }
      setActiveTab('builder');
      showNotice(`Выбрана площадка ${spec.name}`);
    },
    [activeItem, handleUpdateActiveConfig, showNotice]
  );

  const primaryActionLabel =
    activeTab === 'queue' ? 'Скачать пакет' : 'Скачать ZIP';

  const handlePrimaryHeaderAction = () => {
    if (activeTab === 'queue') {
      handleDownloadMasterBundle();
    } else if (activeItem?.compiled) {
      handleDownloadItemZip(activeItem);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      {/* Top Bar Contract: Strict 1-row, 3-zone layout */}
      <header className="h-14 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-8 shrink-0">
        {/* Zone 1: Single wordmark */}
        <button
          type="button"
          onClick={() => setActiveTab('builder')}
          className="text-lg font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0"
        >
          AdfoxKit
        </button>

        {/* Zone 2: 4 single-line text nav links */}
        <nav className="flex items-center gap-6 overflow-x-auto text-sm font-medium">
          {(
            [
              ['builder', 'Сборщик'],
              ['queue', 'Пакетная очередь'],
              ['integration', 'Интеграция Adfox'],
              ['specs', 'Спецификации'],
            ] as Array<[AppTab, string]>
          ).map(([id, label]) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`relative h-14 inline-flex items-center whitespace-nowrap shrink-0 transition-colors ${
                  active ? 'text-slate-950 font-semibold' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {label}
                {active && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#E5482B]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={handlePrimaryHeaderAction}
            disabled={activeTab === 'queue' ? items.every((i) => !i.compiled) : !activeItem?.compiled}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E5482B] hover:bg-[#cc3b21] rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-45"
          >
            <Download className="w-3.5 h-3.5" />
            {primaryActionLabel}
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 flex flex-col min-h-0">
        {activeTab === 'builder' && (
          <div className="flex-1 flex flex-col lg:flex-row min-h-[calc(100vh-3.5rem)]">
            <CreativeRail
              items={items}
              activeId={activeItem?.id ?? null}
              onSelect={(id) => {
                setActiveId(id);
                setClickLogs([]);
              }}
              onUploadFiles={handleUploadFiles}
              onRemove={handleRemoveItem}
              presets={presets}
              onSavePreset={handleSavePreset}
              onApplyPreset={handleApplyPreset}
              onDeletePreset={handleDeletePreset}
            />

            <BannerPreview
              item={activeItem}
              clickLogs={clickLogs}
              onClearLogs={() => setClickLogs([])}
              onDownloadZip={() => activeItem && handleDownloadItemZip(activeItem)}
              onDownloadSingleHtml={handleDownloadSingleHtml}
              onDownloadFallback={handleDownloadFallback}
              onAutoOptimize={handleAutoOptimizeActive}
              isOptimizing={isOptimizing}
            />

            <CompilerInspector
              item={activeItem}
              totalItemsCount={items.length}
              onUpdateConfig={handleUpdateActiveConfig}
              onAutoOptimize={handleAutoOptimizeActive}
              onApplyToAll={handleApplyToAll}
              isOptimizing={isOptimizing}
            />
          </div>
        )}

        {activeTab === 'queue' && (
          <BatchQueueView
            items={items}
            onUploadFiles={handleUploadFiles}
            onOpenInBuilder={(id) => {
              setActiveId(id);
              setActiveTab('builder');
            }}
            onDownloadItemZip={handleDownloadItemZip}
            onRemoveItem={handleRemoveItem}
            onAutoOptimizeAll={handleAutoOptimizeAll}
            onBulkSetPlatform={handleBulkSetPlatform}
            onDownloadMasterBundle={handleDownloadMasterBundle}
            isBatchBusy={isBatchBusy}
          />
        )}

        {activeTab === 'integration' && (
          <IntegrationHubView
            activeItem={activeItem}
            allItems={items}
            placement={placement}
            onUpdatePlacement={(patch) => setPlacement((prev) => ({ ...prev, ...patch }))}
          />
        )}

        {activeTab === 'specs' && (
          <PlatformSpecsView
            currentPlatform={activeItem?.config.platform ?? null}
            onSelectPlatform={handleSelectPlatformFromSpecs}
          />
        )}
      </main>

      {/* Quiet Toast Feedback */}
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 bg-slate-900 text-white text-xs font-medium rounded-md shadow-lg"
        >
          {notice}
        </div>
      )}
    </div>
  );
}
