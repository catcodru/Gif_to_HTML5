import React, { useRef, useState } from 'react';
import { Upload, Trash2, Loader2, CheckCircle2, AlertTriangle, BookmarkPlus } from 'lucide-react';
import type { BannerConfig, CreativeItem } from '../types/banner';
import { formatBytes } from '../lib/html5Compiler';
import { PLATFORM_SPECS } from '../lib/platforms';

export interface SavedPreset {
  id: string;
  name: string;
  config: BannerConfig;
}

interface CreativeRailProps {
  items: CreativeItem[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onUploadFiles: (files: FileList | File[]) => void;
  onRemove: (id: string) => void;
  presets: SavedPreset[];
  onSavePreset: (name: string) => void;
  onApplyPreset: (preset: SavedPreset) => void;
  onDeletePreset: (id: string) => void;
}

export const CreativeRail: React.FC<CreativeRailProps> = ({
  items,
  activeId,
  onSelect,
  onUploadFiles,
  onRemove,
  presets,
  onSavePreset,
  onApplyPreset,
  onDeletePreset,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [showPresetInput, setShowPresetInput] = useState(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onUploadFiles(e.dataTransfer.files);
    }
  };

  const handleSavePresetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = presetName.trim();
    if (!trimmed) return;
    onSavePreset(trimmed);
    setPresetName('');
    setShowPresetInput(false);
  };

  return (
    <aside className="w-full lg:w-[276px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col">
      <div className="p-4 border-b border-slate-200">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-semibold text-slate-500">Креативы ({items.length})</h2>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="text-xs font-semibold text-[#E5482B] hover:text-[#c93a20] transition-colors whitespace-nowrap"
          >
            + Загрузить
          </button>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`rounded-md border border-dashed px-3 py-3.5 text-center transition-colors ${
            isDragging
              ? 'border-[#E5482B] bg-[#E5482B]/5'
              : 'border-slate-300 bg-slate-50/70 hover:border-slate-400 hover:bg-slate-50'
          }`}
        >
          <Upload className="w-4 h-4 mx-auto mb-1.5 text-slate-500" />
          <p className="text-xs font-medium text-slate-700">Перетащите GIF сюда</p>
          <p className="text-[11px] text-slate-500 mt-0.5">GIF, PNG, JPG, WebP — пакетно</p>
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
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
        {items.length === 0 ? (
          <div className="p-6 text-center">
            <p className="text-xs font-medium text-slate-600">Очередь пуста</p>
            <p className="text-[11px] text-slate-400 mt-1">
              Загрузите один или несколько GIF-файлов для сборки HTML5-баннеров.
            </p>
          </div>
        ) : (
          items.map((item) => {
            const isActive = item.id === activeId;
            const spec = PLATFORM_SPECS[item.config.platform];
            const overBudget =
              item.compiled && item.compiled.zipBytes > item.config.maxWeightKb * 1024;

            return (
              <div
                key={item.id}
                onClick={() => onSelect(item.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(item.id);
                  }
                }}
                className={`group p-3.5 transition-colors ${
                  isActive ? 'bg-slate-100/90' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <div className="w-12 h-10 rounded border border-slate-200 bg-slate-900 overflow-hidden shrink-0 flex items-center justify-center">
                    {item.compiled?.fallbackUrl || item.sourceUrl ? (
                      <img
                        src={item.compiled?.fallbackUrl || item.sourceUrl}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-[10px] font-mono text-slate-400">GIF</span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <p
                        className={`text-xs font-semibold truncate ${
                          isActive ? 'text-slate-950' : 'text-slate-800'
                        }`}
                        title={item.name}
                      >
                        {item.name}
                      </p>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemove(item.id);
                        }}
                        aria-label={`Удалить ${item.name}`}
                        className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 text-slate-400 hover:text-red-600 transition-opacity shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-1 tabular-nums truncate">
                      <span>{spec.shortName}</span>
                      {item.decoded && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">
                            {item.compiled?.width ?? item.decoded.width}×
                            {item.compiled?.height ?? item.decoded.height}
                          </span>
                        </>
                      )}
                      {item.compiled && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-slate-700">
                            {item.compiled.fps} FPS
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-1.5 text-[11px] tabular-nums">
                      {item.status === 'decoding' || item.status === 'compiling' ? (
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          {item.status === 'decoding' ? 'Декодирование...' : 'Сборка...'}
                        </span>
                      ) : item.status === 'error' ? (
                        <span className="text-red-700 truncate">Ошибка файла</span>
                      ) : item.compiled ? (
                        <>
                          <span className="font-mono text-slate-600">
                            {item.decoded ? formatBytes(item.decoded.originalBytes) : ''} →{' '}
                            <strong className={overBudget ? 'text-red-700' : 'text-slate-900'}>
                              {formatBytes(item.compiled.zipBytes)}
                            </strong>
                          </span>
                          {item.compiled.passedAllRequired ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium shrink-0">
                              <CheckCircle2 className="w-3 h-3" />
                              ОК
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-700 font-medium shrink-0">
                              <AlertTriangle className="w-3 h-3" />
                              Лимит
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-slate-400">Ожидает сборки</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Saved Agency Presets */}
      <div className="p-4 border-t border-slate-200 bg-slate-50/50">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-slate-600">Шаблоны сборки</span>
          <button
            type="button"
            onClick={() => setShowPresetInput((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            Сохранить
          </button>
        </div>

        {showPresetInput && (
          <form onSubmit={handleSavePresetSubmit} className="flex items-center gap-1.5 mb-2.5">
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="Название пресета..."
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-slate-900"
            />
            <button
              type="submit"
              className="px-2.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded hover:bg-slate-800 whitespace-nowrap"
            >
              Ок
            </button>
          </form>
        )}

        {presets.length === 0 ? (
          <p className="text-[11px] text-slate-400">
            Сохраните текущие параметры площадки и ЕРИР для повторного использования.
          </p>
        ) : (
          <div className="space-y-1 max-h-28 overflow-y-auto">
            {presets.map((preset) => (
              <div
                key={preset.id}
                className="flex items-center justify-between gap-1 text-xs py-1 px-2 rounded hover:bg-slate-100"
              >
                <button
                  type="button"
                  onClick={() => onApplyPreset(preset)}
                  className="text-left text-slate-700 hover:text-slate-950 font-medium truncate flex-1"
                  title={`Применить «${preset.name}»`}
                >
                  {preset.name}
                </button>
                <button
                  type="button"
                  onClick={() => onDeletePreset(preset.id)}
                  aria-label={`Удалить шаблон ${preset.name}`}
                  className="text-slate-400 hover:text-red-600 p-0.5"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};
