import React, { useMemo, useState } from 'react';
import { Copy, Check, Download, FileJson, Terminal } from 'lucide-react';
import type { AdfoxPlacementConfig, CreativeItem } from '../types/banner';
import {
  generateAdfoxApiUploadScript,
  generateAdfoxEmbedCode,
  generateBatchConfigJson,
} from '../lib/html5Compiler';

interface IntegrationHubViewProps {
  activeItem: CreativeItem | null;
  allItems: CreativeItem[];
  placement: AdfoxPlacementConfig;
  onUpdatePlacement: (patch: Partial<AdfoxPlacementConfig>) => void;
}

export const IntegrationHubView: React.FC<IntegrationHubViewProps> = ({
  activeItem,
  allItems,
  placement,
  onUpdatePlacement,
}) => {
  const [copiedEmbed, setCopiedEmbed] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  const embedCode = useMemo(() => generateAdfoxEmbedCode(placement), [placement]);
  const apiScript = useMemo(
    () => generateAdfoxApiUploadScript(placement, activeItem),
    [placement, activeItem]
  );
  const pipelineJson = useMemo(() => generateBatchConfigJson(allItems), [allItems]);

  const copyText = async (text: string, setter: (v: boolean) => void) => {
    await navigator.clipboard.writeText(text);
    setter(true);
    setTimeout(() => setter(false), 1800);
  };

  const downloadTextFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-6 space-y-6">
      <div className="pb-5 border-b border-slate-200">
        <h1 className="text-xl font-bold text-slate-900">Интеграция с Adfox и автоматизация</h1>
        <p className="text-xs text-slate-500 mt-1.5 max-w-3xl leading-relaxed">
          Генерация кода вставки Adfox на сайт, скрипт автозагрузки ZIP-архивов через Adfox
          Management API v1 и экспорт JSON-манифеста для CI/CD-пайплайнов агентства.
        </p>
      </div>

      {/* Section 1: Adfox Site Placement Code */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">1. Параметры площадки Adfox</h2>
            <p className="text-xs text-slate-500 mt-1">
              Скопируйте значения <span className="font-mono">ownerId</span>,{' '}
              <span className="font-mono">p1</span> и <span className="font-mono">p2</span> из
              раздела «Код вставки» в кабинете Adfox.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-slate-600 mb-1">ownerId</label>
              <input
                type="text"
                value={placement.ownerId}
                onChange={(e) => onUpdatePlacement({ ownerId: e.target.value })}
                className="w-full px-3 py-1.5 font-mono border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">containerId</label>
              <input
                type="text"
                value={placement.containerId}
                onChange={(e) => onUpdatePlacement({ containerId: e.target.value })}
                className="w-full px-3 py-1.5 font-mono border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Параметр p1</label>
              <input
                type="text"
                value={placement.p1}
                onChange={(e) => onUpdatePlacement({ p1: e.target.value })}
                className="w-full px-3 py-1.5 font-mono border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Параметр p2</label>
              <input
                type="text"
                value={placement.p2}
                onChange={(e) => onUpdatePlacement({ p2: e.target.value })}
                className="w-full px-3 py-1.5 font-mono border border-slate-300 rounded-md"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={placement.adaptive}
              onChange={(e) => onUpdatePlacement({ adaptive: e.target.checked })}
              className="accent-slate-900"
            />
            <span>Адаптивный вызов (createAdaptive: desktop / tablet / phone)</span>
          </label>
        </div>

        <div className="lg:col-span-7 bg-slate-950 border border-slate-800 rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800 text-xs">
            <span className="font-mono text-slate-300">Код вставки Adfox (HTML / JS)</span>
            <button
              type="button"
              onClick={() => copyText(embedCode, setCopiedEmbed)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 transition-colors"
            >
              {copiedEmbed ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedEmbed ? 'Скопировано' : 'Копировать'}
            </button>
          </div>
          <pre className="p-4 text-xs font-mono leading-relaxed text-slate-200 overflow-x-auto">
            <code>{embedCode}</code>
          </pre>
        </div>
      </div>

      {/* Section 2: Adfox API Automated Upload Script */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              2. Автозагрузка в кампанию через Adfox API
            </h2>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Сформируйте готовый Node.js CLI-скрипт для автоматической отправки ZIP-архива в
              кампанию Adfox с кликовой ссылкой и токеном <span className="font-mono">erid</span>.
              API-ключ передаётся локально через переменную среды{' '}
              <span className="font-mono">ADFOX_API_TOKEN</span>.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div>
              <label className="block text-slate-600 mb-1">campaignID</label>
              <input
                type="text"
                value={placement.campaignId}
                onChange={(e) => onUpdatePlacement({ campaignId: e.target.value })}
                className="w-full px-2.5 py-1.5 font-mono border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">bannerTypeID</label>
              <input
                type="text"
                value={placement.bannerTypeId}
                onChange={(e) => onUpdatePlacement({ bannerTypeId: e.target.value })}
                className="w-full px-2.5 py-1.5 font-mono border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">templateID</label>
              <input
                type="text"
                value={placement.templateId}
                onChange={(e) => onUpdatePlacement({ templateId: e.target.value })}
                className="w-full px-2.5 py-1.5 font-mono border border-slate-300 rounded-md"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => downloadTextFile(apiScript, 'adfox-upload.mjs', 'text/javascript')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Скачать adfox-upload.mjs
            </button>
            <button
              type="button"
              onClick={() =>
                downloadTextFile(pipelineJson, 'adfoxkit-pipeline.json', 'application/json')
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors"
            >
              <FileJson className="w-3.5 h-3.5" />
              Скачать pipeline.json
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 bg-slate-950 border border-slate-800 rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800 text-xs">
            <span className="inline-flex items-center gap-2 font-mono text-slate-300">
              <Terminal className="w-3.5 h-3.5 text-slate-400" />
              adfox-upload.mjs (Node 18+)
            </span>
            <button
              type="button"
              onClick={() => copyText(apiScript, setCopiedScript)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 transition-colors"
            >
              {copiedScript ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedScript ? 'Скопировано' : 'Копировать'}
            </button>
          </div>
          <pre className="p-4 text-xs font-mono leading-relaxed text-slate-200 overflow-x-auto max-h-[340px]">
            <code>{apiScript}</code>
          </pre>
        </div>
      </div>

      {/* Section 3: Pipeline JSON Manifest */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              3. Спецификация текущей партии (adfoxkit-pipeline.json)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Содержит параметры всех {allItems.length} креативов, UTM-метки, лимиты веса и токены
              ЕРИР.
            </p>
          </div>
          <button
            type="button"
            onClick={() => copyText(pipelineJson, setCopiedJson)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors"
          >
            {copiedJson ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedJson ? 'Скопировано' : 'Копировать JSON'}
          </button>
        </div>
        <pre className="p-4 text-xs font-mono leading-relaxed text-slate-800 bg-slate-50 overflow-x-auto max-h-[260px]">
          <code>{pipelineJson}</code>
        </pre>
      </div>
    </div>
  );
};
