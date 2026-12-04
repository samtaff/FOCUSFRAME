import React, { useState, useRef, useEffect, useCallback } from 'react';
import { FocusRect, ArrowAnnotation, ControlSectionKey } from '../types';
import {
  Circle,
  Eye,
  EyeOff,
  Crosshair,
  SquareDashed,
  GripHorizontal,
  GripVertical,
  Move,
  FolderDown,
  Plus,
  Trash2,
  Droplet,
  Layers,
  ChevronRight,
  RotateCcw,
  ArrowRight,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Navigation,
  Copy,
  Check,
  Scan,
} from 'lucide-react';

type ToolRailId = 'pill-v' | 'pill-h' | 'circle' | 'arrow' | 'blur';

const TOOL_RAIL_LABELS: Record<ToolRailId, string> = {
  'pill-v': 'Pilule Verticale',
  'pill-h': 'Pilule Horizontale',
  circle: 'Cercle',
  arrow: 'Flèche',
  blur: 'Flou',
};

interface PhotoshopToolbarProps {
  focus: FocusRect;
  focuses?: FocusRect[];
  activeFocusIndex?: number;
  onUpdateFocus: (updates: Partial<FocusRect>, targetIndex?: number) => void;
  onSelectActiveFocus?: (index: number) => void;
  onAddFocusZone?: (presetShape?: 'pill-h' | 'pill-v' | 'circle') => void;
  onAddBlurZone?: () => void;
  onDuplicateFocusZone?: (index: number) => void;
  onRemoveFocusZone?: (index: number) => void;
  arrows?: ArrowAnnotation[];
  activeArrowIndex?: number;
  onAddArrow?: (presetAngle?: number) => void;
  onUpdateArrow?: (updates: Partial<ArrowAnnotation>, targetIndex?: number) => void;
  onSelectActiveArrow?: (index: number) => void;
  onDuplicateArrow?: (index: number) => void;
  onRemoveArrow?: (index: number) => void;
  screenW?: number;
  screenH?: number;
  containerRef?: React.RefObject<HTMLDivElement | null>;
  onSaveAs?: () => void;
  onPreviewExport?: () => void;
  showHandles?: boolean;
  onToggleShowHandles?: () => void;
  onOpenSection?: (sectionKey: ControlSectionKey) => void;
  onRecenterView?: () => void;
  isViewCentered?: boolean;
  onResetAll?: () => void;
}

const STORAGE_KEY = 'focusframe_toolbar_position_v2';
const DEFAULT_POS = { x: 24, y: 88 };

