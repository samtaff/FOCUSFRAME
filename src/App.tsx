import React, { useState, useRef, useCallback, useEffect } from 'react';
import { PreviewCanvas } from './components/PreviewCanvas';
import { ControlPanel } from './components/ControlPanel';
import { PhotoshopToolbar } from './components/PhotoshopToolbar';
import { ExportPreviewModal } from './components/ExportPreviewModal';
import { FrameSettings, FocusRect, GuideLine, ArrowAnnotation, ControlSectionKey } from './types';
import { SAMPLE_IMAGES, GRADIENT_PRESETS } from './presets';
import { drawArrowShape } from './utils/arrow';
import { createEdgeClampedBlurredCanvas, createEdgeClampedBlurredPatch } from './utils/blurUtils';
import { toPng, toBlob } from 'html-to-image';
import {
  Focus,
  Info,
  Maximize,
  HelpCircle,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Ruler,
  Rows,
  Columns,
  Trash2,
  Hand,
  Eye,
  ArrowRight,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  MousePointer,
  Square,
  Smartphone,
  Plus,
  Minus,
  Keyboard,
} from 'lucide-react';

const INITIAL_FOCUS_1: FocusRect = {
  id: 'focus-1',
  name: 'Zone 1',
  enabled: true,
  shape: 'pill',
  x: -2.6,
  y: 35,
  width: 105.2,
  height: 9.0,
  margin: 0,
  radius: 999,
  showBorder: true,
  borderColor: '#cc0000',
  borderWidth: 2,
  borderStyle: 'solid',
  snapEnabled: true,
  lockSignature: false,
};

const DEFAULT_SETTINGS: FrameSettings = {
  borderRadius: 16,
  padding: 12,
  bgType: 'transparent',
  bgColor: 'transparent',
  bgGradient: '',
  screenshotOpacity: 0.50,
  dimmingType: 'light',
  screenshotRadius: 15,
  shadow: 'lg',
  shadowSettings: {
    enabled: true,
    color: '#000000',
    opacity: 0.50,
    offsetX: 2,
    offsetY: 3,
    blur: 9,
  },
  focus: INITIAL_FOCUS_1,
  focuses: [INITIAL_FOCUS_1],
  activeFocusIndex: 0,
  arrows: [],
  activeArrowIndex: 0,
  exportScale: 1,
  exportFormat: 'height_490',
  exportCustomHeight: 490,
  exportCustomWidth: 300,
  exportFileName: 'focusframe-export',
};

