import React, { useMemo, useRef, useState } from 'react';
import {
  Upload,
  Download,
  Wand2,
  Trash2,
  Search,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  FolderArchive,
  ExternalLink,
} from 'lucide-react';
import type { CreativeItem, PlatformId } from '../types/banner';
import { formatBytes } from '../lib/html5Compiler';
import { PLATFORM_LIST, PLATFORM_SPECS } from '../lib/platforms';

interface BatchQueueViewProps {
  items: CreativeItem[];
  onUploadFiles: (files: FileList | File[]) => void;
  onOpenInBuilder: (id: string) => void;
  onDownloadItemZip: (item: CreativeItem) => void;
  onRemoveItem: (id: string) => void;
  onAutoOptimizeAll: () => void;
  onBulkSetPlatform: (platform: PlatformId) => void;
  onDownloadMasterBundle: () => void;
  isBatchBusy: boolean;
}

type StatusFilter = 'all' | 'ready' | 'attention';

export const BatchQueueView: React.FC<BatchQueueViewProps> = ({
  items,
  onUploadFiles,
  onOpenInBuilder,
  onDownloadItemZip,
  onRemoveItem,
  onAutoOptimizeAll,
  onBulkSetPlatform,
  onDownloadMasterBundle,
  isBatchBusy,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [bulkPlatform, setBulkPlatform] = useState<PlatformId>('adfox_api');

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (query.trim()) {
        const q = query.toLowerCase();
        const matches =
          item.name.toLowerCase().includes(q) ||
          item.fileName.toLowerCase().includes(q) ||
          PLATFORM_SPECS[item.config.platform].name.toLowerCase().includes(q);
        if (!matches) return false;
      }

      if (filter === 'ready') {
        return Boolean(item.compiled?.passedAllRequired);
      }
      if (filter === 'attention') {
        return !item.compiled?.passedAllRequired;
      }
      return true;
    });
  }, [items, query, filter]);

  const totals = useMemo(() => {
    let orig = 0;
    let compiled = 0;
    let passed = 0;
    for (const item of items) {
      if (item.decoded) orig += item.decoded.originalBytes;
      if (item.compiled) {
        compiled += item.compiled.zipBytes;
        if (item.compiled.passedAllRequired) passed++;
      }
    }
    const savings = orig > 0 ? ((orig - compiled) / orig) * 100 : 0;
    return { orig, compiled, passed, savings };
  }, [items]);

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-6 space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Пакетная сборка креативов</h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mt-1.5 tabular-nums">
            <span>Файлов в очереди: {items.length}</span>
            <span aria-hidden="true">·</span>
            <span>Прошли аудит: {totals.passed} из {items.length}</span>
            <span aria-hidden="true">·</span>
            <span>Исходники: {formatBytes(totals.orig)}</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-slate-800">
              Итоговый вес ZIP: {formatBytes(totals.compiled)}
            </span>
            {totals.orig > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-700 font-semibold">
                  Экономия: −{totals.savings.toFixed(1)}%
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Добавить GIF
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".gif,.png,.jpg,.jpeg,.webp,image/gif,image/png,image/jpeg,image/webp"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onUploadFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />

          <button
            type="button"
            onClick={onAutoOptimizeAll}
            disabled={isBatchBusy || items.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <Wand2 className="w-3.5 h-3.5" />
            {isBatchBusy ? 'Оптимизация...' : 'Автосжатие всех'}
          </button>

          <button
            type="button"
            onClick={onDownloadMasterBundle}
            disabled={isBatchBusy || items.every((i) => !i.compiled)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E5482B] hover:bg-[#cc3b21] rounded-md transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <FolderArchive className="w-3.5 h-3.5" />
            Скачать пакет (ZIP + CSV + JSON)
          </button>
        </div>
      </div>

      {/* Filter & Bulk Platform Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск по имени или площадке..."
              className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md w-64 focus:outline-none focus:border-slate-900"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                ['all', `Все (${items.length})`],
                ['ready', `Готовы (${totals.passed})`],
                ['attention', `Требуют правки (${items.length - totals.passed})`],
              ] as Array<[StatusFilter, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  filter === id ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-500 whitespace-nowrap">Площадка для всех:</span>
          <select
            value={bulkPlatform}
            onChange={(e) => setBulkPlatform(e.target.value as PlatformId)}
            className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-slate-900"
          >
            {PLATFORM_LIST.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onBulkSetPlatform(bulkPlatform)}
            disabled={items.length === 0 || isBatchBusy}
            className="px-3 py-1.5 font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap disabled:opacity-50"
          >
            Применить
          </button>
        </div>
      </div>

      {/* High-Density Data Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {filteredItems.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-700">Креативы не найдены</p>
            <p className="text-xs text-slate-500 mt-1">
              Загрузите GIF-файлы или измените параметры фильтрации.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-500">
                  <th className="py-3 px-4 font-semibold">Креатив</th>
                  <th className="py-3 px-4 font-semibold">Площадка</th>
                  <th className="py-3 px-4 font-semibold text-right">Размер</th>
                  <th className="py-3 px-4 font-semibold text-right">Исходный GIF</th>
                  <th className="py-3 px-4 font-semibold text-right">HTML5 ZIP</th>
                  <th className="py-3 px-4 font-semibold text-right">Экономия</th>
                  <th className="py-3 px-4 font-semibold">Аудит</th>
                  <th className="py-3 px-4 font-semibold text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.map((item) => {
                  const spec = PLATFORM_SPECS[item.config.platform];
                  const origBytes = item.decoded?.originalBytes ?? 0;
                  const zipBytes = item.compiled?.zipBytes ?? 0;
                  const savings = origBytes > 0 && zipBytes > 0 ? ((origBytes - zipBytes) / origBytes) * 100 : 0;
                  const overBudget = item.compiled ? zipBytes > item.config.maxWeightKb * 1024 : false;

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-16 h-8 rounded border border-slate-200 bg-slate-900 overflow-hidden shrink-0">
                            {(item.compiled?.fallbackUrl || item.sourceUrl) && (
                              <img
                                src={item.compiled?.fallbackUrl || item.sourceUrl}
                                alt={item.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate max-w-[220px]">
                              {item.name}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono truncate max-w-[220px]">
                              {item.fileName}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                        <div>{spec.shortName}</div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {item.compiled
                            ? `${item.compiled.fps} FPS · ${item.compiled.actualFormat.toUpperCase()}`
                            : `Лимит ${item.config.maxWeightKb} КБ`}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {item.compiled
                          ? `${item.compiled.width}×${item.compiled.height}`
                          : item.decoded
                            ? `${item.decoded.width}×${item.decoded.height}`
                            : '—'}
                      </td>

                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {origBytes ? formatBytes(origBytes) : '—'}
                      </td>

                      <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        {item.compiled ? (
                          <span className={overBudget ? 'text-red-700 font-semibold' : 'text-slate-900 font-semibold'}>
                            {formatBytes(zipBytes)}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>

                      <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        {item.compiled && origBytes > 0 ? (
                          <span className="text-emerald-700 font-medium">−{savings.toFixed(1)}%</span>
                        ) : (
                          '—'
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        {item.status === 'decoding' || item.status === 'compiling' ? (
                          <span className="inline-flex items-center gap-1.5 text-slate-500">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Сборка...
                          </span>
                        ) : item.compiled?.passedAllRequired ? (
                          <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Готов
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-amber-700 font-medium">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Проверить
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenInBuilder(item.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded transition-colors"
                          >
                            <ExternalLink className="w-3 h-3" />
                            Редактор
                          </button>
                          <button
                            type="button"
                            onClick={() => onDownloadItemZip(item)}
                            disabled={!item.compiled}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-white bg-slate-900 hover:bg-slate-800 rounded transition-colors disabled:opacity-40"
                          >
                            <Download className="w-3 h-3" />
                            ZIP
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.id)}
                            aria-label={`Удалить ${item.name}`}
                            className="p-1.5 text-slate-400 hover:text-red-600 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
