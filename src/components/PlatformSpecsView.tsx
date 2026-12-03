import React from 'react';
import { ArrowRight } from 'lucide-react';
import type { PlatformId } from '../types/banner';
import { PLATFORM_LIST } from '../lib/platforms';

interface PlatformSpecsViewProps {
  currentPlatform: PlatformId | null;
  onSelectPlatform: (platformId: PlatformId) => void;
}

export const PlatformSpecsView: React.FC<PlatformSpecsViewProps> = ({
  currentPlatform,
  onSelectPlatform,
}) => {
  return (
    <div className="max-w-[1360px] mx-auto px-6 py-6 space-y-6">
      <div className="pb-5 border-b border-slate-200">
        <h1 className="text-xl font-bold text-slate-900">Технические требования рекламных систем</h1>
        <p className="text-xs text-slate-500 mt-1.5 max-w-3xl leading-relaxed">
          Встроенные профили валидации и генерации клик-трекинга. При выборе площадки AdfoxKit
          автоматически подставляет нужный JS API, мета-тег <span className="font-mono">ad.size</span>,
          имя файла заглушки и лимит веса ZIP.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-500">
                <th className="py-3 px-4 font-semibold">Площадка</th>
                <th className="py-3 px-4 font-semibold text-right">Лимит ZIP</th>
                <th className="py-3 px-4 font-semibold text-right">Анимация</th>
                <th className="py-3 px-4 font-semibold">Клик-трекинг API</th>
                <th className="py-3 px-4 font-semibold">Заглушка</th>
                <th className="py-3 px-4 font-semibold">HTML5 Видео</th>
                <th className="py-3 px-4 font-semibold text-right">Действие</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {PLATFORM_LIST.map((spec) => {
                const isSelected = currentPlatform === spec.id;
                return (
                  <tr
                    key={spec.id}
                    className={isSelected ? 'bg-slate-50/90' : 'hover:bg-slate-50/50'}
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{spec.name}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5 max-w-xs">{spec.notes}</div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      {spec.defaultMaxWeightKb} КБ
                      {spec.weightOptionsKb.length > 1 && (
                        <div className="text-[11px] text-slate-400">
                          до {Math.max(...spec.weightOptionsKb)} КБ
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {spec.maxDurationSec ? `≤ ${spec.maxDurationSec} сек` : 'Без лимита'}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[11px] text-slate-800">
                      <div>{spec.clickApiLabel}</div>
                      <div className="text-slate-400 mt-0.5">{spec.clickMacroExample}</div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                      {spec.fallbackFilename}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={
                          spec.supportsVideoInZip
                            ? 'text-emerald-700 font-medium'
                            : 'text-amber-700 font-medium'
                        }
                      >
                        {spec.supportsVideoInZip ? 'MP4 / WebM' : 'Спрайт-лист'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onSelectPlatform(spec.id)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-md font-medium transition-colors ${
                          isSelected
                            ? 'bg-slate-900 text-white'
                            : 'bg-white border border-slate-300 text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        {isSelected ? 'Выбрано' : 'Применить'}
                        {!isSelected && <ArrowRight className="w-3 h-3" />}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