// Helper to parse CSS linear-gradient into HTML5 CanvasGradient
function createLinearGradientFromCss(
  ctx: CanvasRenderingContext2D,
  cssGradient: string,
  width: number,
  height: number
): CanvasGradient | string {
  try {
    const match = cssGradient.match(/linear-gradient\s*\((.*)\)/i);
    if (!match) return '#ffffff';

    const content = match[1].trim();
    const tokens: string[] = [];
    let current = '';
    let parenDepth = 0;
    for (let i = 0; i < content.length; i++) {
      const char = content[i];
      if (char === '(') parenDepth++;
      else if (char === ')') parenDepth--;

      if (char === ',' && parenDepth === 0) {
        tokens.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    if (current.trim()) tokens.push(current.trim());

    if (tokens.length < 2) return '#ffffff';

    let angleDeg = 135;
    let stopStartIndex = 0;

    const firstToken = tokens[0].toLowerCase();
    if (firstToken.includes('deg')) {
      angleDeg = parseFloat(firstToken) || 135;
      stopStartIndex = 1;
    } else if (firstToken.includes('to top right') || firstToken.includes('to right top')) {
      angleDeg = 45;
      stopStartIndex = 1;
    } else if (firstToken.includes('to bottom right') || firstToken.includes('to right bottom')) {
      angleDeg = 135;
      stopStartIndex = 1;
    } else if (firstToken.includes('to bottom left') || firstToken.includes('to left bottom')) {
      angleDeg = 225;
      stopStartIndex = 1;
    } else if (firstToken.includes('to top left') || firstToken.includes('to left top')) {
      angleDeg = 315;
      stopStartIndex = 1;
    } else if (firstToken.includes('to top')) {
      angleDeg = 0;
      stopStartIndex = 1;
    } else if (firstToken.includes('to right')) {
      angleDeg = 90;
      stopStartIndex = 1;
    } else if (firstToken.includes('to bottom')) {
      angleDeg = 180;
      stopStartIndex = 1;
    } else if (firstToken.includes('to left')) {
      angleDeg = 270;
      stopStartIndex = 1;
    }

    const rad = ((angleDeg - 90) * Math.PI) / 180;
    const cx = width / 2;
    const cy = height / 2;
    const length = Math.abs(width * Math.cos(rad)) + Math.abs(height * Math.sin(rad));
    const halfLen = length / 2;

    const x0 = cx - Math.cos(rad) * halfLen;
    const y0 = cy - Math.sin(rad) * halfLen;
    const x1 = cx + Math.cos(rad) * halfLen;
    const y1 = cy + Math.sin(rad) * halfLen;

    const grad = ctx.createLinearGradient(x0, y0, x1, y1);

    const stopTokens = tokens.slice(stopStartIndex);
    stopTokens.forEach((token, idx) => {
      const parts = token.trim().split(/\s+(?=[0-9%]+$)/);
      const color = parts[0];
      let offset = idx / Math.max(1, stopTokens.length - 1);
      if (parts.length > 1 && parts[1].endsWith('%')) {
        offset = parseFloat(parts[1]) / 100;
      }
      offset = Math.max(0, Math.min(1, offset));
      grad.addColorStop(offset, color);
    });

    return grad;
  } catch (err) {
    console.warn('Could not parse CSS gradient, using fallback:', err);
    return '#ffffff';
  }
}

interface EditorSnapshot {
  settings: FrameSettings;
  currentImageSrc: string;
  guides: GuideLine[];
  selectedObject: { kind: 'zone' | 'arrow'; index: number } | null;
}

const cloneEditorSnapshot = (snap: EditorSnapshot): EditorSnapshot => ({
  settings: JSON.parse(JSON.stringify(snap.settings)),
  currentImageSrc: snap.currentImageSrc,
  guides: snap.guides.map((g) => ({ ...g })),
  selectedObject: snap.selectedObject ? { ...snap.selectedObject } : null,
});

const areCoreSnapshotsEqual = (a: EditorSnapshot, b: EditorSnapshot): boolean =>
  a.currentImageSrc === b.currentImageSrc &&
  JSON.stringify(a.guides) === JSON.stringify(b.guides) &&
  JSON.stringify(a.settings) === JSON.stringify(b.settings);

export default function App() {
  const [settings, setSettings] = useState<FrameSettings>(DEFAULT_SETTINGS);
  const [currentImageSrc, setCurrentImageSrc] = useState<string>(SAMPLE_IMAGES[0].dataUrl);
  const [screenDimensions, setScreenDimensions] = useState<{ width: number; height: number }>({
    width: 204,
    height: 490,
  });
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [copiedSuccess, setCopiedSuccess] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [isDragOverPage, setIsDragOverPage] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(1.0);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const [isSpacePressed, setIsSpacePressed] = useState<boolean>(false);
  const [isHandToolActive, setIsHandToolActive] = useState<boolean>(false);
  const [showRulers, setShowRulers] = useState<boolean>(true);
  const [showHandles, setShowHandles] = useState<boolean>(true);
  const [guides, setGuides] = useState<GuideLine[]>([]);
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState<boolean>(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState<boolean>(false);
  const [openSections, setOpenSections] = useState<Record<ControlSectionKey, boolean>>({
    source: false,
    container: false,
    focus: true,
    arrows: false,
    export: false,
  });
  const [sectionRevealRequest, setSectionRevealRequest] = useState<{
    key: ControlSectionKey;
    nonce: number;
  } | null>(null);

  const openMenuSection = useCallback((sectionKey: ControlSectionKey) => {
    setOpenSections((prev) => ({
      ...prev,
      [sectionKey]: true,
    }));
    setSectionRevealRequest((prev) => ({
      key: sectionKey,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  }, []);

  const [selectedObject, setSelectedObject] = useState<
    { kind: 'zone' | 'arrow'; index: number } | null
  >(null);

  // Undo / Redo history stack (coalesces continuous pointer/slider drags into single steps)
  const [historyPast, setHistoryPast] = useState<EditorSnapshot[]>([]);
  const [historyFuture, setHistoryFuture] = useState<EditorSnapshot[]>([]);
  const selectedObjectRef = useRef<{ kind: 'zone' | 'arrow'; index: number } | null>(selectedObject);
  selectedObjectRef.current = selectedObject;

  const lastStableSnapshotRef = useRef<EditorSnapshot>(
    cloneEditorSnapshot({
      settings: DEFAULT_SETTINGS,
      currentImageSrc: SAMPLE_IMAGES[0].dataUrl,
      guides: [],
      selectedObject: null,
    })
  );
  const isApplyingHistoryRef = useRef<boolean>(false);
  const gestureActiveRef = useRef<boolean>(false);
  const gestureTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flushHistoryGesture = useCallback(() => {
    if (gestureTimerRef.current) {
      clearTimeout(gestureTimerRef.current);
      gestureTimerRef.current = null;
    }
    gestureActiveRef.current = false;
  }, []);

  useEffect(() => {
    return () => {
      if (gestureTimerRef.current) {
        clearTimeout(gestureTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const currentSnap = cloneEditorSnapshot({
      settings,
      currentImageSrc,
      guides,
      selectedObject: selectedObjectRef.current,
    });

    if (isApplyingHistoryRef.current) {
      isApplyingHistoryRef.current = false;
      lastStableSnapshotRef.current = currentSnap;
      return;
    }

    const prevSnap = lastStableSnapshotRef.current;
    if (areCoreSnapshotsEqual(prevSnap, currentSnap)) {
      return;
    }

    if (!gestureActiveRef.current) {
      setHistoryPast((prev) => [...prev.slice(-49), prevSnap]);
      setHistoryFuture([]);
      gestureActiveRef.current = true;
    }

    if (gestureTimerRef.current) {
      clearTimeout(gestureTimerRef.current);
    }
    gestureTimerRef.current = setTimeout(() => {
      gestureActiveRef.current = false;
      gestureTimerRef.current = null;
    }, 450);

    lastStableSnapshotRef.current = currentSnap;
  }, [settings, currentImageSrc, guides]);

  const handleToggleSection = useCallback((sectionKey: ControlSectionKey) => {
    setOpenSections((prev) => ({
      ...prev,
      [sectionKey]: !prev[sectionKey],
    }));
  }, []);

  const [workspaceMode, setWorkspaceMode] = useState<'standard' | 'wide' | 'stacked'>(() => {
    try {
      const saved = localStorage.getItem('focusframe_workspace_mode_v1');
      if (saved === 'standard' || saved === 'wide' || saved === 'stacked') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'standard';
  });
  const [previewWidthPx, setPreviewWidthPx] = useState<number | null>(() => {
    try {
      const saved = localStorage.getItem('focusframe_preview_width_v1');
      if (saved) {
        const n = Number(saved);
        if (Number.isFinite(n) && n >= 340) return n;
      }
    } catch {
      // Ignore storage errors
    }
    return null;
  });
  const [controlsWidthPx, setControlsWidthPx] = useState<number | null>(() => {
    try {
      const saved = localStorage.getItem('focusframe_controls_width_v1');
      if (saved) {
        const n = Number(saved);
        if (Number.isFinite(n) && n >= 320) return n;
      }
    } catch {
      // Ignore storage errors
    }
    return null;
  });
  const [resizingHandle, setResizingHandle] = useState<
    'preview-left' | 'preview-right' | 'controls-left' | 'controls-right' | 'split' | null
  >(null);

  const previewFrameRef = useRef<HTMLDivElement>(null);
  const stageContainerRef = useRef<HTMLDivElement>(null);
  const previewSectionRef = useRef<HTMLElement>(null);
  const controlsSectionRef = useRef<HTMLElement>(null);
  const shortcutsMenuRef = useRef<HTMLDivElement>(null);
  const panelResizeStartRef = useRef<{
    mouseX: number;
    startPreviewW: number;
    startControlsW: number;
  }>({ mouseX: 0, startPreviewW: 680, startControlsW: 480 });
  const panStartRef = useRef<{ mouseX: number; mouseY: number; startPanX: number; startPanY: number }>({
    mouseX: 0,
    mouseY: 0,
    startPanX: 0,
    startPanY: 0,
  });

  useEffect(() => {
    try {
      localStorage.setItem('focusframe_workspace_mode_v1', workspaceMode);
    } catch {
      // Ignore storage errors
    }
  }, [workspaceMode]);

  useEffect(() => {
    try {
      if (previewWidthPx === null) {
        localStorage.removeItem('focusframe_preview_width_v1');
      } else {
        localStorage.setItem('focusframe_preview_width_v1', String(previewWidthPx));
      }
    } catch {
      // Ignore storage errors
    }
  }, [previewWidthPx]);

  useEffect(() => {
    try {
      if (controlsWidthPx === null) {
        localStorage.removeItem('focusframe_controls_width_v1');
      } else {
        localStorage.setItem('focusframe_controls_width_v1', String(controlsWidthPx));
      }
    } catch {
      // Ignore storage errors
    }
  }, [controlsWidthPx]);

  const startPanelResize = (
    e: React.PointerEvent,
    handle: 'preview-left' | 'preview-right' | 'controls-left' | 'controls-right' | 'split'
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const currentPreviewW = previewSectionRef.current?.getBoundingClientRect().width || 680;
    const currentControlsW = controlsSectionRef.current?.getBoundingClientRect().width || 480;
    panelResizeStartRef.current = {
      mouseX: e.clientX,
      startPreviewW: Math.round(currentPreviewW),
      startControlsW: Math.round(currentControlsW),
    };
    setResizingHandle(handle);
  };

  useEffect(() => {
    if (!resizingHandle) return;
    document.body.style.cursor = resizingHandle === 'split' ? 'col-resize' : 'ew-resize';
    document.body.style.userSelect = 'none';

    const handlePointerMove = (e: PointerEvent) => {
      const deltaX = e.clientX - panelResizeStartRef.current.mouseX;
      const { startPreviewW, startControlsW } = panelResizeStartRef.current;

      if (resizingHandle === 'preview-right') {
        const nextW = Math.max(360, Math.min(2200, Math.round(startPreviewW + deltaX)));
        setPreviewWidthPx(nextW);
      } else if (resizingHandle === 'preview-left') {
        const nextW = Math.max(360, Math.min(2200, Math.round(startPreviewW - deltaX)));
        setPreviewWidthPx(nextW);
      } else if (resizingHandle === 'controls-right') {
        const nextW = Math.max(320, Math.min(2000, Math.round(startControlsW + deltaX)));
        setControlsWidthPx(nextW);
      } else if (resizingHandle === 'controls-left') {
        const nextW = Math.max(320, Math.min(2000, Math.round(startControlsW - deltaX)));
        setControlsWidthPx(nextW);
      } else if (resizingHandle === 'split') {
        const totalW = startPreviewW + startControlsW;
        const nextPreviewW = Math.max(360, Math.min(totalW - 320, Math.round(startPreviewW + deltaX)));
        const nextControlsW = Math.max(320, totalW - nextPreviewW);
        setPreviewWidthPx(nextPreviewW);
        setControlsWidthPx(nextControlsW);
      }
    };

    const handlePointerUp = () => {
      setResizingHandle(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [resizingHandle]);

  const handleResetPanelWidths = () => {
    setPreviewWidthPx(null);
    setControlsWidthPx(null);
    showToast('Largeurs des panneaux réinitialisées', 'info');
  };

  const showToast = (text: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleAddHorizontalGuide = () => {
    flushHistoryGesture();
    const newGuide: GuideLine = {
      id: 'guide-' + Date.now(),
      orientation: 'horizontal',
      position: Math.round(screenDimensions.height / 2),
    };
    setGuides((prev) => [...prev, newGuide]);
    showToast(`Repère horizontal ajouté à ${newGuide.position}px`, 'info');
  };

  const handleAddVerticalGuide = () => {
    flushHistoryGesture();
    const newGuide: GuideLine = {
      id: 'guide-' + Date.now(),
      orientation: 'vertical',
      position: Math.round(screenDimensions.width / 2),
    };
    setGuides((prev) => [...prev, newGuide]);
    showToast(`Repère vertical ajouté à ${newGuide.position}px`, 'info');
  };

  const handleClearGuides = () => {
    flushHistoryGesture();
    setGuides([]);
    showToast('Tous les repères ont été effacés', 'info');
  };

  const handleZoomIn = () => {
    setZoom((prev) => {
      const step = prev >= 2.0 ? 0.5 : 0.25;
      return Math.min(5.0, Math.round((prev + step) * 100) / 100);
    });
  };

  const handleZoomOut = () => {
    setZoom((prev) => {
      const step = prev > 2.0 ? 0.5 : 0.25;
      return Math.max(0.5, Math.round((prev - step) * 100) / 100);
    });
  };

  const handleResetZoomAndPan = () => {
    setZoom(1.0);
    setPan({ x: 0, y: 0 });
    showToast('Vue recentrée (100%)', 'info');
  };

  const handleToggleHandTool = () => {
    setIsHandToolActive((prev) => {
      const next = !prev;
      showToast(
        next
          ? 'Outil Main activé (Glissez avec le clic gauche pour vous déplacer)'
          : 'Outil Sélection réactivé',
        'info'
      );
      return next;
    });
  };

  // Keyboard spacebar and 'H' hotkeys for Photoshop-style pan mode
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        ['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName) ||
        (e.target as HTMLElement)?.isContentEditable
      ) {
        return;
      }

      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        setIsSpacePressed(true);
      }
      if (e.key.toLowerCase() === 'h' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        handleToggleHandTool();
      }
      if (e.key === 'Escape') {
        if (isHandToolActive) {
          setIsHandToolActive(false);
          showToast('Outil Sélection réactivé', 'info');
        } else if (selectedObject !== null) {
          setSelectedObject(null);
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpacePressed(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [isHandToolActive, selectedObject]);

  // Stage pointer dragging for panning canvas (Photoshop style)
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const targetEl = e.target as HTMLElement;
    if (!targetEl.closest('[id^="interactive-focus-box-"], [id^="interactive-arrow-"]')) {
      setSelectedObject(null);
    }

    // Only pan if middle click (button 1), spacebar held, hand tool active, or clicking stage background
    const isBackground =
      e.target === stageContainerRef.current ||
      targetEl.id === 'canvas-pan-surface' ||
      targetEl.classList.contains('bg-canvas-dots') ||
      targetEl.closest('#canvas-pan-surface') !== null;

    if (isSpacePressed || isHandToolActive || e.button === 1 || (isBackground && (zoom > 1.0 || pan.x !== 0 || pan.y !== 0))) {
      e.preventDefault();
      setIsPanning(true);
      panStartRef.current = {
        mouseX: e.clientX,
        mouseY: e.clientY,
        startPanX: pan.x,
        startPanY: pan.y,
      };
    }
  };

  useEffect(() => {
    if (!isPanning) return;

    const handleGlobalPointerMove = (e: PointerEvent) => {
      const deltaX = e.clientX - panStartRef.current.mouseX;
      const deltaY = e.clientY - panStartRef.current.mouseY;
      setPan({
        x: Math.round(panStartRef.current.startPanX + deltaX),
        y: Math.round(panStartRef.current.startPanY + deltaY),
      });
    };

    const handleGlobalPointerUp = () => {
      setIsPanning(false);
    };

    window.addEventListener('pointermove', handleGlobalPointerMove);
    window.addEventListener('pointerup', handleGlobalPointerUp);
    return () => {
      window.removeEventListener('pointermove', handleGlobalPointerMove);
      window.removeEventListener('pointerup', handleGlobalPointerUp);
    };
  }, [isPanning]);

  // Close shortcuts popover on outside click or Escape
  useEffect(() => {
    if (!isShortcutsOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (shortcutsMenuRef.current && !shortcutsMenuRef.current.contains(e.target as Node)) {
        setIsShortcutsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsShortcutsOpen(false);
    };
    window.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isShortcutsOpen]);

  // Confine wheel events inside the central interactive surface (Alt/Ctrl + Wheel to zoom, Wheel to pan)
  useEffect(() => {
    const stageEl = stageContainerRef.current;
    if (!stageEl) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.altKey || e.ctrlKey) {
        if (e.deltaY < 0) {
          setZoom((prev) => Math.min(5.0, Math.round((prev + (prev >= 2.0 ? 0.25 : 0.1)) * 100) / 100));
        } else if (e.deltaY > 0) {
          setZoom((prev) => Math.max(0.5, Math.round((prev - (prev > 2.0 ? 0.25 : 0.1)) * 100) / 100));
        }
      } else {
        const multiplier = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 120 : 1;
        const dx = e.deltaX * multiplier;
        const dy = e.deltaY * multiplier;
        setPan((prev) => ({
          x: Math.round(prev.x - dx),
          y: Math.round(prev.y - dy),
        }));
      }
    };

    stageEl.addEventListener('wheel', handleWheel, { passive: false });
    return () => stageEl.removeEventListener('wheel', handleWheel);
  }, []);

  const handleUpdateSettings = (newSettings: Partial<FrameSettings>) => {
    setSettings((prev) => ({ ...prev, ...newSettings }));
  };

  const handleUpdateFocus = (newFocus: Partial<FocusRect>, targetIndex?: number) => {
    const curList = settings.focuses && settings.focuses.length > 0 ? settings.focuses : [settings.focus];
    const resolvedIdx = Math.max(0, Math.min(curList.length - 1, targetIndex !== undefined ? targetIndex : settings.activeFocusIndex ?? 0));
    if (newFocus.enabled === false) {
      if (selectedObject?.kind === 'zone' && selectedObject.index === resolvedIdx) {
        setSelectedObject(null);
      }
    } else {
      setSelectedObject({ kind: 'zone', index: resolvedIdx });
    }
    setSettings((prev) => {
      const idx = targetIndex !== undefined ? targetIndex : prev.activeFocusIndex ?? 0;
      const curFocuses = prev.focuses && prev.focuses.length > 0 ? [...prev.focuses] : [{ ...prev.focus }];
      const safeIdx = Math.max(0, Math.min(curFocuses.length - 1, idx));
      curFocuses[safeIdx] = { ...curFocuses[safeIdx], ...newFocus };

      return {
        ...prev,
        focuses: curFocuses,
        focus: curFocuses[safeIdx],
      };
    });
  };

  const handleSelectActiveFocus = (index: number) => {
    const curList = settings.focuses && settings.focuses.length > 0 ? settings.focuses : [settings.focus];
    const resolvedIdx = Math.max(0, Math.min(curList.length - 1, index));
    if (curList[resolvedIdx]?.enabled) {
      setSelectedObject({ kind: 'zone', index: resolvedIdx });
    } else {
      setSelectedObject(null);
    }
    setSettings((prev) => {
      const curFocuses = prev.focuses && prev.focuses.length > 0 ? prev.focuses : [prev.focus];
      const safeIdx = Math.max(0, Math.min(curFocuses.length - 1, index));
      return {
        ...prev,
        activeFocusIndex: safeIdx,
        focus: curFocuses[safeIdx],
      };
    });
    openMenuSection('focus');
  };

  const handleAddFocusZone = (presetShape: 'pill-h' | 'pill-v' | 'circle' = 'pill-h') => {
    flushHistoryGesture();
    const rawList = settings.focuses && settings.focuses.length > 0 ? settings.focuses : [settings.focus];
    const activeCount = rawList.length === 1 && !rawList[0].enabled ? 0 : rawList.length;
    if (activeCount >= 5) {
      showToast('Maximum 5 zones autorisées.', 'info');
      return;
    }
    const nextIdx = activeCount;
    setSelectedObject({ kind: 'zone', index: nextIdx });
    setSettings((prev) => {
      const rawFocuses = prev.focuses && prev.focuses.length > 0 ? [...prev.focuses] : [{ ...prev.focus }];
      const curFocuses = rawFocuses.length === 1 && !rawFocuses[0].enabled ? [] : rawFocuses;
      if (curFocuses.length >= 5) return prev;
      const newZoneNumber = curFocuses.length + 1;
      const screenW = screenDimensions.width || 194;
      const screenH = screenDimensions.height || 466;
      const offsetTop = Math.min(75, 20 + (curFocuses.length % 4) * 16);

      let zoneShape: FocusRect['shape'] = 'pill';
      let widthPct = ((screenW + 10) / screenW) * 100;
      let heightPct = (42 / screenH) * 100;
      let xPct = (-5 / screenW) * 100;
      let yPct = offsetTop;
      let margin = 0;

      if (presetShape === 'pill-v') {
        zoneShape = 'pill';
        widthPct = (35 / screenW) * 100;
        heightPct = (128 / screenH) * 100;
        xPct = ((screenW - 35) / 2 / screenW) * 100;
        yPct = Math.min(70, Math.max(8, ((screenH - 128) / 2 / screenH) * 100 + (curFocuses.length % 3) * 6));
        margin = 5;
      } else if (presetShape === 'circle') {
        zoneShape = 'circle';
        widthPct = (60 / screenW) * 100;
        heightPct = (60 / screenH) * 100;
        xPct = ((screenW - 60) / 2 / screenW) * 100;
        yPct = offsetTop;
        margin = 0;
      }

      const newZone: FocusRect = {
        id: 'focus-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
        name: `Zone ${newZoneNumber}`,
        enabled: true,
        shape: zoneShape,
        x: Math.round(xPct * 10) / 10,
        y: Math.round(yPct * 10) / 10,
        width: Math.round(widthPct * 10) / 10,
        height: Math.round(heightPct * 10) / 10,
        margin,
        radius: 999,
        showBorder: true,
        borderColor: '#cc0000',
        borderWidth: 2,
        borderStyle: 'solid',
        snapEnabled: true,
        lockSignature: false,
      };

      const updated = [...curFocuses, newZone];
      return {
        ...prev,
        focuses: updated,
        activeFocusIndex: updated.length - 1,
        focus: newZone,
      };
    });
    openMenuSection('focus');
    showToast('Nouvelle zone de focus ajoutée !', 'success');
  };

  const handleAddBlurZone = (placement?: 'above' | 'below') => {
    flushHistoryGesture();
    const rawList = settings.focuses && settings.focuses.length > 0 ? settings.focuses : [settings.focus];
    const activeCount = rawList.length === 1 && !rawList[0].enabled ? 0 : rawList.length;
    if (activeCount >= 5) {
      showToast('Maximum 5 zones autorisées.', 'info');
      return;
    }
    const nextIdx = activeCount;
    setSelectedObject({ kind: 'zone', index: nextIdx });
    setSettings((prev) => {
      const rawFocuses = prev.focuses && prev.focuses.length > 0 ? [...prev.focuses] : [{ ...prev.focus }];
      const curFocuses = rawFocuses.length === 1 && !rawFocuses[0].enabled ? [] : rawFocuses;
      if (curFocuses.length >= 5) return prev;
      const newZoneNumber = curFocuses.length + 1;
      const screenW = screenDimensions.width || 194;
      const screenH = screenDimensions.height || 466;

      // Default blur area: horizontal rounded strip placed cleanly above or below the focus zone
      const blurW = Math.min(screenW * 0.86, Math.max(140, screenW - 16));
      const blurH = Math.min(screenH * 0.12, 38);
      const blurWPct = (blurW / screenW) * 100;
      const blurHPct = (blurH / screenH) * 100;
      const newXPct = ((screenW - blurW) / 2 / screenW) * 100;

      const activeCandidate = curFocuses[prev.activeFocusIndex ?? 0];
      const refFocus =
        activeCandidate && activeCandidate.enabled && activeCandidate.mode !== 'blur'
          ? activeCandidate
          : curFocuses.find((f) => f.enabled && f.mode !== 'blur');

      let offsetTop = Math.min(75, 25 + (curFocuses.length % 4) * 16);
      if (refFocus) {
        const aboveY = Math.max(2, refFocus.y - blurHPct - 3);
        const belowY = Math.min(98 - blurHPct, refFocus.y + refFocus.height + 3);
        const refCenterY = refFocus.y + refFocus.height / 2;
        const hasBlurAbove = curFocuses.some(
          (f) => f.enabled && f.mode === 'blur' && f.y + f.height / 2 < refCenterY
        );
        const hasBlurBelow = curFocuses.some(
          (f) => f.enabled && f.mode === 'blur' && f.y + f.height / 2 >= refCenterY
        );

        if (placement === 'above') {
          offsetTop = aboveY;
        } else if (placement === 'below') {
          offsetTop = belowY;
        } else if (!hasBlurAbove && refFocus.y >= blurHPct + 4) {
          offsetTop = aboveY;
        } else if (!hasBlurBelow && refFocus.y + refFocus.height + blurHPct + 4 <= 98) {
          offsetTop = belowY;
        } else {
          const existingBlurs = curFocuses.filter((f) => f.enabled && f.mode === 'blur').length;
          offsetTop = existingBlurs % 2 === 0 ? aboveY : belowY;
        }
      }

      const newZone: FocusRect = {
        id: 'blur-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
        name: `Zone Flou ${newZoneNumber}`,
        enabled: true,
        mode: 'blur',
        blurAmount: 10,
        blurOpacity: 1.0,
        blurStyle: 'gaussian',
        blurLayerOrder: 'above',
        shape: 'rounded',
        x: Math.round(newXPct * 10) / 10,
        y: Math.round(offsetTop * 10) / 10,
        width: Math.round(blurWPct * 10) / 10,
        height: Math.round(blurHPct * 10) / 10,
        margin: 0,
        radius: 8,
        showBorder: false,
        borderColor: '#0284c7',
        borderWidth: 1.5,
        borderStyle: 'dashed',
        snapEnabled: true,
        lockSignature: false,
      };

      const updated = [...curFocuses, newZone];
      return {
        ...prev,
        focuses: updated,
        activeFocusIndex: updated.length - 1,
        focus: newZone,
      };
    });
    openMenuSection('focus');
    showToast('Zone de flou / censure ajoutée !', 'info');
  };

  const handleRemoveFocusZone = (indexToRemove: number) => {
    flushHistoryGesture();
    setSelectedObject((prev) => {
      if (!prev || prev.kind !== 'zone') return prev;
      if (prev.index === indexToRemove) return null;
      if (prev.index > indexToRemove) return { kind: 'zone', index: prev.index - 1 };
      return prev;
    });
    setSettings((prev) => {
      const curFocuses = prev.focuses && prev.focuses.length > 0 ? [...prev.focuses] : [{ ...prev.focus }];
      if (curFocuses.length <= 1) {
        const disabledZone: FocusRect = { ...curFocuses[0], enabled: false };
        return {
          ...prev,
          focuses: [disabledZone],
          activeFocusIndex: 0,
          focus: disabledZone,
        };
      }
      const updated = curFocuses.filter((_, i) => i !== indexToRemove);
      const nextActive = Math.max(0, Math.min(updated.length - 1, (prev.activeFocusIndex ?? 0) >= indexToRemove ? (prev.activeFocusIndex ?? 0) - 1 : (prev.activeFocusIndex ?? 0)));
      return {
        ...prev,
        focuses: updated,
        activeFocusIndex: nextActive,
        focus: updated[nextActive],
      };
    });
    openMenuSection('focus');
    showToast('Zone supprimée', 'info');
  };

  const handleDuplicateFocusZone = (indexToDup: number) => {
    flushHistoryGesture();
    const rawList = settings.focuses && settings.focuses.length > 0 ? settings.focuses : [settings.focus];
    if (rawList.length >= 5) {
      showToast('Maximum 5 zones autorisées.', 'info');
      return;
    }
    setSelectedObject({ kind: 'zone', index: rawList.length });
    setSettings((prev) => {
      const curFocuses = prev.focuses && prev.focuses.length > 0 ? [...prev.focuses] : [{ ...prev.focus }];
      if (curFocuses.length >= 5) return prev;
      const source = curFocuses[indexToDup] || curFocuses[0];
      const newZoneNumber = curFocuses.length + 1;
      const dup: FocusRect = {
        ...source,
        id: 'focus-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
        name: `Zone ${newZoneNumber}`,
        y: Math.min(80, source.y + 8),
      };
      const updated = [...curFocuses, dup];
      return {
        ...prev,
        focuses: updated,
        activeFocusIndex: updated.length - 1,
        focus: dup,
      };
    });
    openMenuSection('focus');
    showToast('Zone de focus dupliquée !', 'success');
  };

  // Arrow Annotations Handlers
  const handleAddArrow = (presetAngle?: number) => {
    flushHistoryGesture();
    setSelectedObject({ kind: 'arrow', index: (settings.arrows || []).length });
    setSettings((prev) => {
      const curArrows = prev.arrows ? [...prev.arrows] : [];
      const newNum = curArrows.length + 1;

      // Smart positioning: place pointing to the active focus or centered
      const activeF =
        prev.focuses && prev.focuses.length > 0
          ? prev.focuses[prev.activeFocusIndex ?? 0] || prev.focus
          : prev.focus;

      let defaultX = 65.0;
      let defaultY = 50.0;
      let defaultRotation = presetAngle !== undefined ? presetAngle : 180; // 180 = Left pointing arrow like user sample!

      if (activeF && activeF.enabled) {
        if (activeF.x > 35) {
          // If zone is on right/center, arrow on right pointing left towards it
          defaultX = Math.min(92, Math.max(10, activeF.x + activeF.width + 12));
          defaultY = Math.min(90, Math.max(10, activeF.y + activeF.height / 2));
          defaultRotation = 180; // Pointing left towards focus
        } else {
          // If zone is on left, arrow on right of it pointing left, or left pointing right
          defaultX = Math.min(92, Math.max(10, activeF.x + activeF.width + 14));
          defaultY = Math.min(90, Math.max(10, activeF.y + activeF.height / 2));
          defaultRotation = 180;
        }
      }

      if (presetAngle !== undefined) {
        defaultRotation = presetAngle;
      }

      const newArrow: ArrowAnnotation = {
        id: 'arrow-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
        name: `Flèche ${newNum}`,
        enabled: true,
        x: Math.round(defaultX * 10) / 10,
        y: Math.round(defaultY * 10) / 10,
        size: 40,
        thickness: 7,
        headWidth: 16,
        headLength: 15,
        rotation: defaultRotation,
        color: '#cc0000', // Rouge vif fixe 40x16px
        opacity: 1.0,
        hasShadow: false,
        showHandles: false,
        cornerRadius: 0,
        roundedTail: true, // Départ arrondi demi-cercle
      };

      const updated = [...curArrows, newArrow];
      return {
        ...prev,
        arrows: updated,
        activeArrowIndex: updated.length - 1,
      };
    });
    openMenuSection('arrows');
    showToast('Flèche rouge ajoutée !', 'success');
  };

  const handleUpdateArrow = (updates: Partial<ArrowAnnotation>, targetIndex?: number) => {
    const curList = settings.arrows || [];
    if (curList.length > 0) {
      const resolvedIdx = Math.max(0, Math.min(curList.length - 1, targetIndex !== undefined ? targetIndex : settings.activeArrowIndex ?? 0));
      if (updates.enabled === false) {
        if (selectedObject?.kind === 'arrow' && selectedObject.index === resolvedIdx) {
          setSelectedObject(null);
        }
      } else {
        setSelectedObject({ kind: 'arrow', index: resolvedIdx });
      }
    }
    setSettings((prev) => {
      const curArrows = prev.arrows ? [...prev.arrows] : [];
      if (curArrows.length === 0) return prev;
      const idx = targetIndex !== undefined ? targetIndex : prev.activeArrowIndex ?? 0;
      const safeIdx = Math.max(0, Math.min(curArrows.length - 1, idx));
      curArrows[safeIdx] = { ...curArrows[safeIdx], ...updates };
      return {
        ...prev,
        arrows: curArrows,
      };
    });
  };

  const handleSelectActiveArrow = (index: number) => {
    const curList = settings.arrows || [];
    const resolvedIdx = Math.max(0, Math.min(Math.max(0, curList.length - 1), index));
    if (curList[resolvedIdx]?.enabled) {
      setSelectedObject({ kind: 'arrow', index: resolvedIdx });
    } else {
      setSelectedObject(null);
    }
    setSettings((prev) => {
      const curArrows = prev.arrows || [];
      const safeIdx = Math.max(0, Math.min(Math.max(0, curArrows.length - 1), index));
      return {
        ...prev,
        activeArrowIndex: safeIdx,
      };
    });
    openMenuSection('arrows');
  };

  const handleRemoveArrow = (indexToRemove: number) => {
    flushHistoryGesture();
    setSelectedObject((prev) => {
      if (!prev || prev.kind !== 'arrow') return prev;
      if (prev.index === indexToRemove) return null;
      if (prev.index > indexToRemove) return { kind: 'arrow', index: prev.index - 1 };
      return prev;
    });
    setSettings((prev) => {
      const curArrows = prev.arrows ? [...prev.arrows] : [];
      const updated = curArrows.filter((_, i) => i !== indexToRemove);
      const nextActive = Math.max(
        0,
        Math.min(
          Math.max(0, updated.length - 1),
          (prev.activeArrowIndex ?? 0) >= indexToRemove
            ? (prev.activeArrowIndex ?? 0) - 1
            : (prev.activeArrowIndex ?? 0)
        )
      );
      return {
        ...prev,
        arrows: updated,
        activeArrowIndex: nextActive,
      };
    });
    openMenuSection('arrows');
    showToast('Flèche supprimée', 'info');
  };

  const handleDuplicateArrow = (indexToDup: number) => {
    flushHistoryGesture();
    setSelectedObject({ kind: 'arrow', index: (settings.arrows || []).length });
    setSettings((prev) => {
      const curArrows = prev.arrows ? [...prev.arrows] : [];
      const source = curArrows[indexToDup] || curArrows[0];
      if (!source) return prev;
      const newNum = curArrows.length + 1;
      const dup: ArrowAnnotation = {
        ...source,
        id: 'arrow-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
        name: `Flèche ${newNum}`,
        x: Math.min(92, source.x + 4),
        y: Math.min(92, source.y + 4),
      };
      const updated = [...curArrows, dup];
      return {
        ...prev,
        arrows: updated,
        activeArrowIndex: updated.length - 1,
      };
    });
    openMenuSection('arrows');
    showToast('Flèche dupliquée !', 'success');
  };

  // Validate currently selected object (null if nothing is selected)
  const curFocusesForSelection =
    settings.focuses && settings.focuses.length > 0 ? settings.focuses : [settings.focus];
  const curArrowsForSelection = settings.arrows || [];

  const validSelectedObject: { kind: 'zone' | 'arrow'; index: number } | null =
    selectedObject?.kind === 'arrow'
      ? curArrowsForSelection[selectedObject.index]?.enabled
        ? selectedObject
        : null
      : selectedObject?.kind === 'zone'
      ? curFocusesForSelection[selectedObject.index]?.enabled
        ? selectedObject
        : null
      : null;

  const effectiveSelectedObjectType: 'zone' | 'arrow' | null = validSelectedObject?.kind ?? null;
  const canDeleteSelected = validSelectedObject !== null;

  const handleDeleteSelectedObject = () => {
    if (isExporting || isPreviewModalOpen || !validSelectedObject) return;
    if (validSelectedObject.kind === 'arrow') {
      handleRemoveArrow(validSelectedObject.index);
      return;
    }
    if (validSelectedObject.kind === 'zone') {
      handleRemoveFocusZone(validSelectedObject.index);
    }
  };

  // Delete / Backspace keyboard shortcut to delete ONLY the currently selected canvas object
  useEffect(() => {
    const handleDeleteKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)
      ) {
        return;
      }
      if (isExporting || isPreviewModalOpen) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (!canDeleteSelected) return;
        e.preventDefault();
        handleDeleteSelectedObject();
      }
    };

    window.addEventListener('keydown', handleDeleteKeyDown);
    return () => window.removeEventListener('keydown', handleDeleteKeyDown);
  });

  const canUndo = historyPast.length > 0;
  const canRedo = historyFuture.length > 0;

  const handleUndo = useCallback(() => {
    if (historyPast.length === 0) return;
    flushHistoryGesture();
    const targetSnap = historyPast[historyPast.length - 1];
    const currentSnap = cloneEditorSnapshot(lastStableSnapshotRef.current);

    isApplyingHistoryRef.current = true;
    setHistoryPast((prev) => prev.slice(0, -1));
    setHistoryFuture((prev) => [...prev.slice(-49), currentSnap]);
    setSettings(targetSnap.settings);
    setCurrentImageSrc(targetSnap.currentImageSrc);
    setGuides(targetSnap.guides);
    setSelectedObject(targetSnap.selectedObject);
    showToast('Dernière action annulée', 'info');
  }, [historyPast, flushHistoryGesture]);

  const handleRedo = useCallback(() => {
    if (historyFuture.length === 0) return;
    flushHistoryGesture();
    const targetSnap = historyFuture[historyFuture.length - 1];
    const currentSnap = cloneEditorSnapshot(lastStableSnapshotRef.current);

    isApplyingHistoryRef.current = true;
    setHistoryFuture((prev) => prev.slice(0, -1));
    setHistoryPast((prev) => [...prev.slice(-49), currentSnap]);
    setSettings(targetSnap.settings);
    setCurrentImageSrc(targetSnap.currentImageSrc);
    setGuides(targetSnap.guides);
    setSelectedObject(targetSnap.selectedObject);
    showToast('Action rétablie', 'info');
  }, [historyFuture, flushHistoryGesture]);

  // Photoshop-style Undo (Ctrl/Cmd+Z or Ctrl/Cmd+Alt+Z) & Redo (Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y) keyboard shortcuts
  useEffect(() => {
    const handleHistoryKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)
      ) {
        return;
      }
      if (isExporting || isPreviewModalOpen) return;

      const isMod = e.ctrlKey || e.metaKey;
      if (!isMod) return;

      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        if (canUndo) handleUndo();
      } else if (!e.altKey && ((key === 'z' && e.shiftKey) || (key === 'y' && !e.shiftKey))) {
        e.preventDefault();
        if (canRedo) handleRedo();
      }
    };

    window.addEventListener('keydown', handleHistoryKeyDown);
    return () => window.removeEventListener('keydown', handleHistoryKeyDown);
  }, [isExporting, isPreviewModalOpen, canUndo, canRedo, handleUndo, handleRedo]);

  const handleImportImage = (file: File) => {
    flushHistoryGesture();
    const isImage = file.type.startsWith('image/') || file.name.toLowerCase().endsWith('.svg');
    if (!isImage) {
      showToast('Veuillez sélectionner un fichier image valide (PNG, JPG, SVG, WebP...).', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      if (typeof e.target?.result === 'string') {
        const rawDataUrl = e.target.result;
        // Normalize image to standard sRGB 24-bit at full native resolution
        // (Solves the Display P3 48-bit color profile and sub-sampling blur in Chromium)
        const img = new Image();
        img.onload = () => {
          try {
            const normCanvas = document.createElement('canvas');
            normCanvas.width = img.naturalWidth;
            normCanvas.height = img.naturalHeight;
            const ctx = normCanvas.getContext('2d', { colorSpace: 'srgb', willReadFrequently: true });
            if (ctx) {
              ctx.imageSmoothingEnabled = true;
              ctx.imageSmoothingQuality = 'high';
              ctx.drawImage(img, 0, 0);
              const normalizedDataUrl = normCanvas.toDataURL('image/png');
              setCurrentImageSrc(normalizedDataUrl);
              setSettings((prev) => ({
                ...prev,
                screenshotRadius: prev.screenshotRadius === 0 ? 15 : prev.screenshotRadius,
              }));
              showToast(`Capture importée en haute netteté (${img.naturalWidth}×${img.naturalHeight} px, sRGB) !`, 'success');
              return;
            }
          } catch {
            // Fallback to original DataURL
          }
          setCurrentImageSrc(rawDataUrl);
          setSettings((prev) => ({
            ...prev,
            screenshotRadius: prev.screenshotRadius === 0 ? 15 : prev.screenshotRadius,
          }));
          showToast('Image importée avec succès !', 'success');
        };
        img.onerror = () => {
          setCurrentImageSrc(rawDataUrl);
          showToast('Image importée avec succès !', 'success');
        };
        img.src = rawDataUrl;
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSelectSample = (sampleId: string) => {
    flushHistoryGesture();
    const sample = SAMPLE_IMAGES.find((s) => s.id === sampleId);
    if (sample) {
      setCurrentImageSrc(sample.dataUrl);
      showToast(`Exemple « ${sample.name} » chargé`, 'info');
    }
  };

  const handleReset = () => {
    flushHistoryGesture();
    setSettings(JSON.parse(JSON.stringify(DEFAULT_SETTINGS)));
    setCurrentImageSrc(SAMPLE_IMAGES[0].dataUrl);
    setGuides([]);
    setSelectedObject(null);
    setZoom(1.0);
    setPan({ x: 0, y: 0 });
    setShowHandles(true);
    setShowRulers(true);
    setIsHandToolActive(false);
    setPreviewWidthPx(null);
    setControlsWidthPx(null);
    showToast('Tout a été réinitialisé (Ctrl+Z pour annuler).', 'info');
  };

  // Drag & drop whole page support
  const handlePageDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOverPage(true);
  };

  const handlePageDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOverPage(false);
  };

  const handlePageDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOverPage(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleImportImage(e.dataTransfer.files[0]);
    }
  };

  // High Fidelity Bicubic Sharper Canvas Generator (100% clean, no white or black edge artifacts)
  const renderFallbackCanvas = async (scaleMultiplier: number): Promise<string> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const padBase = settings.padding || 0;
        const imgAspect = (img.naturalWidth && img.naturalHeight)
          ? (img.naturalWidth / img.naturalHeight)
          : (204 / 490);

        let innerWBase: number;
        let innerHBase: number;
        let totalBaseW: number;
        let totalBaseH: number;

        if (settings.exportFormat === 'width_custom') {
          const targetTotalW = Math.max(80, settings.exportCustomWidth || 300);
          innerWBase = Math.max(40, targetTotalW - padBase * 2);
          innerHBase = Math.max(40, Math.round(innerWBase / imgAspect));
          totalBaseW = innerWBase + padBase * 2;
          totalBaseH = innerHBase + padBase * 2;
        } else {
          // Target total height based on format preset
          const targetTotalH = settings.exportFormat === 'height_490'
            ? 490
            : settings.exportFormat === 'height_450'
              ? 450
              : (settings.exportCustomHeight || 490);
          innerHBase = Math.max(50, targetTotalH - padBase * 2);
          innerWBase = Math.round(innerHBase * imgAspect);
          totalBaseW = innerWBase + padBase * 2;
          totalBaseH = innerHBase + padBase * 2;
        }

        const targetScale = scaleMultiplier;
        const targetW = Math.max(1, Math.round(totalBaseW * targetScale));
        const targetH = Math.max(1, Math.round(totalBaseH * targetScale));

        // Vector & Stroke Anti-Aliasing via Super-Sampled Anti-Aliasing (SSAA):
        // When exporting at standard or compact formats (such as the required height 450px format),
        // drawing curved strokes (pills, circles, rounded corners) directly on a 1x canvas
        // causes harsh stair-stepping (crénelage) because the low-resolution pixel grid
        // only offers a few discrete pixels along the curve.
        // By rendering vector contours, focus borders, cutouts, and images inside a high-density
        // buffer (target minimum ~1800px height) and then downscaling via multi-pass bicubic
        // area-averaging, we completely eliminate aliasing/crénelage on curves while strictly
        // preserving the EXACT target dimensions and export format requested by the user.
        const oversample = Math.max(1, Math.min(4, Math.ceil(1800 / Math.max(1, targetW, targetH))));
        const effectiveScale = targetScale * oversample;

        const frameW = targetW * oversample;
        const frameH = targetH * oversample;
        const pad = padBase * effectiveScale;
        const innerW = innerWBase * effectiveScale;
        const innerH = innerHBase * effectiveScale;
        const allFocuses = settings.focuses && settings.focuses.length > 0 ? settings.focuses : [settings.focus];

        const canvas = document.createElement('canvas');
        canvas.width = Math.round(frameW);
        canvas.height = Math.round(frameH);
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }

        // Configure Bicubic High Quality Resampling (Native Browser Bicubic)
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        // 1. Draw Container Background (Transparent, Solid or Gradient)
        if (settings.bgType === 'solid') {
          ctx.save();
          ctx.fillStyle = settings.bgColor || '#ffffff';
          ctx.beginPath();
          ctx.roundRect(0, 0, frameW, frameH, (settings.borderRadius || 0) * effectiveScale);
          ctx.fill();
          ctx.restore();
        } else if (settings.bgType === 'gradient') {
          ctx.save();
          const gradientStyle = createLinearGradientFromCss(
            ctx,
            settings.bgGradient || 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
            frameW,
            frameH
          );
          ctx.fillStyle = gradientStyle;
          ctx.beginPath();
          ctx.roundRect(0, 0, frameW, frameH, (settings.borderRadius || 0) * effectiveScale);
          ctx.fill();
          ctx.restore();
        }

        // 2. Draw Screenshot Drop Shadow if enabled (exact boundary matching CSS box-shadow)
        const sRadius = (settings.screenshotRadius || 0) * effectiveScale;
        const shadowEnabled = settings.shadowSettings
          ? settings.shadowSettings.enabled
          : settings.shadow && settings.shadow !== 'none';

        if (shadowEnabled) {
          const shadowConf = settings.shadowSettings || {
            color: '#000000',
            opacity: 0.50,
            offsetX: 2,
            offsetY: 3,
            blur: 9,
          };
          const hex = (shadowConf.color || '#000000').replace('#', '');
          const r = parseInt(hex.substring(0, 2), 16) || 0;
          const g = parseInt(hex.substring(2, 4), 16) || 0;
          const b = parseInt(hex.substring(4, 6), 16) || 0;
          const opacity = shadowConf.opacity ?? 0.50;
          const shadowBlur = (shadowConf.blur ?? 9) * effectiveScale;
          const shadowOffsetX = (shadowConf.offsetX ?? 2) * effectiveScale;
          const shadowOffsetY = (shadowConf.offsetY ?? 3) * effectiveScale;

          // CSS box-shadow standard: The shadow is cast strictly OUTSIDE the border-box.
          // To prevent any solid black fill or shadow bleed under the screenshot (which caused
          // a dark outline / "liseré noir" along edges and rounded corners):
          // 1. Clip out the screenshot interior using 'evenodd' winding rule on a surrounding box.
          // 2. Cast the shadow from geometry shifted far offscreen so only the soft shadow is drawn.
          ctx.save();
          ctx.beginPath();
          const margin = shadowBlur * 4 + 200;
          ctx.rect(-margin, -margin, frameW + margin * 2, frameH + margin * 2);
          ctx.roundRect(pad, pad, innerW, innerH, sRadius);
          ctx.clip('evenodd');

          const shiftX = 10000;
          ctx.shadowColor = `rgba(${r}, ${g}, ${b}, ${opacity})`;
          ctx.shadowOffsetX = shadowOffsetX + shiftX;
          ctx.shadowOffsetY = shadowOffsetY;
          ctx.shadowBlur = shadowBlur;

          ctx.beginPath();
          ctx.roundRect(pad - shiftX, pad, innerW, innerH, sRadius);
          ctx.fillStyle = '#000000';
          ctx.fill();
          ctx.restore();
        }

        // 3. Composite Screenshot (Base Image + Focus Brightness + Blur Zones) onto an offscreen canvas
        const screenCompCanvas = document.createElement('canvas');
        screenCompCanvas.width = Math.max(1, Math.round(innerW));
        screenCompCanvas.height = Math.max(1, Math.round(innerH));
        const scCtx = screenCompCanvas.getContext('2d', { willReadFrequently: true });

        if (scCtx) {
          scCtx.imageSmoothingEnabled = true;
          scCtx.imageSmoothingQuality = 'high';

          const focusCutoutZones = allFocuses.filter((f) => f.enabled && f.mode !== 'blur');
          const blurZones = allFocuses.filter((f) => f.enabled && f.mode === 'blur');
          const belowBlurZones = blurZones.filter((f) => f.blurLayerOrder === 'below');
          const belowDimmingBlurZones = blurZones.filter((f) => f.blurLayerOrder === 'below_dimming');
          const aboveBlurZones = blurZones.filter(
            (f) => f.blurLayerOrder !== 'below' && f.blurLayerOrder !== 'below_dimming'
          );

          const drawBlurZones = (zonesToDraw: FocusRect[]) => {
            for (const f of zonesToDraw) {
              const bExactX = (innerW * f.x) / 100;
              const bExactY = (innerH * f.y) / 100;
              const bExactW = (innerW * f.width) / 100;
              const bExactH = (innerH * f.height) / 100;
              if (bExactW <= 1 || bExactH <= 1) continue;

              const blurPx = Math.max(1, Math.round((f.blurAmount ?? 10) * (effectiveScale / 1.5 || 1)));

              // Extract localized patch from the current composited screenshot with bleed & edge-clamping
              const bleed = Math.min(360, Math.max(24, Math.ceil(blurPx * 3) + 6));
              const cropX0 = Math.max(0, Math.floor(bExactX - bleed));
              const cropY0 = Math.max(0, Math.floor(bExactY - bleed));
              const cropX1 = Math.min(screenCompCanvas.width, Math.ceil(bExactX + bExactW + bleed));
              const cropY1 = Math.min(screenCompCanvas.height, Math.ceil(bExactY + bExactH + bleed));
              const cropW = cropX1 - cropX0;
              const cropH = cropY1 - cropY0;
              if (cropW <= 1 || cropH <= 1) continue;

              const blurredPatchCanvas = createEdgeClampedBlurredPatch(
                screenCompCanvas,
                cropX0,
                cropY0,
                cropW,
                cropH,
                blurPx
              );

              let bRadius = Math.min(bExactW / 2, bExactH / 2, (f.radius ?? 8) * effectiveScale);
              if (f.shape === 'pill' || f.shape === 'circle') {
                bRadius = Math.min(bExactW, bExactH) / 2;
              } else if (f.shape === 'rectangle') {
                bRadius = 0;
              }

              scCtx.save();
              scCtx.beginPath();
              if (f.shape === 'circle') {
                scCtx.ellipse(
                  bExactX + bExactW / 2,
                  bExactY + bExactH / 2,
                  bExactW / 2,
                  bExactH / 2,
                  0,
                  0,
                  Math.PI * 2
                );
              } else {
                scCtx.roundRect(bExactX, bExactY, bExactW, bExactH, bRadius);
              }
              scCtx.clip();

              scCtx.globalAlpha = f.blurOpacity ?? 1.0;
              scCtx.drawImage(blurredPatchCanvas, cropX0, cropY0);

              if (f.blurStyle === 'dark') {
                scCtx.fillStyle = 'rgba(0, 0, 0, 0.35)';
                scCtx.fill();
              } else if (f.blurStyle === 'frost') {
                scCtx.fillStyle = 'rgba(255, 255, 255, 0.30)';
                scCtx.fill();
              }
              scCtx.restore();
            }
          };

          // A.1 Draw base image with optional edge-clamped background blur
          if (settings.backgroundBlur && settings.backgroundBlur > 0) {
            const bgBlurPx = (settings.backgroundBlur * effectiveScale) / 2;
            const blurredBgCanvas = createEdgeClampedBlurredCanvas(
              img,
              screenCompCanvas.width,
              screenCompCanvas.height,
              bgBlurPx
            );
            scCtx.drawImage(blurredBgCanvas, 0, 0, innerW, innerH);
          } else {
            scCtx.drawImage(img, 0, 0, innerW, innerH);
          }

          // A.2 Draw Blur Zones positioned BELOW Focus (inactive inside overlapping focus cutouts)
          if (belowBlurZones.length > 0) {
            drawBlurZones(belowBlurZones);
          }

          // A.3 Restore crisp unblurred cutouts for active focus zones (overrides backgroundBlur & below-focus blur)
          if (
            focusCutoutZones.length > 0 &&
            ((settings.backgroundBlur && settings.backgroundBlur > 0) || belowBlurZones.length > 0)
          ) {
            scCtx.save();
            scCtx.beginPath();
            for (const f of focusCutoutZones) {
              const imgFocusX = (innerW * f.x) / 100;
              const imgFocusY = (innerH * f.y) / 100;
              const imgFocusW = (innerW * f.width) / 100;
              const imgFocusH = (innerH * f.height) / 100;

              let fr = Math.min(imgFocusH / 2, (f.radius || 12) * effectiveScale);
              if (f.shape === 'pill' || f.shape === 'circle') {
                fr = Math.min(imgFocusW, imgFocusH) / 2;
              } else if (f.shape === 'rectangle') {
                fr = 0;
              }

              if (f.shape === 'circle') {
                scCtx.moveTo(imgFocusX + imgFocusW, imgFocusY + imgFocusH / 2);
                scCtx.ellipse(
                  imgFocusX + imgFocusW / 2,
                  imgFocusY + imgFocusH / 2,
                  imgFocusW / 2,
                  imgFocusH / 2,
                  0,
                  0,
                  Math.PI * 2
                );
              } else {
                scCtx.roundRect(imgFocusX, imgFocusY, imgFocusW, imgFocusH, fr);
              }
            }
            scCtx.clip();
            scCtx.drawImage(img, 0, 0, innerW, innerH);
            scCtx.restore();
          }

          // A.4 Draw Blur Zones positioned BELOW Background Dimming Veil (active inside focus, dimmed outside)
          if (belowDimmingBlurZones.length > 0) {
            drawBlurZones(belowDimmingBlurZones);
          }

          // B. Draw Dimming Veil: cut out ONLY active FOCUS (non-blur) zones so focus zones stay 100% bright
          if (settings.screenshotOpacity < 1.0) {
            scCtx.beginPath();
            // Outer bounds with bleed
            scCtx.rect(-2, -2, innerW + 4, innerH + 4);

            for (const f of focusCutoutZones) {
              const imgFocusX = (innerW * f.x) / 100;
              const imgFocusY = (innerH * f.y) / 100;
              const imgFocusW = (innerW * f.width) / 100;
              const imgFocusH = (innerH * f.height) / 100;

              let fr = Math.min(imgFocusH / 2, (f.radius || 12) * effectiveScale);
              if (f.shape === 'pill' || f.shape === 'circle') {
                fr = Math.min(imgFocusW, imgFocusH) / 2;
              } else if (f.shape === 'rectangle') {
                fr = 0;
              }

              if (f.shape === 'circle') {
                scCtx.moveTo(imgFocusX + imgFocusW, imgFocusY + imgFocusH / 2);
                scCtx.ellipse(
                  imgFocusX + imgFocusW / 2,
                  imgFocusY + imgFocusH / 2,
                  imgFocusW / 2,
                  imgFocusH / 2,
                  0,
                  0,
                  Math.PI * 2
                );
              } else {
                scCtx.roundRect(imgFocusX, imgFocusY, imgFocusW, imgFocusH, fr);
              }
            }

            scCtx.fillStyle = settings.dimmingType === 'light' 
              ? `rgba(255, 255, 255, ${1 - settings.screenshotOpacity})`
              : `rgba(0, 0, 0, ${1 - settings.screenshotOpacity})`;
            scCtx.fill('evenodd');
          }

          // C. Draw Selective Localized Blur Zones positioned ABOVE Focus (effective inside overlapping focus zones)
          if (aboveBlurZones.length > 0) {
            drawBlurZones(aboveBlurZones);
          }

          // D. Draw the composited screenshot onto the main frame canvas with rounded corner clipping
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(pad, pad, innerW, innerH, sRadius);
          ctx.clip();
          ctx.drawImage(screenCompCanvas, pad, pad, innerW, innerH);
          ctx.restore();
        }

        // Downscale the background, screenshot, and shadow composite to target dimensions
        const finalCanvas = document.createElement('canvas');
        finalCanvas.width = targetW;
        finalCanvas.height = targetH;
        const finalCtx = finalCanvas.getContext('2d');
        if (!finalCtx) {
          resolve(canvas.toDataURL('image/png'));
          return;
        }

        finalCtx.imageSmoothingEnabled = true;
        finalCtx.imageSmoothingQuality = 'high';

        if (oversample === 4) {
          // 2-pass step-down (4x -> 2x -> 1x) to achieve maximum edge smoothness and optical sharpness for image & shadows
          const midW = Math.max(1, Math.round(targetW * 2));
          const midH = Math.max(1, Math.round(targetH * 2));
          const midCanvas = document.createElement('canvas');
          midCanvas.width = midW;
          midCanvas.height = midH;
          const midCtx = midCanvas.getContext('2d');
          if (midCtx) {
            midCtx.imageSmoothingEnabled = true;
            midCtx.imageSmoothingQuality = 'high';
            midCtx.drawImage(canvas, 0, 0, midW, midH);
            finalCtx.drawImage(midCanvas, 0, 0, targetW, targetH);
          } else {
            finalCtx.drawImage(canvas, 0, 0, targetW, targetH);
          }
        } else if (oversample > 1) {
          finalCtx.drawImage(canvas, 0, 0, targetW, targetH);
        } else {
          finalCtx.drawImage(canvas, 0, 0, targetW, targetH);
        }

        // 4. Draw Focus Borders with razor-sharp pixel precision directly on the final canvas
        // (Bypasses downscale resampling blur, guaranteeing 100% solid opacity with zero color bleed on horizontal lines)
        const outPad = padBase * targetScale;
        const outInnerW = innerWBase * targetScale;
        const outInnerH = innerHBase * targetScale;

        for (const f of allFocuses) {
          if (f.enabled && f.showBorder) {
            const rawX = outPad + (outInnerW * f.x) / 100;
            const rawY = outPad + (outInnerH * f.y) / 100;
            const rawW = (outInnerW * f.width) / 100;
            const rawH = (outInnerH * f.height) / 100;

            const bWidth = Math.max(1, Math.round((f.borderWidth || 2) * targetScale));

            // Subpixel grid alignment:
            // Odd stroke widths (1, 3, 5px) require a 0.5px path offset to center on exact pixel lines.
            // Even stroke widths (2, 4px) align natively to integer coordinates with zero anti-aliasing blur.
            const pixelOffset = bWidth % 2 === 1 ? 0.5 : 0;
            const boxX = Math.round(rawX) + pixelOffset;
            const boxY = Math.round(rawY) + pixelOffset;
            const boxW = Math.round(rawW);
            const boxH = Math.round(rawH);

            let boxR = Math.min(boxH / 2, (f.radius || 12) * targetScale);
            if (f.shape === 'pill' || f.shape === 'circle') {
              boxR = Math.min(boxW, boxH) / 2;
            } else if (f.shape === 'rectangle') {
              boxR = 0;
            }

            finalCtx.save();
            finalCtx.imageSmoothingEnabled = true;
            finalCtx.imageSmoothingQuality = 'high';

            finalCtx.beginPath();
            if (f.shape === 'circle') {
              finalCtx.ellipse(
                boxX + boxW / 2,
                boxY + boxH / 2,
                boxW / 2,
                boxH / 2,
                0,
                0,
                Math.PI * 2
              );
            } else {
              finalCtx.roundRect(boxX, boxY, boxW, boxH, boxR);
            }
            finalCtx.strokeStyle = f.borderColor || '#cc0000';
            finalCtx.lineWidth = bWidth;
            finalCtx.lineJoin = 'round';
            finalCtx.lineCap = 'round';
            if (f.borderStyle === 'dashed') {
              finalCtx.setLineDash([4 * targetScale, 4 * targetScale]);
            }
            finalCtx.stroke();
            finalCtx.restore();
          }
        }

        // 5. Draw Arrow Annotations directly on the final canvas
        if (settings.arrows && settings.arrows.length > 0) {
          for (const arrow of settings.arrows) {
            if (!arrow.enabled) continue;
            const arrowCenterX = outPad + (outInnerW * arrow.x) / 100;
            const arrowCenterY = outPad + (outInnerH * arrow.y) / 100;

            drawArrowShape(
              finalCtx,
              arrowCenterX,
              arrowCenterY,
              arrow.size || 40,
              arrow.thickness || 7,
              arrow.headWidth || 16,
              arrow.headLength || 15,
              arrow.rotation ?? 180,
              arrow.color || '#cc0000',
              arrow.opacity ?? 1.0,
              arrow.hasShadow ?? false,
              targetScale,
              arrow.cornerRadius ?? 0,
              arrow.roundedTail !== false
            );
          }
        }

        resolve(finalCanvas.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = currentImageSrc;
    });
  };

  // Helper to compute effective pixelRatio to achieve homothetic target dimension with high DPI
  const getHomotheticPixelRatio = (baseScale: number): number => {
    if (!previewFrameRef.current) return Math.max(2, baseScale);
    const currentElemH = previewFrameRef.current.offsetHeight || 450;
    const currentElemW = previewFrameRef.current.offsetWidth || 230;

    let homotheticRatio = 1.0;
    if (settings.exportFormat === 'height_490') {
      homotheticRatio = 490 / currentElemH;
    } else if (settings.exportFormat === 'height_450') {
      homotheticRatio = 450 / currentElemH;
    } else if (settings.exportFormat === 'custom') {
      homotheticRatio = (settings.exportCustomHeight || 490) / currentElemH;
    } else if (settings.exportFormat === 'width_custom') {
      homotheticRatio = (settings.exportCustomWidth || 300) / currentElemW;
    }

    return Math.max(1, homotheticRatio * (baseScale || 2));
  };

  // High quality PNG Export with support for Destination Folder Selection
  const handleExportPng = async (chooseDirectory = false) => {
    if (!previewFrameRef.current) return;
    setIsExporting(true);

    try {
      await new Promise((r) => setTimeout(r, 60));
      const baseScale = settings.exportScale || 2;
      
      // Generate pixel-perfect high resolution export using unified Canvas 2D engine
      const dataUrl = await renderFallbackCanvas(baseScale);
      const res = await fetch(dataUrl);
      const blob: Blob = await res.blob();

      if (!blob) {
        throw new Error('Impossible de générer le fichier image');
      }

      let sanitizedName = (settings.exportFileName || 'focusframe-export').trim();
      if (!sanitizedName) sanitizedName = `screenshot-focus-${Date.now()}`;
      if (!sanitizedName.toLowerCase().endsWith('.png')) {
        sanitizedName += '.png';
      }
      const exportFilename = sanitizedName;

      // If directory picker requested, attempt File System Access API (showSaveFilePicker or showDirectoryPicker)
      let savedViaPicker = false;
      if (chooseDirectory && typeof window !== 'undefined') {
        // 1. Try showSaveFilePicker (Native OS "Save As" Dialog allowing folder navigation & file naming)
        if ('showSaveFilePicker' in window) {
          try {
            const handle = await (window as any).showSaveFilePicker({
              suggestedName: exportFilename,
              types: [
                {
                  description: 'Image PNG (*.png)',
                  accept: { 'image/png': ['.png'] },
                },
              ],
            });
            const writable = await handle.createWritable();
            await writable.write(blob);
            await writable.close();
            savedViaPicker = true;
            showToast(`Image « ${exportFilename} » enregistrée dans le dossier choisi !`, 'success');
          } catch (pickerErr: any) {
            if (pickerErr.name === 'AbortError') {
              // User cancelled the file picker dialog
              setIsExporting(false);
              return;
            }
            console.warn('showSaveFilePicker error or blocked by iframe environment:', pickerErr);
          }
        }

        // 2. Try showDirectoryPicker if showSaveFilePicker failed or wasn't supported
        if (!savedViaPicker && 'showDirectoryPicker' in window) {
          try {
            const dirHandle = await (window as any).showDirectoryPicker({
              mode: 'readwrite',
            });
            const fileHandle = await dirHandle.getFileHandle(exportFilename, { create: true });
            const writable = await fileHandle.createWritable();
            await writable.write(blob);
            await writable.close();
            savedViaPicker = true;
            showToast(`Image « ${exportFilename} » enregistrée avec succès dans le dossier sélectionné !`, 'success');
          } catch (dirErr: any) {
            if (dirErr.name === 'AbortError') {
              setIsExporting(false);
              return;
            }
            console.warn('showDirectoryPicker error or blocked by iframe:', dirErr);
          }
        }
      }

      if (!savedViaPicker) {
        const objectUrl = URL.createObjectURL(blob);
        const downloadLink = document.createElement('a');
        downloadLink.download = exportFilename;
        downloadLink.href = objectUrl;
        downloadLink.click();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);

        if (chooseDirectory) {
          showToast(
            `Fichier « ${exportFilename} » téléchargé ! Note : Dans l'aperçu web, ouvrez l'application dans un nouvel onglet ou activez « Toujours demander l'emplacement » dans Chrome pour choisir le dossier.`,
            'info'
          );
        } else {
          showToast(`PNG « ${exportFilename} » exporté en haute qualité !`, 'success');
        }
      }
    } catch (err) {
      console.error('Erreur lors de l\'export PNG:', err);
      showToast('Échec lors de l\'exportation de l\'image.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  // Copy to Clipboard
  const handleCopyClipboard = async () => {
    if (!previewFrameRef.current) return;
    setIsExporting(true);

    try {
      await new Promise((r) => setTimeout(r, 60));
      const baseScale = settings.exportScale || 2;
      
      const dataUrl = await renderFallbackCanvas(baseScale);
      const res = await fetch(dataUrl);
      const blob = await res.blob();

      if (blob && navigator.clipboard && window.ClipboardItem) {
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': blob }),
        ]);
        setCopiedSuccess(true);
        showToast('Image copiée en haute définition dans le presse-papier !', 'success');
        setTimeout(() => setCopiedSuccess(false), 3000);
      } else {
        throw new Error('Clipboard API non disponible');
      }
    } catch (err) {
      console.error('Erreur de copie:', err);
      showToast('Presse-papier restreint. Utilisez « Exporter au format PNG ».', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      id="app-root"
      onDragOver={handlePageDragOver}
      onDragLeave={handlePageDragLeave}
      onDrop={handlePageDrop}
      className="min-h-screen bg-gradient-to-br from-slate-100 via-blue-50/40 to-indigo-50/50 text-slate-900 font-sans flex flex-col relative selection:bg-blue-500/20 selection:text-blue-900"
    >

      {/* Drag Over Overlay */}
      {isDragOverPage && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-md flex flex-col items-center justify-center text-white pointer-events-none">
          <div className="p-8 bg-white/15 rounded-3xl border border-white/30 text-center flex flex-col items-center gap-3 shadow-2xl backdrop-blur-2xl">
            <Focus className="w-12 h-12 animate-bounce text-white" />
            <p className="text-lg font-bold">Déposez votre capture d'écran ici</p>
            <p className="text-xs text-white/80">Supporte PNG, JPG, WEBP, SVG</p>
          </div>
        </div>
      )}

      {/* App Header with macOS Smoked Glass finish */}
      <header className="h-14 border-b border-black/[0.06] px-6 flex items-center justify-between bg-white/40 backdrop-blur-2xl shrink-0 sticky top-0 z-30 shadow-[0_1px_3px_0_rgba(0,0,0,0.02),inset_0_1px_0_rgba(255,255,255,0.8)]">
        <div className="flex items-center gap-4">
          {/* macOS Window Traffic Lights */}
          <div className="flex items-center gap-1.5" title="macOS Window Controls">
            <span className="w-3 h-3 rounded-full bg-[#ff5f56] border border-[#e0443e]/80 inline-block shadow-2xs hover:opacity-80 cursor-pointer transition-opacity" />
            <span className="w-3 h-3 rounded-full bg-[#ffbd2e] border border-[#dea123]/80 inline-block shadow-2xs hover:opacity-80 cursor-pointer transition-opacity" />
            <span className="w-3 h-3 rounded-full bg-[#27c93f] border border-[#1aab29]/80 inline-block shadow-2xs hover:opacity-80 cursor-pointer transition-opacity" />
          </div>

          <div className="w-[1px] h-4 bg-slate-300/80 mx-0.5" />

          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-slate-900 flex items-center justify-center text-white shadow-xs">
              <Focus className="w-3.5 h-3.5" />
            </div>
            <span className="text-sm font-bold tracking-wider text-slate-900 uppercase">FOCUSFRAME</span>
          </div>

          <div className="w-[1px] h-4 bg-slate-300/80 mx-0.5" />

          {/* Lien Focus Studio Pro (ouvre dans le même onglet) */}
          <a
            id="btn-link-focus-studio-pro"
            href="https://focusstudiopro.vercel.app/"
            target="_self"
            rel="noopener noreferrer"
            title="Accéder à Focus Studio Pro"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-800 bg-white/80 hover:bg-white hover:text-blue-600 border border-black/[0.08] hover:border-blue-400/50 shadow-2xs hover:shadow-xs transition-all cursor-pointer"
          >
            <span>Focus Studio Pro</span>
            <ExternalLink className="w-3.5 h-3.5 text-slate-500 hover:text-blue-600 transition-colors" />
          </a>
        </div>

        {/* Workspace Layout Mode, Panel Width Controls & Compact Shortcuts Menu */}
        <div className="flex items-center gap-2">
          {/* Compact Clickable Shortcuts Popover in Header */}
          <div ref={shortcutsMenuRef} className="relative">
            <button
              type="button"
              id="btn-shortcuts-popover"
              onClick={() => setIsShortcutsOpen((prev) => !prev)}
              aria-expanded={isShortcutsOpen}
              aria-haspopup="true"
              title="Afficher les raccourcis clavier et souris"
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border shadow-2xs transition-all cursor-pointer ${
                isShortcutsOpen
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'text-slate-700 bg-white/75 hover:bg-white border-black/[0.08]'
              }`}
            >
              <Keyboard className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Raccourcis</span>
            </button>

            {isShortcutsOpen && (
              <div
                role="dialog"
                aria-label="Raccourcis clavier et navigation"
                className="absolute right-0 mt-2 w-80 rounded-xl bg-white/95 backdrop-blur-2xl border border-black/10 shadow-2xl p-3.5 z-50 text-xs text-slate-700"
              >
                <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-black/[0.06]">
                  <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                    <Keyboard className="w-3.5 h-3.5 text-slate-600" />
                    Raccourcis
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">Export PNG HD</span>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="text-[11px] font-semibold text-slate-500 mb-1.5">Objets</div>
                    <div className="space-y-1.5 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span>Déplacer (1px)</span>
                        <kbd className="px-1.5 py-0.5 bg-slate-100 border border-black/10 rounded font-mono text-[10px] text-slate-800">Flèches</kbd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span>Micro-précision (0.1px)</span>
                        <span className="flex items-center gap-1">
                          <kbd className="px-1.5 py-0.5 bg-slate-100 border border-black/10 rounded font-mono text-[10px] text-slate-800">Alt</kbd>
                          <span className="text-slate-400">+</span>
                          <kbd className="px-1.5 py-0.5 bg-slate-100 border border-black/10 rounded font-mono text-[10px] text-slate-800">Flèches</kbd>
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span>Supprimer la sélection</span>
                        <kbd className="px-1.5 py-0.5 bg-slate-100 border border-black/10 rounded font-mono text-[10px] text-slate-800">Suppr</kbd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span>Annuler / Rétablir</span>
                        <span className="flex items-center gap-1">
                          <kbd className="px-1.5 py-0.5 bg-slate-100 border border-black/10 rounded font-mono text-[10px] text-slate-800">Ctrl+Z</kbd>
                          <span className="text-slate-400">/</span>
                          <kbd className="px-1.5 py-0.5 bg-slate-100 border border-black/10 rounded font-mono text-[10px] text-slate-800">Ctrl+Shift+Z</kbd>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-black/[0.06]">
                    <div className="text-[11px] font-semibold text-slate-500 mb-1.5">Canevas</div>
                    <div className="space-y-1.5 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span>Naviguer dans la zone</span>
                        <span className="flex items-center gap-1">
                          <kbd className="px-1.5 py-0.5 bg-slate-100 border border-black/10 rounded font-mono text-[10px] text-slate-800">Molette</kbd>
                          <span className="text-slate-400">/</span>
                          <kbd className="px-1.5 py-0.5 bg-slate-100 border border-black/10 rounded font-mono text-[10px] text-slate-800">Espace</kbd>
                          <span className="text-slate-400">+ Clic</span>
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span>Outil Main</span>
                        <kbd className="px-1.5 py-0.5 bg-slate-100 border border-black/10 rounded font-mono text-[10px] text-slate-800">H</kbd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span>Zoomer / Dézoomer</span>
                        <span className="flex items-center gap-1">
                          <kbd className="px-1.5 py-0.5 bg-slate-100 border border-black/10 rounded font-mono text-[10px] text-slate-800">Alt</kbd>
                          <span className="text-slate-400">+</span>
                          <kbd className="px-1.5 py-0.5 bg-slate-100 border border-black/10 rounded font-mono text-[10px] text-slate-800">Molette</kbd>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="hidden md:flex items-center gap-2">
            {(previewWidthPx !== null || controlsWidthPx !== null) && (
              <button
                type="button"
                id="btn-reset-panel-widths"
                onClick={handleResetPanelWidths}
                title="Réinitialiser les largeurs personnalisées des panneaux"
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium text-slate-700 bg-white/75 hover:bg-white border border-black/[0.08] shadow-2xs transition-all cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Largeurs auto</span>
              </button>
            )}

            <div className="macos-segmented p-0.5 flex items-center gap-0.5" title="Mode d'affichage des panneaux">
              <button
                type="button"
                id="btn-mode-standard"
                onClick={() => setWorkspaceMode('standard')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-all cursor-pointer ${
                  workspaceMode === 'standard'
                    ? 'macos-segmented-item-active text-slate-900 font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Disposition standard côte à côte"
              >
                <Columns className="w-3 h-3" />
                <span>Standard</span>
              </button>
              <button
                type="button"
                id="btn-mode-wide"
                onClick={() => setWorkspaceMode('wide')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-all cursor-pointer ${
                  workspaceMode === 'wide'
                    ? 'macos-segmented-item-active text-slate-900 font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Mode Pleine largeur : utilise toute la largeur de l'écran"
              >
                <Maximize className="w-3 h-3" />
                <span>Pleine largeur</span>
              </button>
              <button
                type="button"
                id="btn-mode-stacked"
                onClick={() => setWorkspaceMode('stacked')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-all cursor-pointer ${
                  workspaceMode === 'stacked'
                    ? 'macos-segmented-item-active text-slate-900 font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Mode Empilé : prévisualisation au-dessus des paramètres (100% largeur libre)"
              >
                <Rows className="w-3 h-3" />
                <span>Empilé</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Photoshop-style Vertical Shape Toolbar (Global Floating Overlay with highest z-index) */}
      <PhotoshopToolbar
        focus={settings.focus}
        focuses={settings.focuses}
        activeFocusIndex={settings.activeFocusIndex}
        onUpdateFocus={handleUpdateFocus}
        onSelectActiveFocus={handleSelectActiveFocus}
        onAddFocusZone={handleAddFocusZone}
        onAddBlurZone={handleAddBlurZone}
        onDuplicateFocusZone={handleDuplicateFocusZone}
        onRemoveFocusZone={handleRemoveFocusZone}
        arrows={settings.arrows}
        activeArrowIndex={settings.activeArrowIndex}
        onAddArrow={handleAddArrow}
        onUpdateArrow={handleUpdateArrow}
        onSelectActiveArrow={handleSelectActiveArrow}
        onDuplicateArrow={handleDuplicateArrow}
        onRemoveArrow={handleRemoveArrow}
        screenW={screenDimensions.width}
        screenH={screenDimensions.height}
        containerRef={stageContainerRef}
        onSaveAs={() => {
          openMenuSection('export');
          handleExportPng(true);
        }}
        onPreviewExport={() => {
          openMenuSection('export');
          setIsPreviewModalOpen(true);
        }}
        showHandles={showHandles}
        onToggleShowHandles={() => {
          openMenuSection('focus');
          setShowHandles((prev) => {
            const next = !prev;
            showToast(next ? 'Poignées & repères activés' : 'Poignées & repères masqués (rendu épuré)', 'info');
            return next;
          });
        }}
        onOpenSection={openMenuSection}
        onRecenterView={handleResetZoomAndPan}
        isViewCentered={zoom === 1.0 && pan.x === 0 && pan.y === 0}
        onResetAll={handleReset}
      />

      {/* Main Workspace Layout */}
      <main
        className={`relative z-10 flex-1 w-full mx-auto p-3 sm:p-4 lg:p-5 flex flex-col ${
          workspaceMode === 'wide' || previewWidthPx !== null || controlsWidthPx !== null
            ? 'max-w-none overflow-x-auto'
            : 'max-w-[1760px]'
        } ${
          workspaceMode === 'stacked'
            ? 'gap-8 items-center'
            : 'lg:flex-row lg:items-start gap-5 lg:gap-0'
        }`}
      >
        {/* CENTER STAGE: Canvas Preview Workspace (macOS Window Panel) */}
        <section
          ref={previewSectionRef}
          id="preview-section"
          style={
            previewWidthPx !== null
              ? ({ '--preview-w': `${previewWidthPx}px` } as React.CSSProperties)
              : undefined
          }
          className={`flex flex-col items-center justify-between macos-window p-3.5 sm:p-4 lg:p-5 relative min-h-[760px] xl:min-h-[calc(100vh-5.5rem)] overflow-visible ${
            workspaceMode === 'stacked'
              ? previewWidthPx !== null
                ? 'w-full lg:w-[var(--preview-w)] shrink-0'
                : 'w-full'
              : previewWidthPx !== null
              ? 'w-full lg:w-[var(--preview-w)] lg:shrink-0'
              : 'w-full lg:flex-[8_1_0%] lg:min-w-0'
          }`}
        >
          {/* Left Edge Resize Handle */}
          <div
            onPointerDown={(e) => startPanelResize(e, 'preview-left')}
            onDoubleClick={() => setPreviewWidthPx(null)}
            title="Glisser pour élargir/réduire la scène à gauche (Double-clic pour réinitialiser)"
            className="hidden lg:flex absolute top-6 bottom-6 -left-1.5 w-3 cursor-ew-resize items-center justify-center group z-20"
          >
            <div
              className={`w-1 rounded-full transition-all ${
                resizingHandle === 'preview-left'
                  ? 'h-20 bg-blue-500 shadow-xs'
                  : 'h-12 bg-slate-300/0 group-hover:bg-blue-500/80'
              }`}
            />
          </div>

          {/* Right Edge Resize Handle */}
          <div
            onPointerDown={(e) => startPanelResize(e, 'preview-right')}
            onDoubleClick={() => setPreviewWidthPx(null)}
            title="Glisser pour élargir/réduire la scène à droite (Double-clic pour réinitialiser)"
            className="hidden lg:flex absolute top-6 bottom-6 -right-1.5 w-3 cursor-ew-resize items-center justify-center group z-20"
          >
            <div
              className={`w-1 rounded-full transition-all ${
                resizingHandle === 'preview-right'
                  ? 'h-20 bg-blue-500 shadow-xs'
                  : 'h-12 bg-slate-300/0 group-hover:bg-blue-500/80'
              }`}
            />
          </div>
          {/* Top Stage Header with Controls */}
          <div className="w-full flex flex-wrap items-center justify-between gap-3 mb-2.5 pb-2.5 border-b border-black/[0.06] text-xs">
            <div className="flex items-center gap-2 font-medium text-slate-800">
              <span className="font-semibold tracking-tight uppercase">Scène de Prévisualisation</span>
              <span className="text-[10px] px-2 py-0.5 bg-black/[0.04] border border-black/10 text-slate-600 rounded-md font-mono font-medium shadow-2xs">
                {screenDimensions.width} × {screenDimensions.height} px
              </span>
            </div>

            {/* Stage Toolbar: Zoom, Rulers & Guides (macOS Segmented Style) */}
            <div className="flex flex-wrap items-center gap-1.5 macos-segmented p-1 shadow-2xs">
              {/* Quick Preview Modal Button */}
              <button
                type="button"
                id="btn-quick-preview-modal"
                onClick={() => {
                  openMenuSection('export');
                  setIsPreviewModalOpen(true);
                }}
                title="Aperçu du rendu final avant export (Taille réelle HD)"
                className="flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-md font-medium text-blue-700 hover:text-blue-900 hover:bg-blue-50/80 transition-all cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-blue-600" />
                <span className="font-semibold">Aperçu HD</span>
              </button>

              <div className="w-[1px] h-4 bg-slate-300 mx-0.5" />

              {/* Toggle Rulers Button */}
              <button
                type="button"
                id="btn-toggle-rulers"
                onClick={() => setShowRulers((prev) => !prev)}
                title={showRulers ? 'Masquer les règles' : 'Afficher les règles de mesure'}
                className={`flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-md font-medium transition-all cursor-pointer ${
                  showRulers
                    ? 'macos-segmented-item-active text-slate-900 font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Ruler className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{showRulers ? 'Règles ON' : 'Règles'}</span>
              </button>

              {/* Guidelines Quick Add Buttons */}
              <div className="flex items-center gap-1 bg-white/80 px-2 py-0.5 rounded-md border border-black/10 shadow-2xs">
                <button
                  type="button"
                  id="btn-add-h-guide"
                  onClick={handleAddHorizontalGuide}
                  title="Ajouter un repère horizontal fin (ou glisser depuis la règle du haut)"
                  className="flex items-center gap-1 text-[10px] font-medium text-slate-700 hover:text-slate-900 px-1.5 py-0.5 rounded transition-all cursor-pointer"
                >
                  <Rows className="w-3 h-3 text-slate-700" />
                  <span>+ Repère H</span>
                </button>
                <button
                  type="button"
                  id="btn-add-v-guide"
                  onClick={handleAddVerticalGuide}
                  title="Ajouter un repère vertical fin (ou glisser depuis la règle de gauche)"
                  className="flex items-center gap-1 text-[10px] font-medium text-slate-700 hover:text-slate-900 px-1.5 py-0.5 rounded transition-all cursor-pointer"
                >
                  <Columns className="w-3 h-3 text-slate-700" />
                  <span>+ Repère V</span>
                </button>
                {guides.length > 0 && (
                  <button
                    type="button"
                    id="btn-clear-guides"
                    onClick={handleClearGuides}
                    title="Effacer tous les repères"
                    className="flex items-center gap-0.5 text-[10px] font-medium text-rose-600 hover:bg-rose-50 px-1.5 py-0.5 rounded transition-all cursor-pointer"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                    <span>({guides.length})</span>
                  </button>
                )}
              </div>

              <div className="w-[1px] h-4 bg-slate-300 mx-0.5" />

              {/* Hand Tool / Pan Mode Toggle Button */}
              <button
                type="button"
                id="btn-toggle-hand-tool"
                onClick={handleToggleHandTool}
                title={
                  isHandToolActive
                    ? 'Outil Main ACTIF : Déplacer le canevas au clic gauche (Raccourci: H ou Espace)'
                    : 'Outil Main : Déplacer le canevas au clic gauche (Raccourci: H ou Espace)'
                }
                className={`flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-md font-medium transition-all cursor-pointer ${
                  isHandToolActive
                    ? 'bg-blue-600 text-white font-semibold shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Hand className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Main</span>
              </button>

              <div className="w-[1px] h-4 bg-slate-300 mx-0.5" />

              {/* Compact Zoom Pill (- | 100% | +) */}
              <div className="flex items-center gap-1">
                <div
                  id="zoom-pill-control"
                  className="inline-flex items-center rounded-full bg-white/90 border border-black/10 px-1 py-0.5 shadow-2xs gap-0.5"
                >
                  <button
                    type="button"
                    id="btn-zoom-out"
                    onClick={handleZoomOut}
                    disabled={zoom <= 0.5}
                    title="Zoom arrière (min 50%)"
                    aria-label="Zoom arrière"
                    className="w-5 h-5 rounded-full flex items-center justify-center text-slate-700 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    id="btn-zoom-level"
                    onClick={handleResetZoomAndPan}
                    title="Niveau de zoom actuel (Cliquer pour recentrer à 100%)"
                    className="px-1.5 text-[10.5px] font-mono font-semibold text-slate-800 hover:text-slate-950 cursor-pointer tabular-nums min-w-[38px] text-center"
                  >
                    {Math.round(zoom * 100)}%
                  </button>
                  <button
                    type="button"
                    id="btn-zoom-in"
                    onClick={handleZoomIn}
                    disabled={zoom >= 5.0}
                    title="Zoom avant (max 500%)"
                    aria-label="Zoom avant"
                    className="w-5 h-5 rounded-full flex items-center justify-center text-slate-700 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>

                <div className="w-[1px] h-3.5 bg-slate-300 mx-0.5" />

                {/* Quick Toggle for Screenshot Radius (0px Droits vs 15px Arrondis Mobile) */}
                <button
                  type="button"
                  id="btn-quick-toggle-radius"
                  onClick={() => {
                    handleUpdateSettings({
                      screenshotRadius: (settings.screenshotRadius ?? 15) === 0 ? 15 : 0,
                    });
                    openMenuSection('container');
                  }}
                  title={
                    (settings.screenshotRadius ?? 15) === 0
                      ? 'Coins droits 90° nets (0px, sans rognage). Cliquer pour arrondir (15px).'
                      : 'Coins arrondis style smartphone (15px). Cliquer pour passer en coins droits nets (0px).'
                  }
                  className={`flex items-center gap-1.5 px-2 py-1 text-[11px] rounded-md font-medium transition-all cursor-pointer ${
                    (settings.screenshotRadius ?? 15) === 0
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white bg-slate-100/80 border border-black/5'
                  }`}
                >
                  {(settings.screenshotRadius ?? 15) === 0 ? (
                    <>
                      <Square className="w-3 h-3 text-emerald-400" />
                      <span className="text-[10px]">Angles droits (0px)</span>
                    </>
                  ) : (
                    <>
                      <Smartphone className="w-3 h-3 text-slate-500" />
                      <span className="text-[10px]">Coins arrondis (15px)</span>
                    </>
                  )}
                </button>

                <div className="w-[1px] h-3.5 bg-slate-300 mx-0.5" />

                {/* Full Reset Button */}
                <button
                  type="button"
                  id="btn-reset-all"
                  onClick={handleReset}
                  title="Tout réinitialiser (capture, zones, flèches, repères, vue et réglages)"
                  className="flex items-center gap-1 px-2 py-1 text-[11px] rounded-md font-medium text-rose-700 hover:text-rose-900 hover:bg-rose-50 transition-all cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span className="text-[10px] font-semibold">Tout réinitialiser</span>
                </button>
              </div>
            </div>
          </div>

          {/* Interactive Canvas Background with Grid Dots and Confined Pan/Zoom Viewport */}
          <div
            ref={stageContainerRef}
            id="canvas-pan-surface"
            onPointerDown={handleStagePointerDown}
            className={`w-full flex-1 flex flex-col items-stretch justify-center py-0 relative overflow-hidden select-none min-h-[640px] xl:min-h-[720px] touch-none overscroll-contain ${
              isSpacePressed || isHandToolActive
                ? isPanning
                  ? 'cursor-grabbing'
                  : 'cursor-grab'
                : zoom > 1.0 || pan.x !== 0 || pan.y !== 0
                ? isPanning
                  ? 'cursor-grabbing'
                  : 'cursor-grab'
                : ''
            }`}
          >
            {/* Container for the plan de travail (macOS Frosted Tile) */}
            <div className="relative z-10 w-full flex-1 flex flex-col items-center justify-center p-4 sm:p-6 lg:p-8 macos-card bg-canvas-dots max-w-none min-h-full">
              <PreviewCanvas
                settings={settings}
                imageSrc={currentImageSrc}
                onUpdateFocus={handleUpdateFocus}
                onSelectActiveFocus={handleSelectActiveFocus}
                arrows={settings.arrows}
                activeArrowIndex={settings.activeArrowIndex}
                onUpdateArrow={handleUpdateArrow}
                onSelectActiveArrow={handleSelectActiveArrow}
                onRemoveArrow={handleRemoveArrow}
                onDuplicateArrow={handleDuplicateArrow}
                selectedObjectType={effectiveSelectedObjectType}
                onDeselectObject={() => setSelectedObject(null)}
                previewRef={previewFrameRef}
                isExporting={isExporting}
                onDimensionsChange={setScreenDimensions}
                zoom={zoom}
                pan={pan}
                isSpacePressed={isSpacePressed}
                isHandToolActive={isHandToolActive}
                showRulers={showRulers}
                showHandles={showHandles}
                guides={guides}
                onUpdateGuides={setGuides}
              />
            </div>
          </div>

          {/* Info indicator outside the work area (#canvas-pan-surface) */}
          {(() => {
            const curFocusList =
              settings.focuses && settings.focuses.length > 0 ? settings.focuses : [settings.focus];
            const curActiveIdx = Math.max(
              0,
              Math.min(curFocusList.length - 1, settings.activeFocusIndex ?? 0)
            );
            const curActiveFocus = curFocusList[curActiveIdx] || settings.focus;
            const displayScreenW = Math.round((screenDimensions.width || 204) * (zoom || 1));
            const displayScreenH = Math.round((screenDimensions.height || 490) * (zoom || 1));
            const displayActiveWPx = Math.round((curActiveFocus.width / 100) * displayScreenW);
            const displayActiveHPx = Math.round((curActiveFocus.height / 100) * displayScreenH);

            return (
              <div
                id="preview-metrics-bar"
                className="w-full mt-2.5 flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium text-slate-400"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
                <span>
                  Screen :{' '}
                  <strong className="font-mono text-slate-600 font-semibold">
                    {displayScreenW} px × {displayScreenH} px
                  </strong>
                  {' | '}Focus ({curActiveFocus.name || `Zone ${curActiveIdx + 1}`}) :{' '}
                  <strong className="font-mono text-emerald-600 font-semibold">
                    {displayActiveWPx} px × {displayActiveHPx} px
                  </strong>
                  {' | '}Zones :{' '}
                  <strong className="font-mono text-blue-600 font-semibold">
                    {curFocusList.filter((f) => f.enabled).length}/{curFocusList.length}
                  </strong>
                  {settings.arrows && settings.arrows.length > 0 && (
                    <>
                      {' | '}Flèches :{' '}
                      <strong className="font-mono text-rose-600 font-semibold">
                        {settings.arrows.filter((a) => a.enabled).length}/{settings.arrows.length}
                      </strong>
                    </>
                  )}
                </span>
              </div>
            );
          })()}
        </section>

        {/* Central Interactive Splitter between Preview & Controls */}
        {workspaceMode !== 'stacked' && (
          <div
            onPointerDown={(e) => startPanelResize(e, 'split')}
            onDoubleClick={handleResetPanelWidths}
            title="Glisser pour ajuster le partage entre la scène et les paramètres (Double-clic pour réinitialiser)"
            className="hidden lg:flex w-6 shrink-0 self-stretch items-center justify-center cursor-col-resize group select-none"
          >
            <div
              className={`w-1 rounded-full transition-all ${
                resizingHandle === 'split'
                  ? 'h-24 bg-blue-500 shadow-sm'
                  : 'h-16 bg-slate-300/75 group-hover:bg-blue-500 group-hover:h-24'
              }`}
            />
          </div>
        )}

        {/* RIGHT STAGE: Control Panel */}
        <section
          ref={controlsSectionRef}
          id="controls-section"
          style={
            controlsWidthPx !== null
              ? ({ '--controls-w': `${controlsWidthPx}px` } as React.CSSProperties)
              : undefined
          }
          className={`relative ${
            workspaceMode === 'stacked'
              ? controlsWidthPx !== null
                ? 'w-full lg:w-[var(--controls-w)] shrink-0'
                : 'w-full'
              : controlsWidthPx !== null
              ? 'w-full lg:w-[var(--controls-w)] lg:shrink-0'
              : 'w-full lg:flex-[5_1_0%] lg:min-w-0'
          }`}
        >
          {/* Left Edge Resize Handle for Control Panel */}
          <div
            onPointerDown={(e) => startPanelResize(e, 'controls-left')}
            onDoubleClick={() => setControlsWidthPx(null)}
            title="Glisser pour élargir/réduire le panneau Paramètres à gauche (Double-clic pour réinitialiser)"
            className="hidden lg:flex absolute top-6 bottom-6 -left-1.5 w-3 cursor-ew-resize items-center justify-center group z-20"
          >
            <div
              className={`w-1 rounded-full transition-all ${
                resizingHandle === 'controls-left'
                  ? 'h-20 bg-blue-500 shadow-xs'
                  : 'h-12 bg-slate-300/0 group-hover:bg-blue-500/80'
              }`}
            />
          </div>

          {/* Right Edge Resize Handle for Control Panel */}
          <div
            onPointerDown={(e) => startPanelResize(e, 'controls-right')}
            onDoubleClick={() => setControlsWidthPx(null)}
            title="Glisser pour élargir/réduire le panneau Paramètres à droite (Double-clic pour réinitialiser)"
            className="hidden lg:flex absolute top-6 bottom-6 -right-1.5 w-3 cursor-ew-resize items-center justify-center group z-20"
          >
            <div
              className={`w-1 rounded-full transition-all ${
                resizingHandle === 'controls-right'
                  ? 'h-20 bg-blue-500 shadow-xs'
                  : 'h-12 bg-slate-300/0 group-hover:bg-blue-500/80'
              }`}
            />
          </div>

          <ControlPanel
            settings={settings}
            screenDimensions={screenDimensions}
            screenshotSrc={currentImageSrc}
            onUpdateSettings={handleUpdateSettings}
            onUpdateFocus={handleUpdateFocus}
            onSelectActiveFocus={handleSelectActiveFocus}
            onAddFocusZone={handleAddFocusZone}
            onAddBlurZone={handleAddBlurZone}
            onRemoveFocusZone={handleRemoveFocusZone}
            onDuplicateFocusZone={handleDuplicateFocusZone}
            arrows={settings.arrows}
            activeArrowIndex={settings.activeArrowIndex}
            onAddArrow={handleAddArrow}
            onUpdateArrow={handleUpdateArrow}
            onSelectActiveArrow={handleSelectActiveArrow}
            onRemoveArrow={handleRemoveArrow}
            onDuplicateArrow={handleDuplicateArrow}
            onImportImage={handleImportImage}
            onSelectSample={handleSelectSample}
            onExport={handleExportPng}
            onPreviewExport={() => setIsPreviewModalOpen(true)}
            showHandles={showHandles}
            onToggleShowHandles={() => {
              setShowHandles((prev) => {
                const next = !prev;
                showToast(next ? 'Poignées & repères affichés' : 'Poignées & repères masqués (rendu épuré)', 'info');
                return next;
              });
            }}
            onCopyClipboard={handleCopyClipboard}
            onReset={handleReset}
            isExporting={isExporting}
            copiedSuccess={copiedSuccess}
            openSections={openSections}
            onToggleSection={handleToggleSection}
            sectionRevealRequest={sectionRevealRequest}
          />
        </section>
      </main>

      {/* High-Resolution Export Preview Modal */}
      <ExportPreviewModal
        isOpen={isPreviewModalOpen}
        onClose={() => setIsPreviewModalOpen(false)}
        onExport={async (saveAs) => {
          await handleExportPng(saveAs);
          setIsPreviewModalOpen(false);
        }}
        onCopyClipboard={handleCopyClipboard}
        generatePreviewDataUrl={renderFallbackCanvas}
        settings={settings}
        copiedSuccess={copiedSuccess}
      />

      {/* Toast Notification */}
      {toastMessage && (
        <div
          id="toast-notification"
          className={`fixed bottom-5 right-5 z-50 py-3 px-4 rounded-xl shadow-lg border text-xs font-medium flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-3 transition-all ${
            toastMessage.type === 'success'
              ? 'bg-slate-900 text-white border-slate-800'
              : toastMessage.type === 'error'
              ? 'bg-rose-950 text-rose-100 border-rose-800'
              : 'bg-slate-900 text-slate-100 border-slate-800'
          }`}
        >
          {toastMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          ) : toastMessage.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-rose-400" />
          ) : (
            <Info className="w-4 h-4 text-indigo-400" />
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}
    </div>
  );
}