export const PhotoshopToolbar: React.FC<PhotoshopToolbarProps> = ({
  focus,
  focuses,
  activeFocusIndex = 0,
  onUpdateFocus,
  onSelectActiveFocus,
  onAddFocusZone,
  onAddBlurZone,
  onDuplicateFocusZone,
  onRemoveFocusZone,
  arrows = [],
  activeArrowIndex = 0,
  onAddArrow,
  onUpdateArrow,
  onSelectActiveArrow,
  onDuplicateArrow,
  onRemoveArrow,
  screenW = 204,
  screenH = 490,
  onSaveAs,
  onPreviewExport,
  showHandles = true,
  onToggleShowHandles,
  onOpenSection,
  onRecenterView,
  isViewCentered = true,
  onResetAll,
}) => {
  const allFocuses = focuses && focuses.length > 0 ? focuses : [focus];
  const curActiveIndex = Math.max(0, Math.min(allFocuses.length - 1, activeFocusIndex));
  const activeFocus = allFocuses[curActiveIndex] || focus;
  const curActiveArrowIndex = Math.max(0, Math.min(Math.max(0, arrows.length - 1), activeArrowIndex));

  // Position state (viewport absolute coordinates for free movement anywhere on page)
  const [position, setPosition] = useState<{ x: number; y: number }>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
          // Verify it's within viewport bounds
          const maxX = Math.max(20, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 60);
          const maxY = Math.max(20, (typeof window !== 'undefined' ? window.innerHeight : 800) - 200);
          return {
            x: Math.max(8, Math.min(maxX, parsed.x)),
            y: Math.max(8, Math.min(maxY, parsed.y)),
          };
        }
      }
    } catch {
      // ignore
    }
    return DEFAULT_POS;
  });

  const [isDraggingToolbar, setIsDraggingToolbar] = useState<boolean>(false);
  const [showZonePicker, setShowZonePicker] = useState<boolean>(false);
  const [isHorizontal, setIsHorizontal] = useState<boolean>(false);

  // Contextual tool rail state
  const [openRailTool, setOpenRailTool] = useState<ToolRailId | null>(null);
  const [mountedRailTool, setMountedRailTool] = useState<ToolRailId | null>(null);
  const [isRailExpanded, setIsRailExpanded] = useState<boolean>(false);
  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);
  const [railLayout, setRailLayout] = useState<{ side: 'right' | 'left'; top: number }>({
    side: 'right',
    top: 60,
  });

  const dragStartRef = useRef<{ mouseX: number; mouseY: number; startX: number; startY: number }>({
    mouseX: 0,
    mouseY: 0,
    startX: DEFAULT_POS.x,
    startY: DEFAULT_POS.y,
  });
  const toolbarRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const toolBtnRefs = useRef<Partial<Record<ToolRailId, HTMLButtonElement | null>>>({});
  const railUnmountTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const confirmDeleteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Save position when changed
  const savePosition = useCallback((newPos: { x: number; y: number }) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(newPos));
    } catch {
      // ignore
    }
  }, []);

  // Drag start handler
  const handleDragStart = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingToolbar(true);
    setShowZonePicker(false);
    dragStartRef.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      startX: position.x,
      startY: position.y,
    };
  };

  // Drag move & up handlers attached to window
  useEffect(() => {
    if (!isDraggingToolbar) return;

    const handlePointerMove = (e: PointerEvent) => {
      const deltaX = e.clientX - dragStartRef.current.mouseX;
      const deltaY = e.clientY - dragStartRef.current.mouseY;

      let nextX = dragStartRef.current.startX + deltaX;
      let nextY = dragStartRef.current.startY + deltaY;

      // Free movement anywhere across the entire browser viewport
      const toolbarW = toolbarRef.current?.offsetWidth || 44;
      const toolbarH = toolbarRef.current?.offsetHeight || 380;
      const maxX = window.innerWidth - toolbarW - 8;
      const maxY = window.innerHeight - toolbarH - 8;

      nextX = Math.max(8, Math.min(maxX, nextX));
      nextY = Math.max(8, Math.min(maxY, nextY));

      setPosition({ x: nextX, y: nextY });
    };

    const handlePointerUp = () => {
      setIsDraggingToolbar(false);
      savePosition(position);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [isDraggingToolbar, position, savePosition]);

  // Reset to default position
  const handleResetPosition = (e: React.MouseEvent) => {
    e.stopPropagation();
    setPosition(DEFAULT_POS);
    savePosition(DEFAULT_POS);
  };

  // Active shape determination
  const isPillH = (activeFocus.shape === 'pill' || !activeFocus.shape) && activeFocus.width > activeFocus.height;
  const isPillV = (activeFocus.shape === 'pill' || !activeFocus.shape) && activeFocus.height >= activeFocus.width;
  const isCircle = activeFocus.shape === 'circle';

  // Apply Pill H (Hauteur 42px)
  const selectPillH = () => {
    const pillHeightPct = (42 / screenH) * 100;
    const pillWidthPct = ((screenW + 10) / screenW) * 100;
    const pillXPct = (-5 / screenW) * 100;
    onUpdateFocus({
      enabled: true,
      shape: 'pill',
      radius: 999,
      width: Math.round(pillWidthPct * 10) / 10,
      height: Math.round(pillHeightPct * 10) / 10,
      x: Math.round(pillXPct * 10) / 10,
      y: 35,
      margin: 0,
    }, curActiveIndex);
    onOpenSection?.('focus');
  };

  // Apply Pill V (35px × 128px)
  const selectPillV = () => {
    const pillWidthPct = (35 / screenW) * 100;
    const pillHeightPct = (128 / screenH) * 100;
    const pillXPct = ((screenW - 35) / 2 / screenW) * 100;
    const pillYPct = ((screenH - 128) / 2 / screenH) * 100;
    onUpdateFocus({
      enabled: true,
      shape: 'pill',
      radius: 999,
      width: Math.round(pillWidthPct * 10) / 10,
      height: Math.round(pillHeightPct * 10) / 10,
      x: Math.round(pillXPct * 10) / 10,
      y: Math.round(pillYPct * 10) / 10,
      margin: 5,
    }, curActiveIndex);
    onOpenSection?.('focus');
  };

  // Apply Circle (60px × 60px)
  const selectCircle = () => {
    const circleSizeWPct = (60 / screenW) * 100;
    const circleSizeHPct = (60 / screenH) * 100;
    const currentCenterX = activeFocus.x + activeFocus.width / 2;
    const currentCenterY = activeFocus.y + activeFocus.height / 2;
    const newX = currentCenterX - circleSizeWPct / 2;
    const newY = currentCenterY - circleSizeHPct / 2;
    onUpdateFocus({
      enabled: true,
      shape: 'circle',
      width: Math.round(circleSizeWPct * 10) / 10,
      height: Math.round(circleSizeHPct * 10) / 10,
      x: Math.round(newX * 10) / 10,
      y: Math.round(newY * 10) / 10,
      margin: 0,
    }, curActiveIndex);
    onOpenSection?.('focus');
  };

  // Center both
  const centerBoth = () => {
    onUpdateFocus({
      x: Math.round(((100 - activeFocus.width) / 2) * 10) / 10,
      y: Math.round(((100 - activeFocus.height) / 2) * 10) / 10,
    }, curActiveIndex);
    onOpenSection?.('focus');
  };

  const resetConfirmDelete = useCallback(() => {
    if (confirmDeleteTimerRef.current) {
      clearTimeout(confirmDeleteTimerRef.current);
      confirmDeleteTimerRef.current = null;
    }
    setConfirmDelete(false);
  }, []);

  const closeRail = useCallback(() => {
    setOpenRailTool(null);
    resetConfirmDelete();
  }, [resetConfirmDelete]);

  // Compute optimal side (right by default, left if clipped) and viewport-clamped vertical offset
  const updateRailPosition = useCallback(
    (toolId: ToolRailId) => {
      const toolbarEl = toolbarRef.current;
      const btnEl = toolBtnRefs.current[toolId];
      if (!toolbarEl || !btnEl) return;

      const toolbarW = toolbarEl.offsetWidth || 42;
      const railW = 46;
      const gap = 8;
      const margin = 8;
      const railH = railRef.current?.scrollHeight || 131;

      const spaceRight = window.innerWidth - (position.x + toolbarW + gap + railW + margin);
      const spaceLeft = position.x - gap - railW - margin;
      const side: 'right' | 'left' =
        spaceRight >= 0 ? 'right' : spaceLeft >= 0 ? 'left' : spaceRight >= spaceLeft ? 'right' : 'left';

      const desiredTop = btnEl.offsetTop - 4;
      const minTop = margin - position.y;
      const maxTop = window.innerHeight - margin - position.y - railH;
      const clampedTop = Math.max(minTop, Math.min(desiredTop, maxTop));

      setRailLayout({ side, top: Math.round(clampedTop) });
    },
    [position]
  );

  // Manage rail mount & 0->46px width animation + live reposition on toolbar drag/resize
  useEffect(() => {
    if (openRailTool) {
      if (railUnmountTimerRef.current) {
        clearTimeout(railUnmountTimerRef.current);
        railUnmountTimerRef.current = null;
      }
      setMountedRailTool(openRailTool);
      updateRailPosition(openRailTool);
      const raf1 = requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setIsRailExpanded(true);
          updateRailPosition(openRailTool);
        });
      });
      return () => cancelAnimationFrame(raf1);
    } else {
      setIsRailExpanded(false);
      railUnmountTimerRef.current = setTimeout(() => {
        setMountedRailTool(null);
        railUnmountTimerRef.current = null;
      }, 250);
    }
  }, [openRailTool, updateRailPosition]);

  useEffect(() => {
    if (!openRailTool) return;
    updateRailPosition(openRailTool);
  }, [openRailTool, position, updateRailPosition]);

  useEffect(() => {
    if (!openRailTool) return;
    const handleWindowResize = () => updateRailPosition(openRailTool);
    window.addEventListener('resize', handleWindowResize);
    return () => window.removeEventListener('resize', handleWindowResize);
  }, [openRailTool, updateRailPosition]);

  // Close rail on outside click or Escape key
  useEffect(() => {
    if (!openRailTool) return;

    const handleOutsidePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (railRef.current && railRef.current.contains(target)) return;
      const clickedToolBtn = (Object.values(toolBtnRefs.current) as (HTMLButtonElement | null)[]).some(
        (btn) => btn && btn.contains(target)
      );
      if (clickedToolBtn) return;
      closeRail();
    };

    const handleEscapeKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeRail();
      }
    };

    window.addEventListener('pointerdown', handleOutsidePointerDown, true);
    window.addEventListener('keydown', handleEscapeKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handleOutsidePointerDown, true);
      window.removeEventListener('keydown', handleEscapeKeyDown);
    };
  }, [openRailTool, closeRail]);

  useEffect(() => {
    return () => {
      if (railUnmountTimerRef.current) clearTimeout(railUnmountTimerRef.current);
      if (confirmDeleteTimerRef.current) clearTimeout(confirmDeleteTimerRef.current);
    };
  }, []);

  const dispatchToolAction = (toolId: ToolRailId, action: 'Ajouter' | 'Dupliquer' | 'Supprimer') => {
    document.dispatchEvent(
      new CustomEvent('tool-action', {
        detail: {
          tool: TOOL_RAIL_LABELS[toolId],
          action,
        },
      })
    );
  };

  const handleRailActionAdd = () => {
    if (!mountedRailTool) return;
    resetConfirmDelete();
    if (mountedRailTool === 'arrow') {
      onAddArrow?.();
    } else if (mountedRailTool === 'blur') {
      onAddBlurZone?.();
    } else {
      onAddFocusZone?.(mountedRailTool);
    }
    dispatchToolAction(mountedRailTool, 'Ajouter');
  };

  const handleRailActionDuplicate = () => {
    if (!mountedRailTool) return;
    resetConfirmDelete();
    if (mountedRailTool === 'arrow') {
      if (arrows.length > 0) {
        onDuplicateArrow?.(curActiveArrowIndex);
      } else {
        onAddArrow?.();
      }
    } else if (mountedRailTool === 'blur') {
      const blurIndex =
        activeFocus.enabled && activeFocus.mode === 'blur'
          ? curActiveIndex
          : allFocuses.findIndex((f) => f.enabled && f.mode === 'blur');
      if (blurIndex >= 0) {
        onDuplicateFocusZone?.(blurIndex);
      } else {
        onAddBlurZone?.();
      }
    } else {
      if (activeFocus.enabled) {
        onDuplicateFocusZone?.(curActiveIndex);
      } else {
        onAddFocusZone?.(mountedRailTool);
      }
    }
    dispatchToolAction(mountedRailTool, 'Dupliquer');
  };

  const handleRailActionDelete = () => {
    if (!mountedRailTool) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      if (confirmDeleteTimerRef.current) clearTimeout(confirmDeleteTimerRef.current);
      confirmDeleteTimerRef.current = setTimeout(() => {
        setConfirmDelete(false);
        confirmDeleteTimerRef.current = null;
      }, 2500);
      return;
    }

    resetConfirmDelete();
    if (mountedRailTool === 'arrow') {
      if (arrows.length > 0) {
        onRemoveArrow?.(curActiveArrowIndex);
      }
    } else if (mountedRailTool === 'blur') {
      const blurIndex =
        activeFocus.enabled && activeFocus.mode === 'blur'
          ? curActiveIndex
          : allFocuses.findIndex((f) => f.enabled && f.mode === 'blur');
      if (blurIndex >= 0) {
        onRemoveFocusZone?.(blurIndex);
      }
    } else {
      onRemoveFocusZone?.(curActiveIndex);
    }
    dispatchToolAction(mountedRailTool, 'Supprimer');
  };

  const handleToolClick = (toolId: ToolRailId, existingAction: () => void) => {
    if (openRailTool === toolId) {
      closeRail();
      return;
    }
    existingAction();
    setShowZonePicker(false);
    resetConfirmDelete();
    setOpenRailTool(toolId);
  };

  // Cycle through zones quickly
  const cycleZone = () => {
    if (allFocuses.length <= 1) return;
    const nextIdx = (curActiveIndex + 1) % allFocuses.length;
    onSelectActiveFocus?.(nextIdx);
  };

  return (
    <div
      ref={toolbarRef}
      id="photoshop-shape-toolbar"
      aria-label="Barre d'outils flottante"
      style={{
        transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
        position: 'fixed',
        top: 0,
        left: 0,
        backdropFilter: 'blur(1px)',
        WebkitBackdropFilter: 'blur(1px)',
      }}
      className={`z-[999] select-none transition-shadow duration-150 ${
        isHorizontal
          ? 'flex flex-row items-center gap-1 p-1 rounded-[27px] h-[42px]'
          : 'flex flex-col items-center gap-1 p-1 rounded-[27px] w-[42px]'
      } ${
        isDraggingToolbar
          ? 'cursor-grabbing shadow-[0_24px_50px_rgba(0,0,0,0.30),0_4px_12px_rgba(0,0,0,0.15)] ring-2 ring-indigo-500/50 scale-[1.02]'
          : 'shadow-[0_12px_32px_rgba(0,0,0,0.15),0_2px_6px_rgba(0,0,0,0.08)] hover:shadow-[0_16px_36px_rgba(0,0,0,0.20)]'
      } bg-white/85 backdrop-blur-[1px] border border-slate-200/80 text-slate-800`}
    >
      {/* Sleek Drag Handle */}
      <div
        onPointerDown={handleDragStart}
        onDoubleClick={handleResetPosition}
        title="Glisser pour déplacer n'importe où dans la page (Double-clic pour réinitialiser)"
        className={`flex items-center justify-center cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-700 transition-colors ${
          isHorizontal
            ? 'px-1 py-1.5 border-r border-black/[0.08]'
            : 'w-full py-1 border-b border-black/[0.08]'
        }`}
      >
        {isHorizontal ? (
          <GripVertical className="w-3.5 h-3.5" />
        ) : (
          <GripHorizontal className="w-3.5 h-3.5" />
        )}
      </div>

      {/* Compact Active Zone Pill with flyout on click */}
      <div className="relative">
        <button
          type="button"
          id="btn-tb-zone-badge"
          onClick={() => {
            if (allFocuses.length > 1) {
              setShowZonePicker((prev) => !prev);
            } else {
              setShowZonePicker(true);
            }
            onOpenSection?.('focus');
          }}
          title={`Zone active: ${activeFocus.name || `Zone ${curActiveIndex + 1}`} (${activeFocus.mode === 'blur' ? '💧 Flou' : '🎯 Focus'}) - Cliquez pour gérer les zones`}
          className={`w-7 h-7 rounded-lg text-[10px] font-bold font-mono transition-all flex items-center justify-center cursor-pointer shadow-2xs ${
            activeFocus.mode === 'blur'
              ? 'bg-sky-600 text-white hover:bg-sky-700'
              : 'bg-slate-900 text-white hover:bg-slate-800'
          }`}
        >
          {activeFocus.mode === 'blur' ? '💧' : `Z${curActiveIndex + 1}`}
        </button>

        {/* Floating Zone Picker Flyout Panel */}
        {showZonePicker && (
          <div
            style={{
              backdropFilter: 'blur(1px)',
              WebkitBackdropFilter: 'blur(1px)',
            }}
            className={`absolute z-50 p-2 bg-white/95 backdrop-blur-[1px] border border-black/10 rounded-xl shadow-xl flex flex-col gap-1.5 w-44 animate-in fade-in zoom-in-95 ${
              isHorizontal ? 'top-full left-0 mt-2' : 'left-full top-0 ml-2'
            }`}
          >
            <div className="flex items-center justify-between pb-1 border-b border-black/[0.06] text-[11px] font-semibold text-slate-800">
              <span className="flex items-center gap-1">
                <Layers className="w-3 h-3 text-slate-600" />
                <span>Zones ({allFocuses.length})</span>
              </span>
              <button
                type="button"
                onClick={() => setShowZonePicker(false)}
                className="text-slate-400 hover:text-slate-700 text-xs px-1"
              >
                ✕
              </button>
            </div>

            {/* List of Zones */}
            <div className="flex flex-col gap-1 max-h-48 overflow-y-auto pr-0.5">
              {allFocuses.map((f, idx) => (
                <div
                  key={f.id || `tb-fly-zone-${idx}`}
                  className={`flex items-center justify-between px-2 py-1 rounded-lg text-xs transition-all ${
                    idx === curActiveIndex
                      ? 'bg-slate-900 text-white font-medium shadow-2xs'
                      : 'hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectActiveFocus?.(idx);
                      setShowZonePicker(false);
                    }}
                    className="flex items-center gap-1.5 flex-1 text-left cursor-pointer"
                  >
                    <span>{f.mode === 'blur' ? '💧' : '🎯'}</span>
                    <span className="truncate">{f.name || `Zone ${idx + 1}`}</span>
                  </button>
                  {(allFocuses.length > 1 || f.enabled) && onRemoveFocusZone && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveFocusZone(idx);
                      }}
                      title="Supprimer cette zone"
                      className={`p-0.5 rounded transition-colors ${
                        idx === curActiveIndex
                          ? 'text-rose-300 hover:text-white'
                          : 'text-slate-400 hover:text-rose-600'
                      }`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* Add Zone Buttons */}
            <div className="pt-1 border-t border-black/[0.06] flex gap-1">
              {onAddFocusZone && (
                <button
                  type="button"
                  onClick={() => {
                    onAddFocusZone();
                    setShowZonePicker(false);
                  }}
                  className="flex-1 py-1 px-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-all shadow-2xs"
                >
                  <Plus className="w-3 h-3" />
                  <span>Focus</span>
                </button>
              )}
              {onAddBlurZone && (
                <button
                  type="button"
                  onClick={() => {
                    onAddBlurZone();
                    setShowZonePicker(false);
                  }}
                  className="flex-1 py-1 px-1.5 rounded-md bg-sky-600 hover:bg-sky-700 text-white text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-all shadow-2xs"
                >
                  <Droplet className="w-3 h-3" />
                  <span>Flou</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Slim Divider */}
      <div
        className={
          isHorizontal
            ? 'h-5 w-[1px] bg-black/[0.08] mx-0.5'
            : 'w-5 h-[1px] bg-black/[0.08] my-0.5'
        }
      />

      {/* Shape Tool 1: Pilule Verticale (35px × 128px) */}
      <button
        ref={(el) => {
          toolBtnRefs.current['pill-v'] = el;
        }}
        type="button"
        id="ps-tool-pill-v"
        onClick={() => handleToolClick('pill-v', selectPillV)}
        title="Pilule Verticale (35px × 128px)"
        aria-expanded={openRailTool === 'pill-v'}
        className={`w-7 h-7 rounded-lg flex items-center justify-center transition-all cursor-pointer group active:scale-95 ${
          openRailTool === 'pill-v' || (isPillV && activeFocus.enabled)
            ? 'bg-[#111827] text-white shadow-xs'
            : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
        }`}
      >
        <div
          className={`w-1.5 h-3.5 rounded-full border ${
            openRailTool === 'pill-v' || (isPillV && activeFocus.enabled)
              ? 'border-white bg-white/40'
              : 'border-slate-700'
          }`}
        />
      </button>

      {/* Shape Tool 2: Pilule Horizontale (Hauteur 42px) */}
      <button
        ref={(el) => {
          toolBtnRefs.current['pill-h'] = el;
        }}
        type="button"
        id="ps-tool-pill-h"
        onClick={() => handleToolClick('pill-h', selectPillH)}
        title="Pilule Horizontale (Hauteur 42px)"
        aria-expanded={openRailTool === 'pill-h'}
        className={`w-7 h-7 rounded-lg flex items-center justify-center transition-all cursor-pointer group active:scale-95 ${
          openRailTool === 'pill-h' || (isPillH && activeFocus.enabled)
            ? 'bg-[#111827] text-white shadow-xs'
            : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
        }`}
      >
        <div
          className={`w-3.5 h-1.5 rounded-full border ${
            openRailTool === 'pill-h' || (isPillH && activeFocus.enabled)
              ? 'border-white bg-white/40'
              : 'border-slate-700'
          }`}
        />
      </button>

      {/* Shape Tool 3: Cercle (60px × 60px) */}
      <button
        ref={(el) => {
          toolBtnRefs.current['circle'] = el;
        }}
        type="button"
        id="ps-tool-circle"
        onClick={() => handleToolClick('circle', selectCircle)}
        title="Cercle / Rond (60px × 60px)"
        aria-expanded={openRailTool === 'circle'}
        className={`w-7 h-7 rounded-lg flex items-center justify-center transition-all cursor-pointer group active:scale-95 ${
          openRailTool === 'circle' || (isCircle && activeFocus.enabled)
            ? 'bg-[#111827] text-white shadow-xs'
            : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
        }`}
      >
        <Circle className="w-3 h-3" />
      </button>

      {/* Tool Arrow: Flèche Rouge d'annotation (40×16px) */}
      {onAddArrow && (
        <button
          ref={(el) => {
            toolBtnRefs.current.arrow = el;
          }}
          type="button"
          id="ps-tool-add-arrow"
          onClick={() => handleToolClick('arrow', () => onAddArrow())}
          title={
            arrows.length > 0
              ? `Flèches d'annotation (${arrows.length}) - Cliquez pour ajouter une flèche rouge (40×16px)`
              : 'Ajouter une flèche rouge d\'annotation (40×16px)'
          }
          aria-expanded={openRailTool === 'arrow'}
          className={`w-7 h-7 rounded-lg flex items-center justify-center transition-all cursor-pointer group active:scale-95 ${
            openRailTool === 'arrow'
              ? 'bg-[#111827] text-white shadow-xs'
              : arrows.length > 0 && arrows.some((a) => a.enabled)
                ? 'bg-[#cc0000] text-white shadow-xs hover:bg-[#b30000]'
                : 'text-[#cc0000] hover:bg-red-50'
          }`}
        >
          <ArrowLeft className="w-3.5 h-3.5" />
        </button>
      )}

      {/* Slim Divider */}
      <div
        className={
          isHorizontal
            ? 'h-5 w-[1px] bg-black/[0.08] mx-0.5'
            : 'w-5 h-[1px] bg-black/[0.08] my-0.5'
        }
      />

      {/* Tool Blur: Créer une zone flou au-dessus ou en dessous d'une zone focus */}
      <button
        ref={(el) => {
          toolBtnRefs.current.blur = el;
        }}
        type="button"
        id="ps-tool-blur"
        data-tool="Flou"
        aria-label="Flou"
        aria-expanded={openRailTool === 'blur'}
        onClick={() =>
          handleToolClick('blur', () => {
            if (!activeFocus.enabled || activeFocus.mode !== 'blur') {
              onAddBlurZone?.();
            } else {
              onOpenSection?.('focus');
            }
          })
        }
        title="Outil Flou : Créer une zone flou au-dessus ou en dessous d'une zone focus"
        className={`btn w-7 h-7 rounded-lg flex items-center justify-center transition-all cursor-pointer active:scale-95 ${
          openRailTool === 'blur'
            ? 'bg-[#111827] text-white shadow-xs'
            : activeFocus.enabled && activeFocus.mode === 'blur'
              ? 'bg-sky-600 text-white shadow-xs'
              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          className="w-3.5 h-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 3c3.5 4.2 6 7 6 10a6 6 0 0 1-12 0c0-3 2.5-5.8 6-10z" />
        </svg>
      </button>

      {/* Quick Recenter */}
      <button
        type="button"
        id="ps-tool-center"
        onClick={centerBoth}
        title="Recentrer la zone active au milieu"
        className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-all cursor-pointer active:scale-95"
      >
        <Crosshair className="w-3.5 h-3.5" />
      </button>

      {/* Toggle Border / Contour */}
      <button
        type="button"
        id="ps-tool-toggle-border"
        onClick={() => {
          onUpdateFocus({ showBorder: !activeFocus.showBorder }, curActiveIndex);
          onOpenSection?.('focus');
        }}
        title={activeFocus.showBorder ? 'Masquer le contour' : 'Afficher le contour'}
        className={`w-7 h-7 rounded-lg flex items-center justify-center transition-all cursor-pointer active:scale-95 ${
          activeFocus.showBorder
            ? 'bg-rose-500/20 text-rose-700 border border-rose-400/50'
            : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
        }`}
      >
        <div
          className={`w-2.5 h-2.5 rounded-[2px] border-2 ${
            activeFocus.showBorder ? 'border-rose-600 bg-rose-500/30' : 'border-slate-500'
          }`}
        />
      </button>

      {/* Toggle Visibility ON/OFF */}
      <button
        type="button"
        id="ps-tool-toggle-focus"
        onClick={() => {
          onUpdateFocus({ enabled: !activeFocus.enabled }, curActiveIndex);
          onOpenSection?.('focus');
        }}
        title={activeFocus.enabled ? 'Désactiver la zone' : 'Activer la zone'}
        className={`w-7 h-7 rounded-lg flex items-center justify-center transition-all cursor-pointer active:scale-95 ${
          activeFocus.enabled
            ? 'text-emerald-700 hover:bg-emerald-50'
            : 'text-slate-300 hover:bg-slate-100 hover:text-slate-600'
        }`}
      >
        {activeFocus.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
      </button>

      {/* Toggle Handles & Guides ON/OFF */}
      {onToggleShowHandles && (
        <button
          type="button"
          id="ps-tool-toggle-handles"
          onClick={onToggleShowHandles}
          title={showHandles ? 'Masquer les poignées & repères pointillés' : 'Afficher les poignées & repères'}
          className={`w-7 h-7 rounded-lg flex items-center justify-center transition-all cursor-pointer active:scale-95 ${
            showHandles
              ? 'text-slate-700 hover:bg-slate-100'
              : 'bg-amber-100 text-amber-900 border border-amber-300/80 shadow-2xs'
          }`}
        >
          <SquareDashed className="w-3.5 h-3.5" />
        </button>
      )}

      {/* View Recenter & Full Reset Controls */}
      {(onRecenterView || onResetAll) && (
        <>
          <div
            className={
              isHorizontal
                ? 'h-5 w-[1px] bg-black/[0.08] mx-0.5'
                : 'w-5 h-[1px] bg-black/[0.08] my-0.5'
            }
          />
          {onRecenterView && (
            <button
              type="button"
              id="ps-tool-recenter-canvas"
              onClick={onRecenterView}
              title="Recentrer le plan de travail (Zoom 100%)"
              aria-label="Recentrer le plan"
              className={`w-7 h-7 rounded-lg flex items-center justify-center transition-all cursor-pointer active:scale-95 ${
                !isViewCentered
                  ? 'text-blue-600 bg-blue-50 hover:bg-blue-100'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Scan className="w-3.5 h-3.5" />
            </button>
          )}
          {onResetAll && (
            <button
              type="button"
              id="ps-tool-reset-all"
              onClick={onResetAll}
              title="Tout réinitialiser"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-rose-600 hover:bg-rose-50 hover:text-rose-700 transition-all cursor-pointer active:scale-95"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </>
      )}

      {/* Preview and Save As buttons */}
      {(onPreviewExport || onSaveAs) && (
        <>
          <div
            className={
              isHorizontal
                ? 'h-5 w-[1px] bg-black/[0.08] mx-0.5'
                : 'w-5 h-[1px] bg-black/[0.08] my-0.5'
            }
          />
          {onPreviewExport && (
            <button
              type="button"
              id="ps-tool-preview-export"
              onClick={onPreviewExport}
              title="Aperçu grand format avant export"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-blue-700 hover:bg-blue-100 dark:hover:bg-blue-900/40 transition-all cursor-pointer active:scale-95 shadow-2xs"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
          )}
          {onSaveAs && (
            <button
              type="button"
              id="ps-tool-save-as"
              onClick={onSaveAs}
              title="Enregistrer sous... (PNG HD)"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-700 hover:bg-slate-900 hover:text-white transition-all cursor-pointer active:scale-95 shadow-2xs"
            >
              <FolderDown className="w-3.5 h-3.5" />
            </button>
          )}
        </>
      )}

      {/* Contextual Tool Action Rail (absolute inside toolbar container so it follows drags) */}
      {mountedRailTool && (
        <div
          ref={railRef}
          id="ps-tool-context-rail"
          role="menu"
          aria-label={`Actions pour ${TOOL_RAIL_LABELS[mountedRailTool]}`}
          style={{
            position: 'absolute',
            top: `${railLayout.top}px`,
            left: railLayout.side === 'right' ? 'calc(100% + 8px)' : 'auto',
            right: railLayout.side === 'left' ? 'calc(100% + 8px)' : 'auto',
            width: isRailExpanded ? '46px' : '0px',
            opacity: isRailExpanded ? 1 : 0,
            borderRadius: '23px',
            transition:
              'width 250ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease, top 180ms ease',
            backdropFilter: 'blur(1px)',
            WebkitBackdropFilter: 'blur(1px)',
          }}
          className={`z-40 overflow-hidden bg-white/85 backdrop-blur-[1px] border border-slate-200/80 shadow-[0_12px_32px_rgba(0,0,0,0.15),0_2px_6px_rgba(0,0,0,0.08)] text-slate-800 ${
            isRailExpanded ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          <div className="w-[44px] px-[4px] py-[5px] flex flex-col items-center gap-1">
            <button
              type="button"
              role="menuitem"
              id="ps-rail-action-add"
              onClick={handleRailActionAdd}
              title={`Ajouter (${TOOL_RAIL_LABELS[mountedRailTool]})`}
              className="w-[36px] h-[36px] rounded-[10px] flex items-center justify-center text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer active:scale-95"
            >
              <Plus className="w-4 h-4" strokeWidth={2} />
            </button>

            <button
              type="button"
              role="menuitem"
              id="ps-rail-action-duplicate"
              onClick={handleRailActionDuplicate}
              title={`Dupliquer (${TOOL_RAIL_LABELS[mountedRailTool]})`}
              className="w-[36px] h-[36px] rounded-[10px] flex items-center justify-center text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer active:scale-95"
            >
              <Copy className="w-4 h-4" strokeWidth={2} />
            </button>

            <div className="w-6 h-[1px] bg-black/[0.08]" />

            <button
              type="button"
              role="menuitem"
              id="ps-rail-action-delete"
              onClick={handleRailActionDelete}
              title={
                confirmDelete
                  ? `Cliquer à nouveau pour confirmer la suppression (${TOOL_RAIL_LABELS[mountedRailTool]})`
                  : `Supprimer (${TOOL_RAIL_LABELS[mountedRailTool]})`
              }
              className={`w-[36px] h-[36px] rounded-[10px] flex items-center justify-center transition-colors cursor-pointer active:scale-95 ${
                confirmDelete
                  ? 'bg-[#fee2e2] text-[#dc2626]'
                  : 'text-[#dc2626] hover:bg-[#fee2e2]'
              }`}
            >
              {confirmDelete ? (
                <Check className="w-4 h-4" strokeWidth={2.25} />
              ) : (
                <Trash2 className="w-4 h-4" strokeWidth={2} />
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

