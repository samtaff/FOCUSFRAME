import React, { useRef, useState, useEffect } from 'react';
import {
  RotateCcw,
  ChevronDown,
  Upload,
  Download,
  FolderDown,
  Copy,
  Check,
  Plus,
  Trash2,
  Target,
  Droplet,
  Circle,
  Eye,
  EyeOff,
  Square,
  Scaling,
  ArrowRight,
  Magnet,
  Maximize2,
  RectangleHorizontal,
  RectangleVertical,
} from 'lucide-react';
import {
  FrameSettings,
  BlurStyle,
  ArrowAnnotation,
  FocusRect,
  ControlSectionKey,
} from '../types';
import { PreciseNumberInput } from './PreciseNumberInput';

interface ControlPanelProps {
  settings: FrameSettings;
  screenDimensions?: { width: number; height: number };
  screenshotSrc?: string;
  onUpdateSettings: (settings: Partial<FrameSettings>) => void;
  onUpdateFocus: (focus: Partial<FocusRect>, targetIndex?: number) => void;
  onSelectActiveFocus?: (index: number) => void;
  onAddFocusZone?: () => void;
  onAddBlurZone?: () => void;
  onRemoveFocusZone?: (index: number) => void;
  onDuplicateFocusZone?: (index: number) => void;
  arrows?: ArrowAnnotation[];
  activeArrowIndex?: number;
  onAddArrow?: (presetAngle?: number) => void;
  onUpdateArrow?: (updates: Partial<ArrowAnnotation>, targetIndex?: number) => void;
  onSelectActiveArrow?: (index: number) => void;
  onRemoveArrow?: (index: number) => void;
  onDuplicateArrow?: (index: number) => void;
  onImportImage: (file: File) => void;
  onSelectSample: (sampleId: string) => void;
  onExport: (chooseDirectory?: boolean) => void;
  onPreviewExport?: () => void;
  showHandles?: boolean;
  onToggleShowHandles?: () => void;
  onCopyClipboard: () => void;
  onReset: () => void;
  isExporting: boolean;
  copiedSuccess: boolean;
  openSections?: Record<ControlSectionKey, boolean>;
  onToggleSection?: (sectionKey: ControlSectionKey) => void;
  sectionRevealRequest?: { key: ControlSectionKey; nonce: number } | null;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({
  settings,
  screenDimensions = { width: 204, height: 490 },
  onUpdateSettings,
  onUpdateFocus,
  onSelectActiveFocus,
  onAddFocusZone,
  onAddBlurZone,
  onRemoveFocusZone,
  onDuplicateFocusZone,
  arrows = [],
  activeArrowIndex = 0,
  onAddArrow,
  onUpdateArrow,
  onSelectActiveArrow,
  onRemoveArrow,
  onDuplicateArrow,
  onImportImage,
  onExport,
  onPreviewExport,
  showHandles = true,
  onToggleShowHandles,
  onCopyClipboard,
  onReset,
  isExporting,
  copiedSuccess,
  openSections: controlledOpenSections,
  onToggleSection,
  sectionRevealRequest,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<Partial<Record<ControlSectionKey, HTMLElement | null>>>({});
  const [unit, setUnit] = useState<'px' | '%'>('px');
  const [internalOpenSections, setInternalOpenSections] = useState<Record<ControlSectionKey, boolean>>({
    source: false,
    container: false,
    focus: false,
    arrows: false,
    export: false,
  });

  const openSections = controlledOpenSections ?? internalOpenSections;

  useEffect(() => {
    if (!sectionRevealRequest) return;
    const { key } = sectionRevealRequest;
    const rafId = requestAnimationFrame(() => {
      const container = scrollContainerRef.current;
      const target = sectionRefs.current[key];
      if (!container || !target) return;

      const containerRect = container.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      const visibleHeight =
        Math.min(targetRect.bottom, containerRect.bottom) - Math.max(targetRect.top, containerRect.top);
      const isComfortablyVisible =
        targetRect.top >= containerRect.top - 8 &&
        targetRect.top <= containerRect.bottom - 140 &&
        visibleHeight >= Math.min(targetRect.height, 220);

      if (!isComfortablyVisible) {
        const relativeTop = targetRect.top - containerRect.top + container.scrollTop;
        container.scrollTo({
          top: Math.max(0, relativeTop - 12),
          behavior: 'smooth',
        });
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, [sectionRevealRequest]);

  const allFocuses = settings.focuses && settings.focuses.length > 0 ? settings.focuses : [settings.focus];
  const currentActiveFocusIndex = Math.max(0, Math.min(allFocuses.length - 1, settings.activeFocusIndex ?? 0));
  const focus = allFocuses[currentActiveFocusIndex] || settings.focus;

  const currentArrowIndex = Math.max(0, Math.min((arrows.length || 1) - 1, activeArrowIndex ?? 0));
  const activeArrow = arrows[currentArrowIndex] || null;

  const updateActiveFocus = (updates: Partial<FocusRect>) => {
    onUpdateFocus(updates, currentActiveFocusIndex);
  };

  const updateActiveArrow = (updates: Partial<ArrowAnnotation>) => {
    onUpdateArrow?.(updates, currentArrowIndex);
  };

  const toggleSection = (sectionKey: ControlSectionKey) => {
    if (onToggleSection) {
      onToggleSection(sectionKey);
      return;
    }
    setInternalOpenSections((prev) => ({
      ...prev,
      [sectionKey]: !prev[sectionKey],
    }));
  };

  const screenW = screenDimensions.width || 204;
  const screenH = screenDimensions.height || 490;

  // Convert percentage state to pixels for display (supports decimals e.g. 20.5)
  const focusXPx = Math.round(((focus.x / 100) * screenW) * 10) / 10;
  const focusYPx = Math.round(((focus.y / 100) * screenH) * 10) / 10;
  const focusWPx = Math.round(((focus.width / 100) * screenW) * 10) / 10;
  const focusHPx = Math.round(((focus.height / 100) * screenH) * 10) / 10;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      onImportImage(e.target.files[0]);
    }
  };

  return (
    <div
      id="control-panel"
      className="w-full macos-window overflow-hidden flex flex-col"
    >
      {/* Panel Header (macOS Smoked Frosted Glass) */}
      <div className="p-4 px-5 macos-panel-header flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-2.5 h-2.5 rounded-full bg-blue-600 shadow-[0_0_8px_rgba(37,99,235,0.6)]" />
          <div>
            <h2 className="text-base font-bold tracking-tight text-slate-900 leading-tight">
              Paramètres du studio
            </h2>
            <p className="text-[11px] text-slate-500 font-medium">
              Configuration et précision
            </p>
          </div>
        </div>

        <button
          id="btn-reset-settings"
          type="button"
          onClick={onReset}
          aria-label="Tout réinitialiser"
          className="macos-btn-white px-3 py-1.5 text-xs text-slate-700 hover:text-rose-600 flex items-center gap-1.5 font-medium cursor-pointer"
          title="Tout réinitialiser (capture, zones, flèches, repères, vue et réglages)"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Tout réinitialiser</span>
        </button>
      </div>

      <div ref={scrollContainerRef} className="p-5 space-y-6 overflow-y-auto max-h-[calc(100vh-160px)] bg-white/30">
        {/* ================= SECTION 1: SOURCE ASSETS / IMPORT ================= */}
        <section
          ref={(el) => {
            sectionRefs.current.source = el;
          }}
          className="space-y-3"
        >
          <button
            type="button"
            onClick={() => toggleSection('source')}
            className="w-full flex items-center justify-between text-left group cursor-pointer select-none"
            aria-expanded={openSections.source}
          >
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 group-hover:text-blue-600 transition-colors">
              1. Capture source
            </h3>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 group-hover:text-blue-600 transition-transform duration-200 ${
                openSections.source ? 'rotate-0' : '-rotate-90'
              }`}
            />
          </button>

          {openSections.source && (
            <div className="grid grid-cols-1 gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.svg"
                className="hidden"
                onChange={handleFileChange}
                id="file-upload-input"
              />
              <button
                id="btn-upload-screenshot"
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="macos-btn-white w-full flex items-center justify-center gap-2.5 py-3 px-4 text-sm font-semibold text-slate-800 hover:text-blue-700 cursor-pointer"
              >
                <Upload className="w-4 h-4 text-blue-600" />
                <span>Importer Screenshot</span>
              </button>
            </div>
          )}
        </section>

        {/* ================= SECTION 2: CADRE & FOND ================= */}
        <section
          ref={(el) => {
            sectionRefs.current.container = el;
          }}
          className="pt-4 border-t border-slate-200/70 space-y-4"
        >
          <button
            type="button"
            onClick={() => toggleSection('container')}
            className="w-full flex items-center justify-between text-left group cursor-pointer select-none"
            aria-expanded={openSections.container}
          >
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 group-hover:text-blue-600 transition-colors">
                2. Style du conteneur
              </h3>
              {!openSections.container && (
                <span className="text-[10px] font-medium text-slate-500 bg-white/70 px-1.5 py-0.5 rounded border border-slate-200/80">
                  Fermé
                </span>
              )}
            </div>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 group-hover:text-blue-600 transition-transform duration-200 ${
                openSections.container ? 'rotate-0' : '-rotate-90'
              }`}
            />
          </button>

          {openSections.container && (
            <div className="space-y-4">
              {/* Type de fond : Toujours Transparent */}
              <div className="flex items-center justify-between p-3 macos-card text-xs">
                <span className="text-slate-700 font-medium flex items-center gap-1.5">
                  <Square className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Remplissage de fond</span>
                </span>
                <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50/90 px-2.5 py-0.5 rounded-md border border-emerald-200/80">
                  Transparent (PNG)
                </span>
              </div>

              {/* Ombre portée personnalisée */}
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-800 block">Ombre portée</label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      id="btn-shadow-reset-default"
                      onClick={() =>
                        onUpdateSettings({
                          shadow: 'lg',
                          shadowSettings: {
                            enabled: true,
                            color: '#000000',
                            opacity: 0.50,
                            offsetX: 2,
                            offsetY: 3,
                            blur: 9,
                          },
                        })
                      }
                      className="text-[10px] text-blue-600 hover:text-blue-700 font-medium cursor-pointer underline"
                    >
                      Défaut (X: 2, Y: 3, Blur: 9, 50%)
                    </button>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        id="toggle-shadow-enabled"
                        type="checkbox"
                        checked={settings.shadowSettings ? settings.shadowSettings.enabled : settings.shadow !== 'none'}
                        onChange={(e) => {
                          const enabled = e.target.checked;
                          onUpdateSettings({
                            shadow: enabled ? 'lg' : 'none',
                            shadowSettings: {
                              ...(settings.shadowSettings || {
                                color: '#000000',
                                opacity: 0.50,
                                offsetX: 2,
                                offsetY: 3,
                                blur: 9,
                              }),
                              enabled,
                            },
                          });
                        }}
                        className="sr-only peer"
                      />
                      <div className="w-8 h-4 bg-slate-300/90 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-4 peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-600 shadow-inner"></div>
                    </label>
                  </div>
                </div>

                {(settings.shadowSettings ? settings.shadowSettings.enabled : settings.shadow !== 'none') && (
                  <div className="space-y-2.5 p-3.5 macos-card text-xs">
                    <div className="grid grid-cols-2 gap-2.5">
                      {/* Couleur & Opacité */}
                      <div className="space-y-1">
                        <span className="text-[11px] text-slate-600 font-medium">Couleur</span>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="color"
                            value={settings.shadowSettings?.color || '#000000'}
                            onChange={(e) =>
                              onUpdateSettings({
                                shadowSettings: {
                                  ...(settings.shadowSettings || {
                                    enabled: true,
                                    opacity: 0.50,
                                    offsetX: 2,
                                    offsetY: 3,
                                    blur: 9,
                                  }),
                                  color: e.target.value,
                                },
                              })
                            }
                            className="w-7 h-7 rounded-md border border-slate-200 cursor-pointer p-0.5 bg-white shadow-2xs"
                          />
                          <span className="font-mono tabular-nums text-[11px] text-slate-700 uppercase">
                            {settings.shadowSettings?.color || '#000000'}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between items-center text-[11px]">
                          <span className="text-slate-600 font-medium">Opacité</span>
                          <div className="flex items-center gap-0.5">
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="1"
                              value={Math.round((settings.shadowSettings?.opacity ?? 0.50) * 100)}
                              onChange={(e) => {
                                const val = Math.min(100, Math.max(0, Number(e.target.value) || 0)) / 100;
                                onUpdateSettings({
                                  shadowSettings: {
                                    ...(settings.shadowSettings || {
                                      enabled: true,
                                      color: '#000000',
                                      offsetX: 2,
                                      offsetY: 3,
                                      blur: 9,
                                    }),
                                    opacity: val,
                                  },
                                });
                              }}
                              className="w-12 h-5 text-center font-mono tabular-nums text-[11px] macos-input text-slate-800"
                            />
                            <span className="text-slate-400 font-mono tabular-nums text-[10px]">%</span>
                          </div>
                        </div>
                        <input
                          type="range"
                          min="0"
                          max="1"
                          step="0.01"
                          value={settings.shadowSettings?.opacity ?? 0.50}
                          onChange={(e) =>
                            onUpdateSettings({
                              shadowSettings: {
                                ...(settings.shadowSettings || {
                                  enabled: true,
                                  color: '#000000',
                                  offsetX: 2,
                                  offsetY: 3,
                                  blur: 9,
                                }),
                                opacity: Number(e.target.value),
                              },
                            })
                          }
                          className="macos-slider accent-blue-600"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-1">
                      {/* Décalage X */}
                      <div className="space-y-1">
                        <div className="flex justify-between items-center text-[10px] text-slate-500">
                          <span>Cote X</span>
                          <input
                            type="number"
                            min="-50"
                            max="50"
                            step="1"
                            value={settings.shadowSettings?.offsetX ?? 2}
                            onChange={(e) =>
                              onUpdateSettings({
                                shadowSettings: {
                                  ...(settings.shadowSettings || {
                                    enabled: true,
                                    color: '#000000',
                                    opacity: 0.50,
                                    offsetY: 3,
                                    blur: 9,
                                  }),
                                  offsetX: Number(e.target.value),
                                },
                              })
                            }
                            className="w-10 h-5 text-center font-mono tabular-nums text-[10.5px] macos-input text-slate-800"
                          />
                        </div>
                        <input
                          type="range"
                          min="-20"
                          max="30"
                          step="1"
                          value={settings.shadowSettings?.offsetX ?? 2}
                          onChange={(e) =>
                            onUpdateSettings({
                              shadowSettings: {
                                ...(settings.shadowSettings || {
                                  enabled: true,
                                  color: '#000000',
                                  opacity: 0.50,
                                  offsetY: 3,
                                  blur: 9,
                                }),
                                offsetX: Number(e.target.value),
                              },
                            })
                          }
                          className="macos-slider accent-blue-600"
                        />
                      </div>

                      {/* Décalage Y */}
                      <div className="space-y-1">
                        <div className="flex justify-between items-center text-[10px] text-slate-500">
                          <span>Cote Y</span>
                          <input
                            type="number"
                            min="-50"
                            max="50"
                            step="1"
                            value={settings.shadowSettings?.offsetY ?? 3}
                            onChange={(e) =>
                              onUpdateSettings({
                                shadowSettings: {
                                  ...(settings.shadowSettings || {
                                    enabled: true,
                                    color: '#000000',
                                    opacity: 0.50,
                                    offsetX: 2,
                                    blur: 9,
                                  }),
                                  offsetY: Number(e.target.value),
                                },
                              })
                            }
                            className="w-10 h-5 text-center font-mono tabular-nums text-[10.5px] macos-input text-slate-800"
                          />
                        </div>
                        <input
                          type="range"
                          min="-20"
                          max="30"
                          step="1"
                          value={settings.shadowSettings?.offsetY ?? 3}
                          onChange={(e) =>
                            onUpdateSettings({
                              shadowSettings: {
                                ...(settings.shadowSettings || {
                                  enabled: true,
                                  color: '#000000',
                                  opacity: 0.50,
                                  offsetX: 2,
                                  blur: 9,
                                }),
                                offsetY: Number(e.target.value),
                              },
                            })
                          }
                          className="macos-slider accent-blue-600"
                        />
                      </div>

                      {/* Atténuation (Blur) */}
                      <div className="space-y-1">
                        <div className="flex justify-between items-center text-[10px] text-slate-500">
                          <span>Atténuation</span>
                          <input
                            type="number"
                            min="0"
                            max="60"
                            step="1"
                            value={settings.shadowSettings?.blur ?? 9}
                            onChange={(e) =>
                              onUpdateSettings({
                                shadowSettings: {
                                  ...(settings.shadowSettings || {
                                    enabled: true,
                                    color: '#000000',
                                    opacity: 0.50,
                                    offsetX: 2,
                                    offsetY: 3,
                                  }),
                                  blur: Number(e.target.value),
                                },
                              })
                            }
                            className="w-10 h-5 text-center font-mono tabular-nums text-[10.5px] macos-input text-slate-800"
                          />
                        </div>
                        <input
                          type="range"
                          min="0"
                          max="40"
                          step="1"
                          value={settings.shadowSettings?.blur ?? 9}
                          onChange={(e) =>
                            onUpdateSettings({
                              shadowSettings: {
                                ...(settings.shadowSettings || {
                                  enabled: true,
                                  color: '#000000',
                                  opacity: 0.50,
                                  offsetX: 2,
                                  offsetY: 3,
                                }),
                                blur: Number(e.target.value),
                              },
                            })
                          }
                          className="macos-slider accent-blue-600"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Curseur: Coins arrondis de la capture (Image) */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center text-xs mb-1">
                  <span className="text-slate-700 font-medium">Coins arrondis de la capture (Image)</span>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min="0"
                      max="40"
                      step="1"
                      value={settings.screenshotRadius ?? 15}
                      onChange={(e) =>
                        onUpdateSettings({
                          screenshotRadius: Math.max(0, Math.min(40, Number(e.target.value) || 0)),
                        })
                      }
                      className="w-11 h-5 text-center font-mono tabular-nums text-[11px] macos-input text-slate-800"
                    />
                    <span className="text-slate-400 font-mono tabular-nums text-[10px]">px</span>
                  </div>
                </div>
                <input
                  id="slider-screenshot-radius"
                  type="range"
                  min="0"
                  max="40"
                  step="1"
                  value={settings.screenshotRadius ?? 15}
                  onChange={(e) => onUpdateSettings({ screenshotRadius: Number(e.target.value) })}
                  className="macos-slider accent-blue-600"
                />
                {/* Quick Presets for Screenshot Radius */}
                <div className="flex items-center gap-1 pt-0.5 flex-wrap">
                  {[
                    { label: '0px (Droit)', val: 0 },
                    { label: '8px (Doux)', val: 8 },
                    { label: '15px (Défaut)', val: 15 },
                    { label: '24px (Mobile)', val: 24 },
                  ].map((p) => (
                    <button
                      key={p.val}
                      type="button"
                      onClick={() => onUpdateSettings({ screenshotRadius: p.val })}
                      className={`px-1.5 py-0.5 text-[10px] font-mono tabular-nums rounded border transition-colors cursor-pointer ${
                        (settings.screenshotRadius ?? 15) === p.val
                          ? 'bg-blue-600 text-white border-blue-600 font-bold shadow-2xs'
                          : 'bg-white/65 hover:bg-white text-slate-600 border-slate-200/80'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Curseur: Border-radius du conteneur */}
              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-700 font-medium">Border Radius (Conteneur externe)</span>
                  <span className="text-blue-600 font-mono tabular-nums font-semibold text-[11px]">{settings.borderRadius}px</span>
                </div>
                <input
                  id="slider-container-radius"
                  type="range"
                  min="0"
                  max="40"
                  step="1"
                  value={settings.borderRadius}
                  onChange={(e) => onUpdateSettings({ borderRadius: Number(e.target.value) })}
                  className="macos-slider accent-blue-600"
                />
              </div>

              {/* Marge / Padding du plan de travail */}
              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between items-center text-xs mb-1">
                  <span className="text-slate-700 font-medium">Marge du plan de travail</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      id="input-frame-padding"
                      type="number"
                      min="0"
                      max="50"
                      value={settings.padding}
                      onChange={(e) =>
                        onUpdateSettings({
                          padding: Math.max(0, Math.min(50, Number(e.target.value) || 0)),
                        })
                      }
                      className="w-11 h-5 text-center font-mono tabular-nums text-[11px] macos-input text-slate-800"
                    />
                    <span className="text-slate-400 font-mono tabular-nums text-[10px]">px</span>
                  </div>
                </div>
                <input
                  id="slider-frame-padding"
                  type="range"
                  min="0"
                  max="50"
                  step="1"
                  value={settings.padding}
                  onChange={(e) => onUpdateSettings({ padding: Number(e.target.value) })}
                  className="macos-slider accent-blue-600"
                />
                {/* Quick Presets for Frame Padding */}
                <div className="flex items-center gap-1 pt-0.5 flex-wrap">
                  {[
                    { label: '0px (Direct)', val: 0 },
                    { label: '8px', val: 8 },
                    { label: '12px', val: 12 },
                    { label: '20px', val: 20 },
                  ].map((p) => (
                    <button
                      key={p.val}
                      type="button"
                      onClick={() => onUpdateSettings({ padding: p.val })}
                      className={`px-1.5 py-0.5 text-[10px] font-mono tabular-nums rounded border transition-colors cursor-pointer ${
                        settings.padding === p.val
                          ? 'bg-blue-600 text-white border-blue-600 font-bold shadow-2xs'
                          : 'bg-white/65 hover:bg-white text-slate-600 border-slate-200/80'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Style d'atténuation (Sombre vs Clair) */}
              <div className="space-y-1.5 pt-2">
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-700 font-medium">Style d'atténuation du fond</span>
                  <span className="text-slate-500 text-[11px]">
                    {settings.dimmingType === 'light' ? 'Blanc / Clair' : 'Noir / Sombre'}
                  </span>
                </div>
                <div className="macos-segmented w-full p-1 grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    id="btn-dimming-dark"
                    onClick={() => onUpdateSettings({ dimmingType: 'dark' })}
                    className={`macos-segmented-item py-1.5 px-2.5 text-xs font-medium cursor-pointer flex items-center justify-center gap-1.5 ${
                      settings.dimmingType !== 'light'
                        ? 'macos-segmented-item-active text-slate-900 font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-900 inline-block" />
                    <span>Sombre</span>
                  </button>

                  <button
                    type="button"
                    id="btn-dimming-light"
                    onClick={() => onUpdateSettings({ dimmingType: 'light' })}
                    className={`macos-segmented-item py-1.5 px-2.5 text-xs font-medium cursor-pointer flex items-center justify-center gap-1.5 ${
                      settings.dimmingType === 'light'
                        ? 'macos-segmented-item-active text-slate-900 font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-white border border-slate-300 inline-block" />
                    <span>Clair (Blanc)</span>
                  </button>
                </div>
              </div>

              {/* Curseur: Opacité globale du screenshot */}
              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-700 font-medium">Opacité de l'arrière-plan</span>
                  <span className="text-blue-600 font-mono tabular-nums font-semibold text-[11px]">
                    {Math.round(settings.screenshotOpacity * 100)}%
                  </span>
                </div>
                <input
                  id="slider-screenshot-opacity"
                  type="range"
                  min="0.05"
                  max="1.0"
                  step="0.05"
                  value={settings.screenshotOpacity}
                  onChange={(e) => onUpdateSettings({ screenshotOpacity: Number(e.target.value) })}
                  className="macos-slider accent-blue-600"
                />
              </div>

              {/* Curseur: Flou d'arrière-plan du screenshot (Background Blur) */}
              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-700 font-medium flex items-center gap-1.5">
                    <Droplet className="w-3.5 h-3.5 text-sky-600" />
                    <span>Flou de l'arrière-plan</span>
                  </span>
                  <span className="text-sky-600 font-mono font-semibold text-[11px]">
                    {settings.backgroundBlur ? `${settings.backgroundBlur}px` : 'Désactivé (0px)'}
                  </span>
                </div>
                <input
                  id="slider-background-blur"
                  type="range"
                  min="0"
                  max="20"
                  step="1"
                  value={settings.backgroundBlur || 0}
                  onChange={(e) => onUpdateSettings({ backgroundBlur: Number(e.target.value) })}
                  className="macos-slider accent-sky-600"
                />
                <div className="flex gap-1.5 pt-0.5 flex-wrap">
                  {[
                    { label: '0px (Net)', val: 0 },
                    { label: '4px (Léger)', val: 4 },
                    { label: '8px (Moyen)', val: 8 },
                    { label: '14px (Intense)', val: 14 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => onUpdateSettings({ backgroundBlur: preset.val })}
                      className={`text-[10px] px-2.5 py-1 rounded-md border transition-all cursor-pointer ${
                        (settings.backgroundBlur || 0) === preset.val
                          ? 'bg-sky-600 text-white border-sky-600 font-semibold shadow-2xs'
                          : 'bg-white/65 text-slate-600 border-slate-200/80 hover:bg-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Arrondi du screenshot intérieur */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-700 font-medium">Rayon des coins du screenshot</span>
                  <span className="text-blue-600 font-mono tabular-nums font-semibold text-[11px]">
                    {settings.screenshotRadius}px
                  </span>
                </div>
                <input
                  id="slider-screenshot-radius-secondary"
                  type="range"
                  min="0"
                  max="32"
                  step="1"
                  value={settings.screenshotRadius}
                  onChange={(e) => onUpdateSettings({ screenshotRadius: Number(e.target.value) })}
                  className="macos-slider accent-blue-600"
                />
                <div className="flex gap-1.5 pt-0.5 flex-wrap">
                  {[
                    { label: '0px', val: 0 },
                    { label: '8px', val: 8 },
                    { label: '15px (Défaut)', val: 15 },
                    { label: '24px', val: 24 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => onUpdateSettings({ screenshotRadius: preset.val })}
                      className={`text-[10px] px-2.5 py-1 rounded-md border transition-all cursor-pointer ${
                        settings.screenshotRadius === preset.val
                          ? 'bg-blue-600 text-white border-blue-600 font-semibold shadow-2xs'
                          : 'bg-white/65 text-slate-600 border-slate-200/80 hover:bg-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* ================= SECTION 3: FOCUS ZONE ================= */}
        <section
          ref={(el) => {
            sectionRefs.current.focus = el;
          }}
          className="pt-4 border-t border-slate-200/70 space-y-4"
        >
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => toggleSection('focus')}
              className="flex items-center gap-2 text-left group cursor-pointer select-none"
              aria-expanded={openSections.focus}
            >
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 group-hover:text-blue-600 transition-colors">
                3. Zone de focus (100% opacité)
              </h3>
              <span className="px-2 py-0.5 rounded-md bg-blue-50/90 border border-blue-200/80 text-blue-700 text-[10px] font-mono font-semibold">
                {unit.toUpperCase()}
              </span>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 group-hover:text-blue-600 transition-transform duration-200 ${
                  openSections.focus ? 'rotate-0' : '-rotate-90'
                }`}
              />
            </button>

            {/* macOS Focus Switch */}
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                id="toggle-focus-enabled"
                type="checkbox"
                checked={focus.enabled}
                onChange={(e) => onUpdateFocus({ enabled: e.target.checked })}
                className="sr-only peer"
              />
              <div className="w-8 h-4 bg-slate-300/90 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-4 peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-600 shadow-inner"></div>
            </label>
          </div>

          {openSections.focus && (
            <>
              {focus.enabled ? (
                <div className="space-y-4 macos-card p-4">
                  {/* Multi-Zone Focus Header & Selector */}
                  <div className="flex flex-col gap-2 macos-card-white p-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                          Zones actives ({allFocuses.length})
                        </span>
                        {onToggleShowHandles && (
                          <button
                            type="button"
                            id="btn-toggle-all-handles-header"
                            onClick={onToggleShowHandles}
                            aria-label={showHandles ? 'Masquer les poignées' : 'Afficher les poignées'}
                            title={showHandles ? 'Masquer toutes les poignées sur la scène' : 'Afficher les poignées sur la scène'}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-medium flex items-center gap-1 border transition-all cursor-pointer ${
                              showHandles
                                ? 'bg-emerald-50/90 text-emerald-700 border-emerald-200/80 hover:bg-emerald-100/80'
                                : 'bg-amber-50/90 text-amber-700 border-amber-200/80 hover:bg-amber-100/80'
                            }`}
                          >
                            <Maximize2 className="w-3 h-3" />
                            <span>{showHandles ? 'Poignées' : 'Masquées'}</span>
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {onAddFocusZone && (
                          <button
                            type="button"
                            id="btn-add-new-zone"
                            onClick={onAddFocusZone}
                            aria-label="Ajouter une zone focus"
                            className="px-2 py-0.5 text-[10.5px] font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-md flex items-center gap-1 transition-all cursor-pointer shadow-2xs active:scale-95"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Focus</span>
                          </button>
                        )}
                        {onAddBlurZone && (
                          <button
                            type="button"
                            id="btn-add-blur-zone"
                            onClick={() => onAddBlurZone()}
                            aria-label="Ajouter une zone flou"
                            className="px-2 py-0.5 text-[10.5px] font-semibold bg-sky-50/90 hover:bg-sky-100 text-sky-700 border border-sky-200/80 rounded-md flex items-center gap-1 transition-all cursor-pointer active:scale-95"
                          >
                            <Droplet className="w-3 h-3 text-sky-600" />
                            <span>Flou</span>
                          </button>
                        )}
                        {allFocuses.length > 1 && onDuplicateFocusZone && (
                          <button
                            type="button"
                            id="btn-dup-zone"
                            onClick={() => onDuplicateFocusZone(currentActiveFocusIndex)}
                            aria-label="Dupliquer la zone active"
                            title="Dupliquer la zone active"
                            className="px-1.5 py-0.5 text-[10px] text-slate-600 hover:text-blue-600 bg-white/70 hover:bg-white border border-slate-200/70 rounded-md flex items-center gap-1 transition-all cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        )}
                        {(allFocuses.length > 1 || focus.enabled) && onRemoveFocusZone && (
                          <button
                            type="button"
                            id="btn-del-zone"
                            onClick={() => onRemoveFocusZone(currentActiveFocusIndex)}
                            aria-label="Supprimer la zone active"
                            title="Supprimer la zone active"
                            className="p-1 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-all cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Zone switcher tabs */}
                    <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                      {allFocuses.map((f, idx) => (
                        <button
                          key={f.id || `zone-tab-${idx}`}
                          type="button"
                          onClick={() => onSelectActiveFocus?.(idx)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
                            idx === currentActiveFocusIndex
                              ? f.mode === 'blur'
                                ? 'bg-sky-600 text-white shadow-xs'
                                : 'bg-blue-600 text-white shadow-xs'
                              : 'bg-white/65 text-slate-600 hover:bg-white border border-slate-200/60'
                          }`}
                        >
                          {f.mode === 'blur' ? <Droplet className="w-3 h-3" /> : <Target className="w-3 h-3" />}
                          <span>{f.name || `Zone ${idx + 1}`}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Mode Selector for Active Zone (Focus vs Flou) */}
                  <div className="space-y-1.5 macos-card-white p-2.5">
                    <div className="flex justify-between items-center text-[11px] text-slate-600">
                      <span className="font-semibold">Type d'effet de la zone</span>
                      <span className={`font-semibold ${focus.mode === 'blur' ? 'text-sky-600' : 'text-blue-600'}`}>
                        {focus.mode === 'blur' ? 'Floutage / Censure' : 'Mise en valeur (Focus)'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                      {/* Focus Mode Button */}
                      <button
                        type="button"
                        id="zone-mode-focus"
                        onClick={() => {
                          updateActiveFocus({
                            mode: 'focus',
                            name: focus.name?.replace('Zone Flou', 'Zone Focus') || 'Zone Focus',
                            showBorder: true,
                            borderColor: '#cc0000',
                          });
                          if (settings.screenshotOpacity === 1.0) {
                            onUpdateSettings({ screenshotOpacity: 0.35 });
                          }
                        }}
                        className={`py-2 px-2.5 rounded-lg border text-xs cursor-pointer transition-all flex items-center justify-center gap-2 ${
                          focus.mode !== 'blur'
                            ? 'bg-blue-600 text-white border-blue-600 font-medium shadow-xs'
                            : 'bg-white/70 text-slate-700 border-slate-200/80 hover:bg-white'
                        }`}
                      >
                        <Target className="w-4 h-4 shrink-0" />
                        <div className="text-left">
                          <div className="text-xs font-semibold">Mode Focus</div>
                          <div className={`text-[10px] ${focus.mode !== 'blur' ? 'text-blue-100' : 'text-slate-500'}`}>
                            Mise en valeur nette
                          </div>
                        </div>
                      </button>

                      {/* Blur Mode Button */}
                      <button
                        type="button"
                        id="zone-mode-blur"
                        onClick={() => {
                          updateActiveFocus({
                            mode: 'blur',
                            blurAmount: focus.blurAmount || 10,
                            blurOpacity: focus.blurOpacity ?? 1.0,
                            blurStyle: focus.blurStyle || 'gaussian',
                            blurLayerOrder: focus.blurLayerOrder || 'above',
                            name: focus.name?.replace('Zone Focus', 'Zone Flou') || 'Zone Flou',
                            showBorder: false,
                            borderColor: '#0284c7',
                          });
                        }}
                        className={`py-2 px-2.5 rounded-lg border text-xs cursor-pointer transition-all flex items-center justify-center gap-2 ${
                          focus.mode === 'blur'
                            ? 'bg-sky-600 text-white border-sky-600 font-medium shadow-xs'
                            : 'bg-white/70 text-slate-700 border-slate-200/80 hover:bg-white'
                        }`}
                      >
                        <Droplet className="w-4 h-4 shrink-0" />
                        <div className="text-left">
                          <div className="text-xs font-semibold">Mode Flou</div>
                          <div className={`text-[10px] ${focus.mode === 'blur' ? 'text-sky-100' : 'text-slate-500'}`}>
                            Censure & Floutage
                          </div>
                        </div>
                      </button>
                    </div>

                    {/* If Blur Mode is Active: Blur Settings & Presets */}
                    {focus.mode === 'blur' && (
                      <div className="mt-2.5 pt-2.5 border-t border-slate-200/70 space-y-2">
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-slate-700 font-medium flex items-center gap-1">
                            <Droplet className="w-3.5 h-3.5 text-sky-600" />
                            <span>Intensité du flou</span>
                          </span>
                          <span className="text-sky-600 font-mono font-semibold text-[11px]">
                            {focus.blurAmount ?? 10}px
                          </span>
                        </div>

                        <input
                          id="slider-zone-blur"
                          type="range"
                          min="2"
                          max="30"
                          step="1"
                          value={focus.blurAmount ?? 10}
                          onChange={(e) => updateActiveFocus({ blurAmount: Number(e.target.value) })}
                          className="macos-slider accent-sky-600"
                        />

                        {/* Quick Blur Presets */}
                        <div className="flex gap-1 pt-0.5">
                          {[
                            { label: 'Léger (4px)', val: 4 },
                            { label: 'Normal (8px)', val: 8 },
                            { label: 'Fort (14px)', val: 14 },
                            { label: 'Secret (24px)', val: 24 },
                          ].map((bPreset) => (
                            <button
                              key={bPreset.label}
                              type="button"
                              onClick={() => updateActiveFocus({ blurAmount: bPreset.val })}
                              className={`text-[10px] px-2 py-1 rounded-md border transition-all cursor-pointer flex-1 text-center ${
                                (focus.blurAmount ?? 10) === bPreset.val
                                  ? 'bg-sky-600 text-white border-sky-600 font-semibold shadow-2xs'
                                  : 'bg-white/70 text-slate-600 border-slate-200/80 hover:bg-white'
                              }`}
                            >
                              {bPreset.label}
                            </button>
                          ))}
                        </div>

                        {/* Style d'occultation */}
                        <div className="pt-1 space-y-1">
                          <span className="text-[12px] font-medium text-slate-600">
                            Style du flou :
                          </span>
                          <div className="grid grid-cols-3 gap-1">
                            {[
                              { id: 'gaussian', label: 'Gaussien' },
                              { id: 'frost', label: 'Dépoli' },
                              { id: 'dark', label: 'Sombre' },
                            ].map((st) => (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() => updateActiveFocus({ blurStyle: st.id as BlurStyle })}
                                className={`text-[10px] py-1 px-1 rounded-md border transition-all cursor-pointer text-center ${
                                  (focus.blurStyle || 'gaussian') === st.id
                                    ? 'bg-sky-600 text-white border-sky-600 font-semibold shadow-2xs'
                                    : 'bg-white/70 text-slate-600 border-slate-200/80 hover:bg-white'
                                }`}
                              >
                                {st.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Opacité de la zone de flou */}
                        <div className="pt-1.5 space-y-1.5">
                          <div className="flex justify-between items-center text-xs">
                            <span className="text-slate-700 font-medium">Opacité du flou</span>
                            <span className="text-sky-600 font-mono tabular-nums font-semibold text-[11px]">
                              {Math.round((focus.blurOpacity ?? 1) * 100)}%
                            </span>
                          </div>

                          <input
                            id="slider-zone-blur-opacity"
                            type="range"
                            min="0.05"
                            max="1"
                            step="0.05"
                            value={focus.blurOpacity ?? 1}
                            onChange={(e) => updateActiveFocus({ blurOpacity: Number(e.target.value) })}
                            className="macos-slider accent-sky-600"
                          />

                          {/* Opacity presets */}
                          <div className="flex gap-1 pt-0.5">
                            {[
                              { label: '25%', val: 0.25 },
                              { label: '50%', val: 0.5 },
                              { label: '75%', val: 0.75 },
                              { label: '100%', val: 1.0 },
                            ].map((opPreset) => (
                              <button
                                key={opPreset.label}
                                type="button"
                                onClick={() => updateActiveFocus({ blurOpacity: opPreset.val })}
                                className={`text-[10px] px-1.5 py-0.5 rounded-md border transition-all cursor-pointer flex-1 text-center ${
                                  Math.abs((focus.blurOpacity ?? 1) - opPreset.val) < 0.04
                                    ? 'bg-sky-600 text-white border-sky-600 font-semibold shadow-2xs'
                                    : 'bg-white/70 text-slate-600 border-slate-200/80 hover:bg-white'
                                }`}
                              >
                                {opPreset.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Superposition avec le focus et l'opacité d'arrière-plan */}
                        <div className="pt-1.5 space-y-1">
                          <div className="flex justify-between items-center text-[12px] text-slate-600">
                            <span className="font-medium">Position du calque :</span>
                            <span className="font-semibold text-sky-700 text-[11px]">
                              {focus.blurLayerOrder === 'below'
                                ? 'Sous le focus & opacité'
                                : focus.blurLayerOrder === 'below_dimming'
                                ? "Sous l'opacité"
                                : 'Au-dessus de tout'}
                            </span>
                          </div>
                          <div className="grid grid-cols-3 gap-1">
                            <button
                              type="button"
                              id="blur-layer-above"
                              onClick={() => updateActiveFocus({ blurLayerOrder: 'above' })}
                              className={`py-1.5 px-1.5 rounded-md border text-left transition-all cursor-pointer ${
                                !focus.blurLayerOrder || focus.blurLayerOrder === 'above'
                                  ? 'bg-sky-600 text-white border-sky-600 shadow-2xs'
                                  : 'bg-white/70 text-slate-700 border-slate-200/80 hover:bg-white'
                              }`}
                            >
                              <div className="text-[10.5px] font-semibold leading-tight">Au-dessus</div>
                              <div
                                className={`text-[9px] leading-tight mt-0.5 ${
                                  !focus.blurLayerOrder || focus.blurLayerOrder === 'above'
                                    ? 'text-sky-100'
                                    : 'text-slate-500'
                                }`}
                              >
                                Focus & opacité inclus
                              </div>
                            </button>
                            <button
                              type="button"
                              id="blur-layer-below-dimming"
                              onClick={() => updateActiveFocus({ blurLayerOrder: 'below_dimming' })}
                              className={`py-1.5 px-1.5 rounded-md border text-left transition-all cursor-pointer ${
                                focus.blurLayerOrder === 'below_dimming'
                                  ? 'bg-sky-600 text-white border-sky-600 shadow-2xs'
                                  : 'bg-white/70 text-slate-700 border-slate-200/80 hover:bg-white'
                              }`}
                            >
                              <div className="text-[10.5px] font-semibold leading-tight">Sous l'opacité</div>
                              <div
                                className={`text-[9px] leading-tight mt-0.5 ${
                                  focus.blurLayerOrder === 'below_dimming' ? 'text-sky-100' : 'text-slate-500'
                                }`}
                              >
                                Sous le voile de fond
                              </div>
                            </button>
                            <button
                              type="button"
                              id="blur-layer-below"
                              onClick={() => updateActiveFocus({ blurLayerOrder: 'below' })}
                              className={`py-1.5 px-1.5 rounded-md border text-left transition-all cursor-pointer ${
                                focus.blurLayerOrder === 'below'
                                  ? 'bg-sky-600 text-white border-sky-600 shadow-2xs'
                                  : 'bg-white/70 text-slate-700 border-slate-200/80 hover:bg-white'
                              }`}
                            >
                              <div className="text-[10.5px] font-semibold leading-tight">Sous le focus</div>
                              <div
                                className={`text-[9px] leading-tight mt-0.5 ${
                                  focus.blurLayerOrder === 'below' ? 'text-sky-100' : 'text-slate-500'
                                }`}
                              >
                                Focus net & sous voile
                              </div>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Unit Selector & Screen Dimensions info banner */}
                  <div className="flex items-center justify-between macos-card-white p-2 text-xs">
                    <div className="flex items-center gap-1.5 text-slate-700">
                      <span className="text-[11px] font-semibold text-slate-600">Unité :</span>
                      <div className="macos-segmented p-0.5 flex" role="group">
                        <button
                          type="button"
                          id="unit-toggle-px"
                          onClick={() => setUnit('px')}
                          className={`macos-segmented-item px-2.5 py-0.5 text-[11px] font-medium cursor-pointer ${
                            unit === 'px'
                              ? 'macos-segmented-item-active text-slate-900 font-semibold'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Pixels (px)
                        </button>
                        <button
                          type="button"
                          id="unit-toggle-pct"
                          onClick={() => setUnit('%')}
                          className={`macos-segmented-item px-2.5 py-0.5 text-[11px] font-medium cursor-pointer ${
                            unit === '%'
                              ? 'macos-segmented-item-active text-slate-900 font-semibold'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Pourcentage (%)
                        </button>
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-500 text-right font-mono">
                      Screen : <strong className="text-slate-800 font-semibold">{screenW}×{screenH} px</strong>
                    </div>
                  </div>

                  {/* Shape & Corner Angles Selector */}
                  {focus.mode === 'blur' ? (
                    <div className="space-y-3 macos-card-white p-2.5">
                      <div className="flex justify-between items-center text-[11px] text-slate-600">
                        <span className="font-semibold">Forme & Angles du flou</span>
                        <span className="text-sky-600 font-mono font-semibold text-[10.5px]">
                          {focus.shape === 'circle'
                            ? 'Rond (50%)'
                            : focus.shape === 'pill'
                            ? 'Pilule (Max)'
                            : focus.shape === 'rectangle' || (focus.radius ?? 8) === 0
                            ? 'Rectangle (0px)'
                            : `Arrondi (${focus.radius ?? 8}px)`}
                        </span>
                      </div>

                      {/* 4 Shape options for Blur Zone */}
                      <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                        {/* Rectangle (angles droits 0px) */}
                        <button
                          type="button"
                          id="blur-shape-btn-rectangle"
                          onClick={() => {
                            onUpdateFocus({
                              shape: 'rectangle',
                              radius: 0,
                            });
                          }}
                          className={`py-2 px-1 rounded-lg border text-[11px] cursor-pointer transition-all flex flex-col items-center justify-center gap-1 text-center ${
                            focus.shape === 'rectangle'
                              ? 'bg-sky-600 text-white border-sky-600 font-semibold shadow-xs'
                              : 'bg-white/70 text-slate-700 border-slate-200/80 hover:bg-white'
                          }`}
                        >
                          <Square className="w-4 h-4" />
                          <span className="leading-tight">Rectangle</span>
                        </button>

                        {/* Arrondi (coins arrondis réglables) */}
                        <button
                          type="button"
                          id="blur-shape-btn-rounded"
                          onClick={() => {
                            const nextRadius =
                              focus.radius && focus.radius > 0 && focus.radius < 999
                                ? focus.radius
                                : 8;
                            onUpdateFocus({
                              shape: 'rounded',
                              radius: nextRadius,
                            });
                          }}
                          className={`py-2 px-1 rounded-lg border text-[11px] cursor-pointer transition-all flex flex-col items-center justify-center gap-1 text-center ${
                            focus.shape === 'rounded' || !focus.shape
                              ? 'bg-sky-600 text-white border-sky-600 font-semibold shadow-xs'
                              : 'bg-white/70 text-slate-700 border-slate-200/80 hover:bg-white'
                          }`}
                        >
                          <svg
                            viewBox="0 0 24 24"
                            className="w-4 h-4"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={2}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <rect x="4" y="4" width="16" height="16" rx="4" />
                          </svg>
                          <span className="leading-tight">Arrondi</span>
                        </button>

                        {/* Pilule (bords semi-circulaires) */}
                        <button
                          type="button"
                          id="blur-shape-btn-pill"
                          onClick={() => {
                            onUpdateFocus({
                              shape: 'pill',
                              radius: 999,
                            });
                          }}
                          className={`py-2 px-1 rounded-lg border text-[11px] cursor-pointer transition-all flex flex-col items-center justify-center gap-1 text-center ${
                            focus.shape === 'pill'
                              ? 'bg-sky-600 text-white border-sky-600 font-semibold shadow-xs'
                              : 'bg-white/70 text-slate-700 border-slate-200/80 hover:bg-white'
                          }`}
                        >
                          <svg
                            viewBox="0 0 24 24"
                            className="w-4 h-4"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={2}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <rect x="3" y="8" width="18" height="8" rx="4" />
                          </svg>
                          <span className="leading-tight">Pilule</span>
                        </button>

                        {/* Rond / Cercle */}
                        <button
                          type="button"
                          id="blur-shape-btn-circle"
                          onClick={() => {
                            const targetSizePx = Math.max(
                              24,
                              Math.min(
                                Math.min(screenW, screenH),
                                Math.round(Math.min(focusWPx, focusHPx)) || 60
                              )
                            );
                            const circleSizeWPct = (targetSizePx / screenW) * 100;
                            const circleSizeHPct = (targetSizePx / screenH) * 100;
                            const currentCenterX = focus.x + focus.width / 2;
                            const currentCenterY = focus.y + focus.height / 2;
                            onUpdateFocus({
                              shape: 'circle',
                              width: Math.round(circleSizeWPct * 10) / 10,
                              height: Math.round(circleSizeHPct * 10) / 10,
                              x: Math.round((currentCenterX - circleSizeWPct / 2) * 10) / 10,
                              y: Math.round((currentCenterY - circleSizeHPct / 2) * 10) / 10,
                            });
                          }}
                          className={`py-2 px-1 rounded-lg border text-[11px] cursor-pointer transition-all flex flex-col items-center justify-center gap-1 text-center ${
                            focus.shape === 'circle'
                              ? 'bg-sky-600 text-white border-sky-600 font-semibold shadow-xs'
                              : 'bg-white/70 text-slate-700 border-slate-200/80 hover:bg-white'
                          }`}
                        >
                          <Circle className="w-4 h-4" />
                          <span className="leading-tight">Rond</span>
                        </button>
                      </div>

                      {/* Corner Angles (Arrondi des angles) */}
                      <div className="pt-2 border-t border-slate-200/70 space-y-1.5">
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-slate-700 font-medium">Arrondi des angles</span>
                          <span className="text-sky-600 font-mono tabular-nums font-semibold text-[11px]">
                            {focus.shape === 'circle'
                              ? '50% (Rond)'
                              : focus.shape === 'pill'
                              ? 'Max (Pilule)'
                              : `${focus.shape === 'rectangle' ? 0 : (focus.radius ?? 8)}px`}
                          </span>
                        </div>

                        <input
                          id="slider-blur-radius"
                          type="range"
                          min="0"
                          max="40"
                          step="1"
                          value={
                            focus.shape === 'rectangle'
                              ? 0
                              : focus.shape === 'pill' || focus.shape === 'circle'
                              ? 40
                              : Math.min(40, focus.radius ?? 8)
                          }
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            onUpdateFocus({
                              shape: val === 0 ? 'rectangle' : 'rounded',
                              radius: val,
                            });
                          }}
                          className="macos-slider accent-sky-600"
                        />

                        <div className="flex gap-1 pt-0.5">
                          {[
                            { label: '0px', shape: 'rectangle' as const, val: 0 },
                            { label: '4px', shape: 'rounded' as const, val: 4 },
                            { label: '8px', shape: 'rounded' as const, val: 8 },
                            { label: '16px', shape: 'rounded' as const, val: 16 },
                            { label: '24px', shape: 'rounded' as const, val: 24 },
                            { label: 'Pilule', shape: 'pill' as const, val: 999 },
                          ].map((rPreset) => {
                            const isActive =
                              rPreset.shape === 'pill'
                                ? focus.shape === 'pill'
                                : rPreset.shape === 'rectangle'
                                ? focus.shape === 'rectangle' || (focus.shape !== 'circle' && focus.shape !== 'pill' && (focus.radius ?? 8) === 0)
                                : focus.shape === 'rounded' && (focus.radius ?? 8) === rPreset.val;
                            return (
                              <button
                                key={rPreset.label}
                                type="button"
                                onClick={() =>
                                  onUpdateFocus({
                                    shape: rPreset.shape,
                                    radius: rPreset.val,
                                  })
                                }
                                className={`text-[10px] px-1.5 py-0.5 rounded-md border transition-all cursor-pointer flex-1 text-center ${
                                  isActive
                                    ? 'bg-sky-600 text-white border-sky-600 font-semibold shadow-2xs'
                                    : 'bg-white/70 text-slate-600 border-slate-200/80 hover:bg-white'
                                }`}
                              >
                                {rPreset.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1.5 macos-card-white p-2.5">
                      <div className="flex justify-between items-center text-[11px] text-slate-600">
                        <span className="font-semibold">Forme de la zone focus</span>
                        <span className="text-blue-600 font-mono font-semibold text-[10.5px]">
                          {focus.shape === 'circle'
                            ? 'Rond (60×60px)'
                            : focus.width > focus.height
                            ? 'Pilule horizontale (42px)'
                            : 'Pilule verticale (35px)'}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                        {/* Pilule Verticale */}
                        <button
                          type="button"
                          id="shape-btn-pill-v"
                          onClick={() => {
                            const pillWidthPct = (35 / screenW) * 100;
                            const pillHeightPct = (128 / screenH) * 100;
                            const pillXPct = ((screenW - 35) / 2 / screenW) * 100;
                            const pillYPct = ((screenH - 128) / 2 / screenH) * 100;
                            onUpdateFocus({
                              shape: 'pill',
                              radius: 999,
                              width: Math.round(pillWidthPct * 10) / 10,
                              height: Math.round(pillHeightPct * 10) / 10,
                              x: Math.round(pillXPct * 10) / 10,
                              y: Math.round(pillYPct * 10) / 10,
                              margin: 5,
                            });
                          }}
                          className={`py-2 px-1 rounded-lg border text-[11px] cursor-pointer transition-all flex flex-col items-center justify-center gap-1 text-center ${
                            (focus.shape === 'pill' || !focus.shape) && focus.height >= focus.width
                              ? 'bg-blue-600 text-white border-blue-600 font-semibold shadow-xs'
                              : 'bg-white/70 text-slate-700 border-slate-200/80 hover:bg-white'
                          }`}
                        >
                          <RectangleVertical className="w-4 h-4" />
                          <span className="leading-tight">Pilule V (35×128)</span>
                        </button>

                        {/* Pilule Horizontale */}
                        <button
                          type="button"
                          id="shape-btn-pill-h"
                          onClick={() => {
                            const pillHeightPct = (42 / screenH) * 100;
                            const pillWidthPct = ((screenW + 10) / screenW) * 100;
                            const pillXPct = (-5 / screenW) * 100;
                            onUpdateFocus({
                              shape: 'pill',
                              radius: 999,
                              width: Math.round(pillWidthPct * 10) / 10,
                              height: Math.round(pillHeightPct * 10) / 10,
                              x: Math.round(pillXPct * 10) / 10,
                              y: 35,
                              margin: 0,
                            });
                          }}
                          className={`py-2 px-1 rounded-lg border text-[11px] cursor-pointer transition-all flex flex-col items-center justify-center gap-1 text-center ${
                            (focus.shape === 'pill' || !focus.shape) && focus.width > focus.height
                              ? 'bg-blue-600 text-white border-blue-600 font-semibold shadow-xs'
                              : 'bg-white/70 text-slate-700 border-slate-200/80 hover:bg-white'
                          }`}
                        >
                          <RectangleHorizontal className="w-4 h-4" />
                          <span className="leading-tight">Pilule H (42px)</span>
                        </button>

                        {/* Rond / Cercle (60px x 60px) */}
                        <button
                          type="button"
                          id="shape-btn-circle"
                          onClick={() => {
                            const circleSizeWPct = (60 / screenW) * 100;
                            const circleSizeHPct = (60 / screenH) * 100;
                            const currentCenterX = focus.x + focus.width / 2;
                            const currentCenterY = focus.y + focus.height / 2;
                            const newX = currentCenterX - circleSizeWPct / 2;
                            const newY = currentCenterY - circleSizeHPct / 2;
                            onUpdateFocus({
                              shape: 'circle',
                              width: Math.round(circleSizeWPct * 10) / 10,
                              height: Math.round(circleSizeHPct * 10) / 10,
                              x: Math.round(newX * 10) / 10,
                              y: Math.round(newY * 10) / 10,
                              margin: 0,
                            });
                          }}
                          className={`py-2 px-1 rounded-lg border text-[11px] cursor-pointer transition-all flex flex-col items-center justify-center gap-1 text-center ${
                            focus.shape === 'circle'
                              ? 'bg-blue-600 text-white border-blue-600 font-semibold shadow-xs'
                              : 'bg-white/70 text-slate-700 border-slate-200/80 hover:bg-white'
                          }`}
                        >
                          <Circle className="w-4 h-4" />
                          <span className="leading-tight">Rond (60px)</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Magnétisme & Repères de centrage switch */}
                  <div className="flex items-center justify-between macos-card-white p-2.5">
                    <div className="flex items-center gap-2">
                      <Magnet className={`w-4 h-4 ${focus.snapEnabled !== false ? 'text-indigo-600' : 'text-slate-400'}`} />
                      <div>
                        <span className="text-xs font-semibold text-slate-800 block">
                          Magnétisme & Repères de centrage
                        </span>
                        <span className="text-[10px] text-slate-500 block">
                          Lignes guides visuelles & attraction automatique aux axes X et Y
                        </span>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        id="toggle-snap-enabled"
                        type="checkbox"
                        checked={focus.snapEnabled !== false}
                        onChange={(e) => onUpdateFocus({ snapEnabled: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-8 h-4 bg-slate-300/90 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-4 peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-indigo-600 shadow-inner"></div>
                    </label>
                  </div>

                  {/* Afficher / Masquer les poignées switch */}
                  <div className="flex items-center justify-between macos-card-white p-2.5">
                    <div className="flex items-center gap-2">
                      <Maximize2 className={`w-4 h-4 ${focus.showHandles !== false ? 'text-emerald-600' : 'text-slate-400'}`} />
                      <div>
                        <span className="text-xs font-semibold text-slate-800 block">
                          Poignées de redimensionnement
                        </span>
                        <span className="text-[10px] text-slate-500 block">
                          Afficher les petits carrés de manipulation sur la forme
                        </span>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        id="toggle-show-handles"
                        type="checkbox"
                        checked={focus.showHandles !== false}
                        onChange={(e) => onUpdateFocus({ showHandles: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-8 h-4 bg-slate-300/90 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-4 peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-emerald-600 shadow-inner"></div>
                    </label>
                  </div>

                  {/* Manual numeric inputs & Sliders for Position X and Position Y */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <div className="flex justify-between items-center text-[12px] text-slate-600">
                        <span className="font-medium">Position X</span>
                        <div className="flex items-center gap-0.5">
                          <PreciseNumberInput
                            id="input-focus-x"
                            min={unit === 'px' ? -400 : -200}
                            max={unit === 'px' ? 800 : 300}
                            value={unit === 'px' ? focusXPx : focus.x}
                            onChange={(num) => {
                              const newXPct = unit === 'px' ? (num / screenW) * 100 : num;
                              onUpdateFocus({ x: Math.round(newXPct * 1000) / 1000 });
                            }}
                            className="w-16 h-6 px-1 text-center font-mono tabular-nums text-xs macos-input text-slate-800"
                          />
                          <span className="text-[10px] text-slate-400 font-mono tabular-nums">{unit}</span>
                        </div>
                      </div>
                      <input
                        id="slider-focus-x"
                        type="range"
                        min={unit === 'px' ? Math.round(-screenW * 0.4) : -50}
                        max={unit === 'px' ? Math.round(screenW * 1.3) : 150}
                        step="0.5"
                        value={unit === 'px' ? focusXPx : focus.x}
                        onChange={(e) => {
                          const num = Number(e.target.value);
                          const newXPct = unit === 'px' ? (num / screenW) * 100 : num;
                          onUpdateFocus({ x: Math.round(newXPct * 1000) / 1000 });
                        }}
                        className="macos-slider accent-blue-600"
                      />
                      <div className="flex justify-between text-[9px] font-mono tabular-nums text-slate-400">
                        <span>{unit === 'px' ? `${Math.round(-screenW * 0.4)}px` : '-50%'}</span>
                        <span>{unit === 'px' ? `${Math.round(screenW * 1.3)}px` : '150%'}</span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between items-center text-[12px] text-slate-600">
                        <span className="font-medium">Position Y</span>
                        <div className="flex items-center gap-0.5">
                          <PreciseNumberInput
                            id="input-focus-y"
                            min={unit === 'px' ? -400 : -200}
                            max={unit === 'px' ? 1200 : 300}
                            value={unit === 'px' ? focusYPx : focus.y}
                            onChange={(num) => {
                              const newYPct = unit === 'px' ? (num / screenH) * 100 : num;
                              onUpdateFocus({ y: Math.round(newYPct * 1000) / 1000 });
                            }}
                            className="w-16 h-6 px-1 text-center font-mono tabular-nums text-xs macos-input text-slate-800"
                          />
                          <span className="text-[10px] text-slate-400 font-mono tabular-nums">{unit}</span>
                        </div>
                      </div>
                      <input
                        id="slider-focus-y"
                        type="range"
                        min={unit === 'px' ? Math.round(-screenH * 0.4) : -50}
                        max={unit === 'px' ? Math.round(screenH * 1.3) : 150}
                        step="0.5"
                        value={unit === 'px' ? focusYPx : focus.y}
                        onChange={(e) => {
                          const num = Number(e.target.value);
                          const newYPct = unit === 'px' ? (num / screenH) * 100 : num;
                          onUpdateFocus({ y: Math.round(newYPct * 1000) / 1000 });
                        }}
                        className="macos-slider accent-blue-600"
                      />
                      <div className="flex justify-between text-[9px] font-mono tabular-nums text-slate-400">
                        <span>{unit === 'px' ? `${Math.round(-screenH * 0.4)}px` : '-50%'}</span>
                        <span>{unit === 'px' ? `${Math.round(screenH * 1.3)}px` : '150%'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Manual numeric inputs & Sliders for Largeur (W) and Hauteur (H) */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <div className="flex justify-between items-center text-[12px] text-slate-600">
                        <span className="font-medium">Largeur (L)</span>
                        <div className="flex items-center gap-0.5">
                          <PreciseNumberInput
                            id="input-focus-width"
                            min={0.1}
                            max={unit === 'px' ? 1200 : 500}
                            value={unit === 'px' ? focusWPx : focus.width}
                            onChange={(num) => {
                              const newWPct = unit === 'px' ? (num / screenW) * 100 : num;
                              const currentCenterX = focus.x + focus.width / 2;
                              const clampedW = Math.max(0.1, newWPct);
                              const newX = currentCenterX - clampedW / 2;
                              onUpdateFocus({
                                width: Math.round(clampedW * 1000) / 1000,
                                x: Math.round(newX * 1000) / 1000,
                              });
                            }}
                            className="w-16 h-6 px-1 text-center font-mono tabular-nums text-xs macos-input text-slate-800"
                          />
                          <span className="text-[10px] text-slate-400 font-mono tabular-nums">{unit}</span>
                        </div>
                      </div>
                      <input
                        id="slider-focus-width"
                        type="range"
                        min="1"
                        max={unit === 'px' ? Math.round(screenW * 1.8) : 200}
                        step="0.5"
                        value={unit === 'px' ? focusWPx : focus.width}
                        onChange={(e) => {
                          const num = Number(e.target.value);
                          const newWPct = unit === 'px' ? (num / screenW) * 100 : num;
                          const currentCenterX = focus.x + focus.width / 2;
                          const clampedW = Math.max(0.1, newWPct);
                          const newX = currentCenterX - clampedW / 2;
                          onUpdateFocus({
                            width: Math.round(clampedW * 1000) / 1000,
                            x: Math.round(newX * 1000) / 1000,
                          });
                        }}
                        className="macos-slider accent-blue-600"
                      />
                      <div className="flex justify-between text-[9px] font-mono tabular-nums text-slate-400">
                        <span>{unit === 'px' ? '1px' : '1%'}</span>
                        <span>{unit === 'px' ? `${Math.round(screenW * 1.8)}px` : '200%'}</span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between items-center text-[12px] text-slate-600">
                        <span className="font-medium">Hauteur (H)</span>
                        <div className="flex items-center gap-0.5">
                          <PreciseNumberInput
                            id="input-focus-height"
                            min={0.1}
                            max={unit === 'px' ? 1500 : 500}
                            value={unit === 'px' ? focusHPx : focus.height}
                            onChange={(num) => {
                              const newHPct = unit === 'px' ? (num / screenH) * 100 : num;
                              const currentCenterY = focus.y + focus.height / 2;
                              const clampedH = Math.max(0.1, newHPct);
                              const newY = currentCenterY - clampedH / 2;
                              onUpdateFocus({
                                height: Math.round(clampedH * 1000) / 1000,
                                y: Math.round(newY * 1000) / 1000,
                              });
                            }}
                            className="w-16 h-6 px-1 text-center font-mono tabular-nums text-xs macos-input text-slate-800"
                          />
                          <span className="text-[10px] text-slate-400 font-mono tabular-nums">{unit}</span>
                        </div>
                      </div>
                      <input
                        id="slider-focus-height"
                        type="range"
                        min="1"
                        max={unit === 'px' ? Math.round(screenH * 1.8) : 200}
                        step="0.5"
                        value={unit === 'px' ? focusHPx : focus.height}
                        onChange={(e) => {
                          const num = Number(e.target.value);
                          const newHPct = unit === 'px' ? (num / screenH) * 100 : num;
                          const currentCenterY = focus.y + focus.height / 2;
                          const clampedH = Math.max(0.1, newHPct);
                          const newY = currentCenterY - clampedH / 2;
                          onUpdateFocus({
                            height: Math.round(clampedH * 1000) / 1000,
                            y: Math.round(newY * 1000) / 1000,
                          });
                        }}
                        className="macos-slider accent-blue-600"
                      />
                      <div className="flex justify-between text-[9px] font-mono tabular-nums text-slate-400">
                        <span>{unit === 'px' ? '1px' : '1%'}</span>
                        <span>{unit === 'px' ? `${Math.round(screenH * 1.8)}px` : '200%'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Options de poignées & repères visuels (Pointillés) */}
                  <div className="pt-3 border-t border-slate-200/70 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1.5">
                        <label htmlFor="toggle-zone-handles" className="font-semibold text-slate-800 cursor-pointer">
                          Poignées & Repères pointillés
                        </label>
                        <span className="text-[10px] text-slate-500 font-medium">
                          (Guides d'édition)
                        </span>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          id="toggle-zone-handles"
                          type="checkbox"
                          checked={focus.showHandles !== false}
                          onChange={(e) => onUpdateFocus({ showHandles: e.target.checked })}
                          className="sr-only peer"
                        />
                        <div className="w-8 h-4 bg-slate-300/90 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-4 peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-emerald-600 shadow-inner"></div>
                      </label>
                    </div>
                    <p className="text-[10px] text-slate-500">
                      Désactivez pour masquer les poignées de redimensionnement et supprimer tout trait pointillé autour de la zone (notamment en mode flou).
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 p-4 macos-card">
                  <p className="text-center text-xs text-slate-500">
                    Aucune zone focus active. Activez le commutateur pour délimiter une zone nette, ou réglez directement l'opacité globale ci-dessous.
                  </p>

                  <div className="pt-2 border-t border-slate-200/70 space-y-2">
                    <div className="macos-segmented w-full p-1 grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => onUpdateSettings({ dimmingType: 'dark' })}
                        className={`macos-segmented-item py-1.5 px-2.5 text-xs font-medium cursor-pointer flex items-center justify-center gap-1.5 ${
                          settings.dimmingType !== 'light'
                            ? 'macos-segmented-item-active text-slate-900 font-semibold'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <span className="w-2.5 h-2.5 rounded-full bg-slate-900 inline-block" />
                        <span>Sombre</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateSettings({ dimmingType: 'light' })}
                        className={`macos-segmented-item py-1.5 px-2.5 text-xs font-medium cursor-pointer flex items-center justify-center gap-1.5 ${
                          settings.dimmingType === 'light'
                            ? 'macos-segmented-item-active text-slate-900 font-semibold'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <span className="w-2.5 h-2.5 rounded-full bg-white border border-slate-300 inline-block" />
                        <span>Clair</span>
                      </button>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-700 font-medium">Opacité de la capture</span>
                        <span className="text-blue-600 font-mono tabular-nums font-semibold text-[11px]">
                          {Math.round(settings.screenshotOpacity * 100)}%
                        </span>
                      </div>
                      <input
                        id="slider-screenshot-opacity-no-focus"
                        type="range"
                        min="0.05"
                        max="1.0"
                        step="0.05"
                        value={settings.screenshotOpacity}
                        onChange={(e) => onUpdateSettings({ screenshotOpacity: Number(e.target.value) })}
                        className="macos-slider accent-blue-600"
                      />
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </section>

        {/* ================= SECTION 3.5: FLÈCHE D'ANNOTATION ================= */}
        <section
          ref={(el) => {
            sectionRefs.current.arrows = el;
          }}
          className="pt-4 border-t border-slate-200/70 space-y-3"
        >
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => toggleSection('arrows')}
              className="flex items-center gap-2 text-left group cursor-pointer select-none"
              aria-expanded={openSections.arrows}
            >
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 group-hover:text-rose-600 transition-colors flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-600 inline-block shadow-[0_0_6px_rgba(225,29,72,0.5)]" />
                <span>3.5 Flèche d'annotation</span>
                <span className="text-[10px] px-1.5 py-0.5 bg-rose-50/90 text-rose-700 border border-rose-200/80 rounded font-mono">
                  40×16px
                </span>
                {arrows.length > 0 && (
                  <span className="text-[10px] px-1.5 py-0.5 bg-rose-600 text-white rounded-full font-mono">
                    {arrows.filter((a) => a.enabled).length}/{arrows.length}
                  </span>
                )}
              </h3>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 group-hover:text-rose-600 transition-transform duration-200 ${
                  openSections.arrows ? 'rotate-0' : '-rotate-90'
                }`}
              />
            </button>

            {/* Quick Add Arrow Button */}
            {onAddArrow && (
              <button
                type="button"
                id="btn-add-arrow-header"
                onClick={() => onAddArrow()}
                aria-label="Ajouter une flèche"
                className="flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold transition-all cursor-pointer shadow-2xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Flèche</span>
              </button>
            )}
          </div>

          {openSections.arrows && (
            <div className="space-y-3">
              {arrows.length === 0 ? (
                <div className="text-center py-4 px-4 macos-card text-xs text-slate-500 space-y-2.5">
                  <p className="text-slate-600">Aucune flèche d'annotation.</p>
                  {onAddArrow && (
                    <button
                      type="button"
                      id="btn-add-arrow-empty"
                      onClick={() => onAddArrow()}
                      aria-label="Ajouter une flèche"
                      className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg transition-all cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Ajouter une flèche (40×16px)</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {/* List of Arrows */}
                  <div className="space-y-1.5">
                    {arrows.map((arr, idx) => {
                      const isArrActive = idx === currentArrowIndex;
                      return (
                        <div
                          key={arr.id || `arrow-row-${idx}`}
                          className={`p-2 rounded-xl border transition-all flex items-center justify-between gap-2 ${
                            isArrActive
                              ? 'bg-white/80 border-rose-500 shadow-xs'
                              : 'bg-white/45 border-white/70 hover:bg-white/75'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onSelectActiveArrow?.(idx)}
                            className="flex items-center gap-2 text-left flex-1 min-w-0 cursor-pointer"
                          >
                            <div className="w-5 h-5 rounded-full flex items-center justify-center bg-rose-600 text-white text-[10px] font-bold shrink-0 shadow-2xs">
                              {arr.rotation === 180 ? '←' : arr.rotation === 0 ? '→' : arr.rotation === 270 ? '↑' : '↓'}
                            </div>
                            <div className="flex flex-col min-w-0">
                              <span className="text-xs font-semibold text-slate-800 truncate">
                                {arr.name || `Flèche ${idx + 1}`}
                              </span>
                              <span className="text-[10px] text-slate-500 font-mono">
                                {Math.round(arr.rotation ?? 180)}° • 40×16px
                              </span>
                            </div>
                          </button>

                          {/* Quick Orientation Controls */}
                          <div className="flex items-center gap-0.5 macos-segmented p-0.5">
                            {[
                              { label: '←', rot: 180, title: 'Gauche (180°)' },
                              { label: '→', rot: 0, title: 'Droite (0°)' },
                              { label: '↑', rot: 270, title: 'Haut (270°)' },
                              { label: '↓', rot: 90, title: 'Bas (90°)' },
                            ].map((dir) => (
                              <button
                                key={dir.rot}
                                type="button"
                                title={dir.title}
                                onClick={() => onUpdateArrow?.({ rotation: dir.rot }, idx)}
                                className={`w-5 h-5 rounded text-[10px] font-bold transition-all cursor-pointer flex items-center justify-center ${
                                  (arr.rotation ?? 180) === dir.rot
                                    ? 'bg-rose-600 text-white shadow-2xs'
                                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
                                }`}
                              >
                                {dir.label}
                              </button>
                            ))}
                          </div>

                          <div className="flex items-center gap-1">
                            {/* Toggle Enabled */}
                            <button
                              type="button"
                              onClick={() => onUpdateArrow?.({ enabled: !arr.enabled }, idx)}
                              aria-label={arr.enabled ? 'Masquer la flèche' : 'Afficher la flèche'}
                              title={arr.enabled ? 'Masquer' : 'Afficher'}
                              className={`p-1 rounded text-xs transition-colors cursor-pointer ${
                                arr.enabled ? 'text-rose-600 hover:bg-rose-50' : 'text-slate-400 hover:bg-slate-100'
                              }`}
                            >
                              {arr.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                            </button>

                            {/* Duplicate */}
                            {onDuplicateArrow && (
                              <button
                                type="button"
                                onClick={() => onDuplicateArrow(idx)}
                                aria-label="Dupliquer la flèche"
                                title="Dupliquer la flèche"
                                className="p-1 rounded text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {/* Delete */}
                            {onRemoveArrow && (
                              <button
                                type="button"
                                onClick={() => onRemoveArrow(idx)}
                                aria-label="Supprimer la flèche"
                                title="Supprimer la flèche"
                                className="p-1 rounded text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Active Arrow Quick Orientation & Actions */}
                  {activeArrow && (
                    <div className="macos-card p-3 space-y-2.5">
                      <div className="flex items-center justify-between text-xs text-slate-700">
                        <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                          <ArrowRight className="w-3.5 h-3.5 text-rose-600" />
                          <span>Orientation de la flèche active</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => updateActiveArrow({ x: 50, y: 50 })}
                          className="text-[10px] px-2 py-0.5 bg-white/75 border border-slate-200/80 rounded text-slate-700 hover:text-blue-600 hover:bg-white font-medium cursor-pointer"
                        >
                          Recentrer
                        </button>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5">
                        {[
                          { label: '← Gauche', rot: 180 },
                          { label: '→ Droite', rot: 0 },
                          { label: '↑ Haut', rot: 270 },
                          { label: '↓ Bas', rot: 90 },
                        ].map((dir) => (
                          <button
                            key={dir.rot}
                            type="button"
                            onClick={() => updateActiveArrow({ rotation: dir.rot })}
                            className={`py-1.5 px-1 rounded-lg text-[11px] font-semibold transition-all border text-center cursor-pointer ${
                              (activeArrow.rotation ?? 180) === dir.rot
                                ? 'bg-rose-600 text-white border-rose-600 shadow-2xs'
                                : 'bg-white/70 text-slate-700 border-slate-200/80 hover:bg-white'
                            }`}
                          >
                            {dir.label}
                          </button>
                        ))}
                      </div>

                      <div className="pt-1 flex items-center justify-between text-[11px] text-slate-500">
                        <span className="text-slate-600">
                          Style : <strong className="text-rose-600">Fixe 40×16px</strong>
                        </span>
                        <span className="text-slate-400">Glissez sur l'image pour positionner</span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {/* ================= SECTION 4: EXPORT PNG ================= */}
        <section
          ref={(el) => {
            sectionRefs.current.export = el;
          }}
          className="pt-4 border-t border-slate-200/70 space-y-3.5"
        >
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => toggleSection('export')}
              className="flex items-center gap-2 text-left group cursor-pointer select-none"
              aria-expanded={openSections.export}
            >
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 group-hover:text-blue-600 transition-colors">
                4. Exportation & format
              </h3>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 group-hover:text-blue-600 transition-transform duration-200 ${
                  openSections.export ? 'rotate-0' : '-rotate-90'
                }`}
              />
            </button>

            {/* Export scale multiplier */}
            <div className="macos-segmented p-0.5 flex gap-0.5">
              {[
                { scale: 1, label: '1x' },
                { scale: 2, label: '2x (HD)' },
                { scale: 3, label: '3x (4K)' },
              ].map((item) => (
                <button
                  key={item.scale}
                  id={`export-scale-${item.scale}`}
                  type="button"
                  onClick={() => onUpdateSettings({ exportScale: item.scale })}
                  className={`macos-segmented-item px-2 py-0.5 text-[11px] font-medium cursor-pointer ${
                    settings.exportScale === item.scale
                      ? 'macos-segmented-item-active text-blue-600 font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {openSections.export && (() => {
            const exportW1x = (screenDimensions?.width || 204) + (settings.padding || 0) * 2;
            const exportH1x = (screenDimensions?.height || 466) + (settings.padding || 0) * 2;
            const scaleFactor = settings.exportScale || 1;
            const finalExportW = Math.round(exportW1x * scaleFactor);
            const finalExportH = Math.round(exportH1x * scaleFactor);
            const customWidthValue = settings.exportCustomWidth || 300;

            return (
              <div className="space-y-3.5">
                {/* Options de format homotétique */}
                <div className="space-y-2 macos-card p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                      <Scaling className="w-3.5 h-3.5 text-blue-600" />
                      <span>Format de sortie (Homothétique)</span>
                    </div>
                    <span className="text-[10.5px] font-mono font-semibold text-blue-700 bg-blue-50/90 px-2 py-0.5 rounded-md border border-blue-200/80 shrink-0">
                      {settings.exportFormat === 'height_490' && 'H: 490 px'}
                      {settings.exportFormat === 'height_450' && 'H: 450 px'}
                      {settings.exportFormat === 'custom' && `H: ${settings.exportCustomHeight} px`}
                      {settings.exportFormat === 'width_custom' && `L: ${customWidthValue} px`}
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Conserve strictement les proportions de votre capture en fixant soit la <strong>hauteur</strong>, soit la <strong>largeur</strong> finale du cadre.
                  </p>

                  {/* Presets Grid - 2x2 */}
                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    <button
                      type="button"
                      id="btn-format-490"
                      onClick={() => onUpdateSettings({ exportFormat: 'height_490', exportCustomHeight: 490 })}
                      className={`p-2 rounded-lg border text-left cursor-pointer transition-all ${
                        settings.exportFormat === 'height_490'
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-white/70 text-slate-700 border-slate-200/80 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold">490 px (H)</span>
                        <span
                          className={`text-[8.5px] px-1 py-0.5 rounded font-medium ${
                            settings.exportFormat === 'height_490'
                              ? 'bg-white/20 text-white'
                              : 'bg-blue-50 text-blue-700'
                          }`}
                        >
                          Défaut
                        </span>
                      </div>
                      <div
                        className={`text-[9.5px] mt-0.5 line-clamp-1 ${
                          settings.exportFormat === 'height_490' ? 'text-blue-100' : 'text-slate-500'
                        }`}
                      >
                        Hauteur standard
                      </div>
                    </button>

                    <button
                      type="button"
                      id="btn-format-450"
                      onClick={() => onUpdateSettings({ exportFormat: 'height_450', exportCustomHeight: 450 })}
                      className={`p-2 rounded-lg border text-left cursor-pointer transition-all ${
                        settings.exportFormat === 'height_450'
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-white/70 text-slate-700 border-slate-200/80 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold">450 px (H)</span>
                        <span
                          className={`text-[8.5px] px-1 py-0.5 rounded font-medium ${
                            settings.exportFormat === 'height_450'
                              ? 'bg-white/20 text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          Compact
                        </span>
                      </div>
                      <div
                        className={`text-[9.5px] mt-0.5 line-clamp-1 ${
                          settings.exportFormat === 'height_450' ? 'text-blue-100' : 'text-slate-500'
                        }`}
                      >
                        Hauteur compacte
                      </div>
                    </button>

                    <button
                      type="button"
                      id="btn-format-custom"
                      onClick={() => onUpdateSettings({ exportFormat: 'custom' })}
                      className={`p-2 rounded-lg border text-left cursor-pointer transition-all ${
                        settings.exportFormat === 'custom'
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-white/70 text-slate-700 border-slate-200/80 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold">Hauteur libre</span>
                        <span
                          className={`text-[8.5px] px-1 py-0.5 rounded font-medium ${
                            settings.exportFormat === 'custom'
                              ? 'bg-white/20 text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {settings.exportCustomHeight}px
                        </span>
                      </div>
                      <div
                        className={`text-[9.5px] mt-0.5 line-clamp-1 ${
                          settings.exportFormat === 'custom' ? 'text-blue-100' : 'text-slate-500'
                        }`}
                      >
                        Fixer la hauteur
                      </div>
                    </button>

                    <button
                      type="button"
                      id="btn-format-width-custom"
                      onClick={() => onUpdateSettings({ exportFormat: 'width_custom' })}
                      className={`p-2 rounded-lg border text-left cursor-pointer transition-all ${
                        settings.exportFormat === 'width_custom'
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-white/70 text-slate-700 border-slate-200/80 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold">Largeur libre</span>
                        <span
                          className={`text-[8.5px] px-1 py-0.5 rounded font-medium ${
                            settings.exportFormat === 'width_custom'
                              ? 'bg-white/20 text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {customWidthValue}px
                        </span>
                      </div>
                      <div
                        className={`text-[9.5px] mt-0.5 line-clamp-1 ${
                          settings.exportFormat === 'width_custom' ? 'text-blue-100' : 'text-slate-500'
                        }`}
                      >
                        Fixer la largeur
                      </div>
                    </button>
                  </div>

                  {/* Custom Height Slider & Input */}
                  {settings.exportFormat === 'custom' && (
                    <div className="mt-2.5 pt-2.5 border-t border-slate-200/70 space-y-2">
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-slate-700 font-medium">Hauteur cible personnalisée :</span>
                        <div className="flex items-center gap-1">
                          <input
                            id="input-custom-height"
                            type="number"
                            min="100"
                            max="4000"
                            step="10"
                            value={settings.exportCustomHeight}
                            onChange={(e) =>
                              onUpdateSettings({
                                exportCustomHeight: Math.max(100, Math.min(4000, Number(e.target.value) || 490)),
                              })
                            }
                            className="w-18 px-2 py-0.5 text-xs font-mono tabular-nums text-center macos-input text-slate-800"
                          />
                          <span className="text-xs text-slate-500 font-mono tabular-nums">px</span>
                        </div>
                      </div>
                      <input
                        id="slider-custom-height"
                        type="range"
                        min="150"
                        max="2160"
                        step="10"
                        value={settings.exportCustomHeight}
                        onChange={(e) => onUpdateSettings({ exportCustomHeight: Number(e.target.value) })}
                        className="macos-slider accent-blue-600"
                      />
                      <div className="flex justify-between text-[10px] text-slate-400 font-mono tabular-nums">
                        <span>150 px</span>
                        <span>450 px</span>
                        <span>490 px</span>
                        <span>1080 px</span>
                        <span>2160 px</span>
                      </div>
                    </div>
                  )}

                  {/* Custom Width Slider & Input */}
                  {settings.exportFormat === 'width_custom' && (
                    <div className="mt-2.5 pt-2.5 border-t border-slate-200/70 space-y-2">
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-slate-700 font-medium">Largeur cible personnalisée :</span>
                        <div className="flex items-center gap-1">
                          <input
                            id="input-custom-width"
                            type="number"
                            min="80"
                            max="4000"
                            step="10"
                            value={customWidthValue}
                            onChange={(e) =>
                              onUpdateSettings({
                                exportCustomWidth: Math.max(80, Math.min(4000, Number(e.target.value) || 300)),
                              })
                            }
                            className="w-18 px-2 py-0.5 text-xs font-mono tabular-nums text-center macos-input text-slate-800"
                          />
                          <span className="text-xs text-slate-500 font-mono tabular-nums">px</span>
                        </div>
                      </div>
                      <input
                        id="slider-custom-width"
                        type="range"
                        min="120"
                        max="2160"
                        step="10"
                        value={Math.min(2160, Math.max(120, customWidthValue))}
                        onChange={(e) => onUpdateSettings({ exportCustomWidth: Number(e.target.value) })}
                        className="macos-slider accent-blue-600"
                      />
                      <div className="flex justify-between text-[10px] text-slate-400 font-mono tabular-nums">
                        <button type="button" onClick={() => onUpdateSettings({ exportCustomWidth: 250 })} className="hover:text-blue-600 cursor-pointer">
                          250 px
                        </button>
                        <button type="button" onClick={() => onUpdateSettings({ exportCustomWidth: 300 })} className="hover:text-blue-600 cursor-pointer">
                          300 px
                        </button>
                        <button type="button" onClick={() => onUpdateSettings({ exportCustomWidth: 500 })} className="hover:text-blue-600 cursor-pointer">
                          500 px
                        </button>
                        <button type="button" onClick={() => onUpdateSettings({ exportCustomWidth: 1080 })} className="hover:text-blue-600 cursor-pointer">
                          1080 px
                        </button>
                        <button type="button" onClick={() => onUpdateSettings({ exportCustomWidth: 1920 })} className="hover:text-blue-600 cursor-pointer">
                          1920 px
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Live calculated final export pixel readout */}
                  <div className="mt-1 pt-2 border-t border-slate-200/70 flex items-center justify-between text-[11px]">
                    <span className="text-slate-500">Dimension finale ({scaleFactor}x) :</span>
                    <span className="font-mono tabular-nums font-semibold text-blue-700">
                      {finalExportW} × {finalExportH} px
                    </span>
                  </div>
                </div>

                {/* Nom du média à l'export */}
                <div className="space-y-1.5 macos-card p-3.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="input-export-filename" className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                      <span>Nom du média à l'export</span>
                    </label>
                    <span className="text-[10px] text-emerald-700 font-medium">Format PNG automatique</span>
                  </div>
                  <div className="flex items-center rounded-lg border border-slate-200/80 bg-white/75 overflow-hidden focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/20 transition-all">
                    <input
                      id="input-export-filename"
                      type="text"
                      value={settings.exportFileName || ''}
                      onChange={(e) => onUpdateSettings({ exportFileName: e.target.value })}
                      placeholder="focusframe-export"
                      className="w-full text-xs px-3 py-2 text-slate-800 focus:outline-none font-medium bg-transparent"
                    />
                    <span className="bg-slate-100/80 text-slate-600 text-xs px-2.5 py-2 border-l border-slate-200/80 select-none font-mono">
                      .png
                    </span>
                  </div>

                  {/* Quality & Resampling indicator */}
                  <div className="flex items-center justify-between pt-1 text-[10px] text-slate-500">
                    <span className="flex items-center gap-1.5 text-emerald-700 font-medium">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
                      Rendu : Haute Définition (HD / Retina)
                    </span>
                    <span className="text-slate-400">Bords nets sans artefact</span>
                  </div>
                </div>

                <div className="space-y-2.5 pt-1">
                  {/* Preview Before Export Button */}
                  {onPreviewExport && (
                    <button
                      id="btn-open-preview-modal"
                      type="button"
                      onClick={onPreviewExport}
                      className="macos-btn-white w-full py-2.5 px-3 text-blue-700 hover:text-blue-800 font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Eye className="w-4 h-4 text-blue-600" />
                      <span>Prévisualiser en grand avant export</span>
                    </button>
                  )}

                  {/* Primary Apple Blue Button: Choose Destination Directory & Save As */}
                  <button
                    id="btn-save-as-folder"
                    type="button"
                    disabled={isExporting}
                    onClick={() => onExport(true)}
                    className="w-full py-3.5 rounded-xl bg-gradient-to-b from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 active:scale-[0.99] transition-all shadow-md shadow-blue-500/20 border border-blue-400/30"
                  >
                    {isExporting ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Exportation en cours...</span>
                      </>
                    ) : (
                      <>
                        <FolderDown className="w-4 h-4" />
                        <span>Enregistrer sous... (Choisir le répertoire)</span>
                      </>
                    )}
                  </button>

                  {/* Astuce navigateur sur le choix du dossier */}
                  <div className="p-3.5 rounded-xl bg-amber-50/75 border border-amber-200/80 text-[11px] text-amber-900 leading-snug space-y-1.5">
                    <div className="font-semibold flex items-center gap-1.5 text-amber-950">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 inline-block" />
                      <span>Comment choisir votre dossier de destination :</span>
                    </div>
                    <p className="text-amber-900/90">
                      • <strong>Méthode 1</strong> : Dans les paramètres de votre navigateur Chrome/Edge, activez l'option <em>« Toujours demander où enregistrer chaque fichier »</em> (Paramètres &gt; Téléchargements). La fenêtre de choix du dossier s'ouvrira systématiquement.
                    </p>
                    <p className="text-amber-900/90">
                      • <strong>Méthode 2</strong> : Ouvrez l'application dans un <strong>nouvel onglet</strong> pour autoriser le sélecteur natif du système de fichiers.
                    </p>
                  </div>

                  {/* Secondary Direct Download & Copy Buttons */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      id="btn-export-direct"
                      type="button"
                      disabled={isExporting}
                      onClick={() => onExport(false)}
                      className="macos-btn-white py-2.5 px-3 font-medium text-xs text-slate-800 hover:text-blue-700 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Download className="w-4 h-4 text-blue-600" />
                      <span>Téléchargement direct</span>
                    </button>

                    {/* Copy to Clipboard */}
                    <button
                      id="btn-copy-clipboard"
                      type="button"
                      disabled={isExporting}
                      onClick={onCopyClipboard}
                      className="macos-btn-white py-2.5 px-3 font-medium text-xs text-slate-800 hover:text-emerald-700 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {copiedSuccess ? (
                        <>
                          <Check className="w-4 h-4 text-emerald-600" />
                          <span className="text-emerald-700 font-semibold">Copié !</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4 text-slate-600" />
                          <span>Copier l'image</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
                <div className="macos-card p-3 text-[10.5px] text-slate-500 flex items-start gap-1.5">
                  <FolderDown className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <p>
                    <strong>Répertoire de destination :</strong> Le bouton <em>« Enregistrer sous... »</em> ouvre l'explorateur de fichiers de votre système pour choisir exactement le dossier de destination et renommer votre fichier.
                  </p>
                </div>
                <p className="text-[10px] text-slate-400 text-center font-medium">
                  Proportions 100% préservées • Canal Alpha transparent garanti
                </p>
              </div>
            );
          })()}
        </section>
      </div>
    </div>
  );
};

export default ControlPanel;
