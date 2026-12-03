import React, { useRef, useState, useEffect, useCallback } from 'react';
import { FrameSettings, FocusRect, GuideLine, ArrowAnnotation } from '../types';
import { Rulers } from './Rulers';
import { GuideLinesOverlay } from './GuideLinesOverlay';
import { getArrowSvgPath } from '../utils/arrow';

interface PreviewCanvasProps {
  settings: FrameSettings;
  imageSrc: string;
  onUpdateFocus: (focus: Partial<FocusRect>, targetIndex?: number) => void;
  onSelectActiveFocus?: (index: number) => void;
  arrows?: ArrowAnnotation[];
  activeArrowIndex?: number;
  onUpdateArrow?: (updates: Partial<ArrowAnnotation>, targetIndex?: number) => void;
  onSelectActiveArrow?: (index: number) => void;
  onRemoveArrow?: (index: number) => void;
  onDuplicateArrow?: (index: number) => void;
  selectedObjectType?: 'zone' | 'arrow' | null;
  onDeselectObject?: () => void;
  previewRef: React.RefObject<HTMLDivElement | null>;
  isExporting?: boolean;
  onDimensionsChange?: (dims: { width: number; height: number }) => void;
  zoom?: number;
  pan?: { x: number; y: number };
  isSpacePressed?: boolean;
  isHandToolActive?: boolean;
  showRulers?: boolean;
  showHandles?: boolean;
  guides?: GuideLine[];
  onUpdateGuides?: (guides: GuideLine[]) => void;
}

// Generates clean SVG evenodd cutout path for dimming overlay without mask corruption
function generateDimmingOverlayPath(
  width: number,
  height: number,
  focuses: FocusRect[]
): string {
  // Outer rectangle covering the screenshot
  let path = `M 0 0 H ${width} V ${height} H 0 Z`;

  // Cutout subpaths for active non-blur focus zones
  focuses.forEach((f) => {
    if (!f.enabled || f.mode === 'blur') return;
    const fx = (f.x / 100) * width;
    const fy = (f.y / 100) * height;
    const fw = (f.width / 100) * width;
    const fh = (f.height / 100) * height;

    if (fw <= 0 || fh <= 0) return;

    if (f.shape === 'circle') {
      const cx = fx + fw / 2;
      const cy = fy + fh / 2;
      const rx = Math.max(0.1, fw / 2);
      const ry = Math.max(0.1, fh / 2);
      path += ` M ${cx - rx} ${cy} a ${rx} ${ry} 0 1 0 ${rx * 2} 0 a ${rx} ${ry} 0 1 0 ${-rx * 2} 0 Z`;
    } else {
      let r = 0;
      if (f.shape === 'pill') {
        r = Math.min(fw, fh) / 2;
      } else if (f.shape === 'rectangle') {
        r = 0;
      } else {
        r = Math.min(f.radius, fw / 2, fh / 2);
      }

      if (r <= 0.1) {
        path += ` M ${fx} ${fy} h ${fw} v ${fh} h ${-fw} Z`;
      } else {
        const wStraight = Math.max(0, fw - 2 * r);
        const hStraight = Math.max(0, fh - 2 * r);
        path += ` M ${fx + r} ${fy} h ${wStraight} a ${r} ${r} 0 0 1 ${r} ${r} v ${hStraight} a ${r} ${r} 0 0 1 ${-r} ${r} h ${-wStraight} a ${r} ${r} 0 0 1 ${-r} ${-r} v ${-hStraight} a ${r} ${r} 0 0 1 ${r} ${-r} Z`;
      }
    }
  });

  return path;
}

export const PreviewCanvas: React.FC<PreviewCanvasProps> = ({
  settings,
  imageSrc,
  onUpdateFocus,
  onSelectActiveFocus,
  arrows = [],
  activeArrowIndex = 0,
  onUpdateArrow,
  onSelectActiveArrow,
  onRemoveArrow,
  onDuplicateArrow,
  selectedObjectType = null,
  onDeselectObject,
  previewRef,
  isExporting = false,
  onDimensionsChange,
  zoom = 1.0,
  pan = { x: 0, y: 0 },
  isSpacePressed = false,
  isHandToolActive = false,
  showRulers = true,
  showHandles = true,
  guides = [],
  onUpdateGuides,
}) => {
  const screenshotBoxRef = useRef<HTMLDivElement>(null);
  const [renderedDimensions, setRenderedDimensions] = useState<{ width: number; height: number }>({
    width: 204,
    height: 490,
  });
  const [imageNaturalRatio, setImageNaturalRatio] = useState<number>(204 / 490);

  // Load natural dimensions of current image for direct cadrage
  useEffect(() => {
    if (!imageSrc) return;
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth && img.naturalHeight) {
        setImageNaturalRatio(img.naturalWidth / img.naturalHeight);
      }
    };
    img.src = imageSrc;
  }, [imageSrc]);
  const [isDragging, setIsDragging] = useState(false);
  const [dragAction, setDragAction] = useState<
    'move' | 'nw' | 'ne' | 'se' | 'sw' | 'e' | 'w' | 'n' | 's' | null
  >(null);
  const [dragFocusIndex, setDragFocusIndex] = useState<number>(0);
  const [dragStart, setDragStart] = useState<{
    mouseX: number;
    mouseY: number;
    startFocus: FocusRect;
  } | null>(null);
  const [isSnappedX, setIsSnappedX] = useState(false);
  const [isSnappedY, setIsSnappedY] = useState(false);

  // Arrow dragging state
  const [isDraggingArrow, setIsDraggingArrow] = useState(false);
  const [dragArrowIndex, setDragArrowIndex] = useState<number>(0);
  const [dragArrowStart, setDragArrowStart] = useState<{
    mouseX: number;
    mouseY: number;
    startArrow: ArrowAnnotation;
  } | null>(null);

  // Adobe Illustrator-style hover tracking
  const [hoveredObj, setHoveredObj] = useState<
    { kind: 'zone'; index: number } | { kind: 'arrow'; index: number } | null
  >(null);

  useEffect(() => {
    if (isExporting || isSpacePressed || isHandToolActive) {
      setHoveredObj(null);
    }
  }, [isExporting, isSpacePressed, isHandToolActive]);

  // Normalize focuses array
  const allFocuses: FocusRect[] =
    settings.focuses && settings.focuses.length > 0
      ? settings.focuses
      : [settings.focus];

  const activeFocusIndex = Math.max(
    0,
    Math.min(allFocuses.length - 1, settings.activeFocusIndex ?? 0)
  );
  const activeFocus = allFocuses[activeFocusIndex] || allFocuses[0] || settings.focus;

  // Observe actual screenshot rendered dimensions with subpixel accuracy
  useEffect(() => {
    if (!screenshotBoxRef.current) return;
    const updateDims = () => {
      if (screenshotBoxRef.current) {
        const box = screenshotBoxRef.current;
        const rect = box.getBoundingClientRect();
        const currentZoom = zoom || 1;
        // Physical on-screen rendered dimensions for canvas vector layers and SVG overlays
        const currentPhysicalW = Math.round(rect.width || box.offsetWidth || 204);
        const currentPhysicalH = Math.round(rect.height || box.offsetHeight || 490);
        setRenderedDimensions({ width: currentPhysicalW, height: currentPhysicalH });
        // The unscaled baseline dimensions for status bar & preset indicators in parent
        const unscaledW = Math.round(currentPhysicalW / currentZoom);
        const unscaledH = Math.round(currentPhysicalH / currentZoom);
        if (onDimensionsChange) {
          onDimensionsChange({ width: unscaledW, height: unscaledH });
        }
      }
    };
    updateDims();
    const observer = new ResizeObserver(updateDims);
    observer.observe(screenshotBoxRef.current);
    return () => observer.disconnect();
  }, [onDimensionsChange, imageSrc, settings.padding, settings.exportFormat, settings.exportCustomHeight, zoom, imageNaturalRatio]);

  // Background style computation
  const getBackgroundStyle = () => {
    if (settings.bgType === 'transparent') {
      return { backgroundColor: 'transparent', backgroundImage: 'none' };
    }
    if (settings.bgType === 'solid') {
      return { backgroundColor: settings.bgColor, backgroundImage: 'none' };
    }
    if (settings.bgType === 'gradient') {
      return { backgroundImage: settings.bgGradient };
    }
    return {};
  };

  const getScreenshotShadowStyle = (scale = 1.0) => {
    if (settings.shadowSettings && settings.shadowSettings.enabled) {
      const { color, opacity, offsetX, offsetY, blur } = settings.shadowSettings;
      const hex = (color || '#000000').replace('#', '');
      const r = parseInt(hex.substring(0, 2), 16) || 0;
      const g = parseInt(hex.substring(2, 4), 16) || 0;
      const b = parseInt(hex.substring(4, 6), 16) || 0;
      return `${Math.round((offsetX ?? 2) * scale)}px ${Math.round((offsetY ?? 3) * scale)}px ${Math.round((blur ?? 9) * scale)}px rgba(${r}, ${g}, ${b}, ${opacity ?? 0.50})`;
    }
    if (settings.shadow === 'none') return 'none';
    return `${Math.round(2 * scale)}px ${Math.round(3 * scale)}px ${Math.round(9 * scale)}px rgba(0, 0, 0, 0.50)`;
  };

  // Mouse & Touch handling for direct on-canvas drag & resize with magnetic snapping
  const handlePointerDown = (
    e: React.PointerEvent,
    action: 'move' | 'nw' | 'ne' | 'se' | 'sw' | 'e' | 'w' | 'n' | 's',
    focusIdx: number
  ) => {
    const targetFocus = allFocuses[focusIdx];
    if (!targetFocus || !targetFocus.enabled || isExporting) return;
    e.preventDefault();
    e.stopPropagation();

    onSelectActiveFocus?.(focusIdx);

    setIsDragging(true);
    setDragAction(action);
    setDragFocusIndex(focusIdx);
    setDragStart({
      mouseX: e.clientX,
      mouseY: e.clientY,
      startFocus: { ...targetFocus },
    });
  };

  const handlePointerMove = useCallback(
    (e: PointerEvent) => {
      if (!isDragging || !dragStart || !dragAction || !screenshotBoxRef.current) return;

      const rect = screenshotBoxRef.current.getBoundingClientRect();
      const screenW = rect.width || 212;
      const screenH = rect.height || 430;
      const deltaXPercent = ((e.clientX - dragStart.mouseX) / screenW) * 100;
      const deltaYPercent = ((e.clientY - dragStart.mouseY) / screenH) * 100;

      const { startFocus } = dragStart;
      const snapEnabled = startFocus.snapEnabled !== false;
      const snapTolXPct = (6 / screenW) * 100; // ~6px threshold
      const snapTolYPct = (6 / screenH) * 100; // ~6px threshold

      if (dragAction === 'move') {
        let newX = startFocus.x + deltaXPercent;
        let newY = startFocus.y + deltaYPercent;

        let snappedX = false;
        let snappedY = false;

        if (snapEnabled) {
          // Snap horizontal center (50%)
          const centerX = newX + startFocus.width / 2;
          if (Math.abs(centerX - 50) < snapTolXPct) {
            newX = (100 - startFocus.width) / 2;
            snappedX = true;
          }

          // Snap vertical center (50%)
          const centerY = newY + startFocus.height / 2;
          if (Math.abs(centerY - 50) < snapTolYPct) {
            newY = (100 - startFocus.height) / 2;
            snappedY = true;
          }
        }

        setIsSnappedX(snappedX);
        setIsSnappedY(snappedY);

        onUpdateFocus(
          {
            x: Math.round(newX * 1000) / 1000,
            y: Math.round(newY * 1000) / 1000,
          },
          dragFocusIndex
        );
      } else if (dragAction === 'e') {
        // Right edge handle: expands/contracts symmetrically from center
        const startCenterX = startFocus.x + startFocus.width / 2;
        let newW = Math.max(2, startFocus.width + deltaXPercent * 2);
        if (snapEnabled && Math.abs(newW - 100) < snapTolXPct * 2) {
          newW = 100;
        }
        const newX = startCenterX - newW / 2;
        onUpdateFocus(
          {
            x: Math.round(newX * 1000) / 1000,
            width: Math.max(2, Math.round(newW * 1000) / 1000),
          },
          dragFocusIndex
        );
      } else if (dragAction === 'w') {
        // Left edge handle: expands/contracts symmetrically from center
        const startCenterX = startFocus.x + startFocus.width / 2;
        let newW = Math.max(2, startFocus.width - deltaXPercent * 2);
        if (snapEnabled && Math.abs(newW - 100) < snapTolXPct * 2) {
          newW = 100;
        }
        const newX = startCenterX - newW / 2;
        onUpdateFocus(
          {
            x: Math.round(newX * 1000) / 1000,
            width: Math.max(2, Math.round(newW * 1000) / 1000),
          },
          dragFocusIndex
        );
      } else if (dragAction === 's') {
        // Bottom edge handle: expands/contracts symmetrically from center
        const startCenterY = startFocus.y + startFocus.height / 2;
        let newH = Math.max(2, startFocus.height + deltaYPercent * 2);
        if (snapEnabled && Math.abs(newH - 100) < snapTolYPct * 2) {
          newH = 100;
        }
        const newY = startCenterY - newH / 2;
        onUpdateFocus(
          {
            y: Math.round(newY * 1000) / 1000,
            height: Math.max(2, Math.round(newH * 1000) / 1000),
          },
          dragFocusIndex
        );
      } else if (dragAction === 'n') {
        // Top edge handle: expands/contracts symmetrically from center
        const startCenterY = startFocus.y + startFocus.height / 2;
        let newH = Math.max(2, startFocus.height - deltaYPercent * 2);
        if (snapEnabled && Math.abs(newH - 100) < snapTolYPct * 2) {
          newH = 100;
        }
        const newY = startCenterY - newH / 2;
        onUpdateFocus(
          {
            y: Math.round(newY * 1000) / 1000,
            height: Math.max(2, Math.round(newH * 1000) / 1000),
          },
          dragFocusIndex
        );
      } else if (dragAction === 'se') {
        const startCenterX = startFocus.x + startFocus.width / 2;
        const startCenterY = startFocus.y + startFocus.height / 2;
        let newW = Math.max(2, startFocus.width + deltaXPercent * 2);
        let newH = Math.max(2, startFocus.height + deltaYPercent * 2);
        const newX = startCenterX - newW / 2;
        const newY = startCenterY - newH / 2;
        onUpdateFocus(
          {
            x: Math.round(newX * 1000) / 1000,
            y: Math.round(newY * 1000) / 1000,
            width: Math.max(2, Math.round(newW * 1000) / 1000),
            height: Math.max(2, Math.round(newH * 1000) / 1000),
          },
          dragFocusIndex
        );
      } else if (dragAction === 'nw') {
        const startCenterX = startFocus.x + startFocus.width / 2;
        const startCenterY = startFocus.y + startFocus.height / 2;
        let newW = Math.max(2, startFocus.width - deltaXPercent * 2);
        let newH = Math.max(2, startFocus.height - deltaYPercent * 2);
        const newX = startCenterX - newW / 2;
        const newY = startCenterY - newH / 2;
        onUpdateFocus(
          {
            x: Math.round(newX * 1000) / 1000,
            y: Math.round(newY * 1000) / 1000,
            width: Math.max(2, Math.round(newW * 1000) / 1000),
            height: Math.max(2, Math.round(newH * 1000) / 1000),
          },
          dragFocusIndex
        );
      } else if (dragAction === 'ne') {
        const startCenterX = startFocus.x + startFocus.width / 2;
        const startCenterY = startFocus.y + startFocus.height / 2;
        let newW = Math.max(2, startFocus.width + deltaXPercent * 2);
        let newH = Math.max(2, startFocus.height - deltaYPercent * 2);
        const newX = startCenterX - newW / 2;
        const newY = startCenterY - newH / 2;
        onUpdateFocus(
          {
            x: Math.round(newX * 1000) / 1000,
            y: Math.round(newY * 1000) / 1000,
            width: Math.max(2, Math.round(newW * 1000) / 1000),
            height: Math.max(2, Math.round(newH * 1000) / 1000),
          },
          dragFocusIndex
        );
      } else if (dragAction === 'sw') {
        const startCenterX = startFocus.x + startFocus.width / 2;
        const startCenterY = startFocus.y + startFocus.height / 2;
        let newW = Math.max(2, startFocus.width - deltaXPercent * 2);
        let newH = Math.max(2, startFocus.height + deltaYPercent * 2);
        const newX = startCenterX - newW / 2;
        const newY = startCenterY - newH / 2;
        onUpdateFocus(
          {
            x: Math.round(newX * 1000) / 1000,
            y: Math.round(newY * 1000) / 1000,
            width: Math.max(2, Math.round(newW * 1000) / 1000),
            height: Math.max(2, Math.round(newH * 1000) / 1000),
          },
          dragFocusIndex
        );
      }
    },
    [isDragging, dragStart, dragAction, dragFocusIndex, onUpdateFocus]
  );

  const handlePointerUp = useCallback(() => {
    setIsDragging(false);
    setDragAction(null);
    setDragStart(null);
    setIsSnappedX(false);
    setIsSnappedY(false);
  }, []);

  useEffect(() => {
    if (isDragging) {
      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp);
      return () => {
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerup', handlePointerUp);
      };
    }
  }, [isDragging, handlePointerMove, handlePointerUp]);

  // Arrow dragging pointer handlers
  const handleArrowPointerDown = (e: React.PointerEvent, arrowIndex: number) => {
    if (isExporting || isSpacePressed || isHandToolActive) return;
    e.preventDefault();
    e.stopPropagation();

    onSelectActiveArrow?.(arrowIndex);
    const arrow = arrows[arrowIndex];
    if (!arrow) return;

    setIsDraggingArrow(true);
    setDragArrowIndex(arrowIndex);
    setDragArrowStart({
      mouseX: e.clientX,
      mouseY: e.clientY,
      startArrow: { ...arrow },
    });
  };

  const handleArrowPointerMove = useCallback(
    (e: PointerEvent) => {
      if (!isDraggingArrow || !dragArrowStart || !onUpdateArrow) return;
      const deltaX = e.clientX - dragArrowStart.mouseX;
      const deltaY = e.clientY - dragArrowStart.mouseY;
      const rect = screenshotBoxRef.current?.getBoundingClientRect();
      const currentBoxW = rect?.width || ((renderedDimensions.width || 204) * (zoom || 1));
      const currentBoxH = rect?.height || ((renderedDimensions.height || 450) * (zoom || 1));
      const deltaXPct = (deltaX / currentBoxW) * 100;
      const deltaYPct = (deltaY / currentBoxH) * 100;

      const newX = Math.max(0, Math.min(100, dragArrowStart.startArrow.x + deltaXPct));
      const newY = Math.max(0, Math.min(100, dragArrowStart.startArrow.y + deltaYPct));

      onUpdateArrow(
        {
          x: Math.round(newX * 10) / 10,
          y: Math.round(newY * 10) / 10,
        },
        dragArrowIndex
      );
    },
    [isDraggingArrow, dragArrowStart, renderedDimensions, onUpdateArrow, dragArrowIndex]
  );

  const handleArrowPointerUp = useCallback(() => {
    setIsDraggingArrow(false);
    setDragArrowStart(null);
  }, []);

  useEffect(() => {
    if (isDraggingArrow) {
      window.addEventListener('pointermove', handleArrowPointerMove);
      window.addEventListener('pointerup', handleArrowPointerUp);
      return () => {
        window.removeEventListener('pointermove', handleArrowPointerMove);
        window.removeEventListener('pointerup', handleArrowPointerUp);
      };
    }
  }, [isDraggingArrow, handleArrowPointerMove, handleArrowPointerUp]);

  // Dynamic frame dimensions based on target format preset
  const baseFrameHeight = settings.exportFormat === 'height_490'
    ? 490
    : settings.exportFormat === 'height_450'
      ? 450
      : (settings.exportCustomHeight || 490);
  const baseInnerMaxHeight = Math.max(100, baseFrameHeight - settings.padding * 2);

  // High-fidelity physical layout zoom:
  // Instead of scaling an already downsampled 204px bitmap buffer via GPU transforms (which produces mosaic blur/pixelation),
  // we scale the physical layout dimensions of the container directly with `zoom`.
  const effectiveZoom = isExporting ? 1.0 : (zoom || 1.0);
  const innerMaxHeight = Math.max(100, Math.round(baseInnerMaxHeight * effectiveZoom));
  const currentPadding = Math.round(settings.padding * effectiveZoom);
  const currentBorderRadius = Math.round(settings.borderRadius * effectiveZoom);
  const currentScreenshotRadius = Math.round((settings.screenshotRadius ?? 15) * effectiveZoom);

  // Option 3: Cadrage direct sans bandes latérales artificielles
  const curScreenH = innerMaxHeight;
  const curScreenW = Math.round(curScreenH * imageNaturalRatio);

  // Frame width and height match the screenshot + padding on each side (Cadrage direct)
  const targetFrameWidth = Math.round(curScreenW + currentPadding * 2);
  const targetFrameHeight = Math.round(curScreenH + currentPadding * 2);

  // Exact pixel conversion for active focus
  const activeFocusXPx = Math.round((activeFocus.x / 100) * curScreenW);
  const activeFocusYPx = Math.round((activeFocus.y / 100) * curScreenH);
  const activeFocusWPx = Math.round((activeFocus.width / 100) * curScreenW);
  const activeFocusHPx = Math.round((activeFocus.height / 100) * curScreenH);

  // Check centering alignments for active focus
  const isHorizontallyCentered =
    Math.abs(activeFocus.x + activeFocus.width / 2 - 50) < 0.6 || isSnappedX;
  const isVerticallyCentered =
    Math.abs(activeFocus.y + activeFocus.height / 2 - 50) < 0.6 || isSnappedY;

  // Global Arrow Navigation: Permet de déplacer l'objet actif (zone de focus/flou ou flèche) avec les flèches du clavier
  // Touche Alt : Micro-précision (0.1px), Touche Shift : Grand déplacement (10px), Normal : 1px
  useEffect(() => {
    const handleGlobalArrowKeyDown = (e: KeyboardEvent) => {
      // Ignorer si on écrit dans un champ texte
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
          target.isContentEditable)
      ) {
        return;
      }

      if (isExporting || isHandToolActive) return;

      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        return;
      }

      // Calcul de la taille de l'écran en pixels
      const screenW = curScreenW || 204;
      const screenH = curScreenH || 490;

      // Standard: 1px, Alt: 0.1px (micro-ajustement ultra-précis), Shift: 10px
      const stepPx = e.altKey ? 0.1 : e.shiftKey ? 10 : 1;
      const stepXPct = (stepPx / screenW) * 100;
      const stepYPct = (stepPx / screenH) * 100;

      let deltaX = 0;
      let deltaY = 0;
      if (e.key === 'ArrowLeft') deltaX = -stepXPct;
      if (e.key === 'ArrowRight') deltaX = stepXPct;
      if (e.key === 'ArrowUp') deltaY = -stepYPct;
      if (e.key === 'ArrowDown') deltaY = stepYPct;

      // Si une flèche est active et sélectionnée
      const curArrows = arrows || [];
      const hasActiveArrow =
        curArrows.length > 0 &&
        activeArrowIndex !== undefined &&
        activeArrowIndex >= 0 &&
        activeArrowIndex < curArrows.length &&
        curArrows[activeArrowIndex]?.enabled;

      // Déterminer la cible : uniquement si l'objet est explicitement sélectionné
      if (selectedObjectType === 'arrow' && hasActiveArrow && onUpdateArrow) {
        e.preventDefault();
        const currentArrow = curArrows[activeArrowIndex];
        const newX = Math.round((currentArrow.x + deltaX) * 1000) / 1000;
        const newY = Math.round((currentArrow.y + deltaY) * 1000) / 1000;
        onUpdateArrow(
          {
            x: Math.max(0, Math.min(100, newX)),
            y: Math.max(0, Math.min(100, newY)),
          },
          activeArrowIndex
        );
        return;
      }

      if (selectedObjectType === 'zone' && activeFocus && activeFocus.enabled) {
        e.preventDefault();
        onUpdateFocus(
          {
            x: Math.round((activeFocus.x + deltaX) * 1000) / 1000,
            y: Math.round((activeFocus.y + deltaY) * 1000) / 1000,
          },
          activeFocusIndex
        );
      }
    };

    window.addEventListener('keydown', handleGlobalArrowKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalArrowKeyDown);
  }, [
    activeFocus,
    activeFocusIndex,
    arrows,
    activeArrowIndex,
    selectedObjectType,
    curScreenW,
    curScreenH,
    isExporting,
    isHandToolActive,
    onUpdateFocus,
    onUpdateArrow,
  ]);

  // Handle dragging out a new guide from ruler
  const handleStartDragNewGuide = (
    orientation: 'horizontal' | 'vertical',
    e: React.PointerEvent
  ) => {
    if (!onUpdateGuides || isExporting) return;
    e.preventDefault();
    e.stopPropagation();

    const newId = 'guide-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6);
    const initialPos = orientation === 'horizontal' ? 20 : 20;
    const newGuide: GuideLine = {
      id: newId,
      orientation,
      position: initialPos,
    };
    onUpdateGuides([...guides, newGuide]);
  };

  const hasAnyFocusEnabled = allFocuses.some((f) => f.enabled);
  const hasAnyFocusCutout = allFocuses.some((f) => f.enabled && f.mode !== 'blur');
  const hasAnyBlurZone = allFocuses.some((f) => f.enabled && f.mode === 'blur');

  return (
    <div className="flex flex-col items-center justify-center w-full">
      {/* Zoomable & Pannable Container with crisp vector rasterization */}
      <div
        id="preview-zoom-wrapper"
        className="select-none flex items-center justify-center pointer-events-auto shrink-0"
        style={
          isExporting
            ? undefined
            : {
                transform: `translate(${pan.x}px, ${pan.y}px)`,
              }
        }
      >
        {/* Outer constraint wrapper with transparency checkerboard preview */}
        <div
          id="preview-constraint-wrapper"
          onPointerDown={(e) => {
            if (isExporting || isSpacePressed || isHandToolActive) return;
            const targetEl = e.target as HTMLElement;
            if (targetEl.closest('[id^="interactive-focus-box-"], [id^="interactive-arrow-"], [id^="guide-line-"]')) {
              return;
            }
            onDeselectObject?.();
          }}
          className={`relative flex justify-center items-center select-none rounded-xl shrink-0 ${
            settings.bgType === 'transparent' ? 'bg-checkerboard shadow-inner' : ''
          }`}
          style={{
            maxWidth: `${targetFrameWidth}px`,
            width: `${targetFrameWidth}px`,
          }}
        >
          {/* Ruler overlay on canvas */}
          {showRulers && !isExporting && (
            <Rulers
              screenshotWidth={curScreenW}
              screenshotHeight={curScreenH}
              padding={currentPadding}
              focusX={activeFocusXPx}
              focusY={activeFocusYPx}
              focusW={activeFocusWPx}
              focusH={activeFocusHPx}
              zoom={effectiveZoom}
              onStartDragNewGuide={handleStartDragNewGuide}
            />
          )}

          {/* Exportable Frame Container customizable (border radius, padding, background) */}
          <div
            ref={previewRef}
            id="exportable-frame"
            className="relative overflow-visible flex flex-col items-center justify-center shrink-0"
            style={{
              width: `${targetFrameWidth}px`,
              maxWidth: `${targetFrameWidth}px`,
              height: `${targetFrameHeight}px`,
              maxHeight: `${targetFrameHeight}px`,
              borderRadius: `${currentBorderRadius}px`,
              padding: `${currentPadding}px`,
              backgroundColor: settings.bgType === 'transparent' ? 'transparent' : undefined,
              ...getBackgroundStyle(),
            }}
          >
            {/* Photoshop/Illustrator style fine Guideline Repères */}
            {onUpdateGuides && !isExporting && (
              <GuideLinesOverlay
                guides={guides}
                onUpdateGuides={onUpdateGuides}
                screenshotWidth={curScreenW}
                screenshotHeight={curScreenH}
                padding={currentPadding}
                isExporting={isExporting}
                zoom={effectiveZoom}
              />
            )}

            {/* Screenshot container wrapper with shadow applied directly to the image/screenshot */}
            <div
              ref={screenshotBoxRef}
              id="screenshot-wrapper"
              className="relative flex items-center justify-center bg-transparent shrink-0"
              style={{
                width: `${curScreenW}px`,
                height: `${curScreenH}px`,
                borderRadius: `${currentScreenshotRadius}px`,
                boxShadow: getScreenshotShadowStyle(effectiveZoom),
              }}
            >
              {/* Inner screenshot clipping wrapper with screenshot radius */}
              <div
                className="relative w-full h-full overflow-hidden flex items-center justify-center bg-transparent"
                style={{
                  borderRadius: `${currentScreenshotRadius}px`,
                }}
              >
                {/* Layer 1: Base Screenshot Image (With optional background blur) */}
                <img
                  id="target-screenshot-img"
                  src={imageSrc}
                  alt="Capture d'écran originale"
                  className="w-full h-full block select-none pointer-events-none object-cover"
                  style={{
                    borderRadius: `${currentScreenshotRadius}px`,
                    filter: settings.backgroundBlur ? `blur(${settings.backgroundBlur * effectiveZoom}px)` : undefined,
                    imageRendering: '-webkit-optimize-contrast',
                    transform: 'translateZ(0)',
                  }}
                  crossOrigin="anonymous"
                  draggable={false}
                />

                {/* Layer 1.5: If background is blurred, render crisp unblurred cutout for Focus zones */}
                {Boolean(settings.backgroundBlur && settings.backgroundBlur > 0 && hasAnyFocusCutout) && (
                  <>
                    <svg className="absolute w-0 h-0 pointer-events-none" aria-hidden="true">
                      <defs>
                        <mask id="focus-crisp-mask">
                          <rect x="0" y="0" width="100%" height="100%" fill="black" />
                          {allFocuses.map((f, idx) => {
                            if (!f.enabled || f.mode === 'blur') return null;
                            const fExactX = (f.x / 100) * curScreenW;
                            const fExactY = (f.y / 100) * curScreenH;
                            const fExactW = (f.width / 100) * curScreenW;
                            const fExactH = (f.height / 100) * curScreenH;
                            let fRadius = 0;
                            if (f.shape === 'pill' || f.shape === 'circle') {
                              fRadius = Math.min(fExactW, fExactH) / 2;
                            } else if (f.shape === 'rectangle') {
                              fRadius = 0;
                            } else {
                              fRadius = Math.min(f.radius * effectiveZoom, fExactW / 2, fExactH / 2);
                            }

                            return f.shape === 'circle' ? (
                              <ellipse
                                key={`crisp-mask-${f.id || idx}`}
                                cx={fExactX + fExactW / 2}
                                cy={fExactY + fExactH / 2}
                                rx={Math.max(0.1, fExactW / 2)}
                                ry={Math.max(0.1, fExactH / 2)}
                                fill="white"
                              />
                            ) : (
                              <rect
                                key={`crisp-mask-${f.id || idx}`}
                                x={fExactX}
                                y={fExactY}
                                width={Math.max(0.1, fExactW)}
                                height={Math.max(0.1, fExactH)}
                                rx={fRadius}
                                ry={fRadius}
                                fill="white"
                              />
                            );
                          })}
                        </mask>
                      </defs>
                    </svg>
                    <div
                      className="absolute inset-0 w-full h-full pointer-events-none overflow-hidden z-5"
                      style={{
                        maskImage: `url(#focus-crisp-mask)`,
                        WebkitMaskImage: `url(#focus-crisp-mask)`,
                      }}
                    >
                      <img
                        src={imageSrc}
                        alt=""
                        aria-hidden="true"
                        className="w-full h-auto block select-none pointer-events-none object-contain"
                        style={{
                          maxHeight: `${innerMaxHeight}px`,
                        }}
                        crossOrigin="anonymous"
                        draggable={false}
                      />
                    </div>
                  </>
                )}

                {/* Layer 2: Vector Dimming Overlay with Cutout Shapes (Evenodd rule, crisp at all zoom levels) */}
                {hasAnyFocusCutout && settings.screenshotOpacity < 1.0 && (
                  <svg
                    id="focus-dimming-svg"
                    className="absolute inset-0 w-full h-full pointer-events-none z-10"
                    viewBox={`0 0 ${curScreenW} ${curScreenH}`}
                  >
                    <path
                      d={generateDimmingOverlayPath(curScreenW, curScreenH, allFocuses)}
                      fillRule="evenodd"
                      fill={settings.dimmingType === 'light' ? '#ffffff' : '#000000'}
                      opacity={1 - settings.screenshotOpacity}
                    />
                  </svg>
                )}

                {/* Layer 2.5: Selective Local Blur Zones (Confidentiality / Censure / Anonymisation) */}
                {hasAnyBlurZone &&
                  allFocuses.map((f, idx) => {
                    if (!f.enabled || f.mode !== 'blur') return null;
                    const fExactX = (f.x / 100) * curScreenW;
                    const fExactY = (f.y / 100) * curScreenH;
                    const fExactW = (f.width / 100) * curScreenW;
                    const fExactH = (f.height / 100) * curScreenH;

                    let fRadius = 0;
                    if (f.shape === 'pill' || f.shape === 'circle') {
                      fRadius = Math.min(fExactW, fExactH) / 2;
                    } else if (f.shape === 'rectangle') {
                      fRadius = 0;
                    } else {
                      fRadius = Math.min(f.radius, fExactW / 2, fExactH / 2);
                    }

                    const blurAmountPx = f.blurAmount ?? 10;
                    const isCircle = f.shape === 'circle';
                    const zoneOpacity = f.blurOpacity ?? 1.0;

                    return (
                      <div
                        key={`selective-blur-${f.id || idx}`}
                        id={`blur-overlay-zone-${idx}`}
                        className="absolute pointer-events-none overflow-hidden z-15 select-none"
                        style={{
                          left: `${fExactX}px`,
                          top: `${fExactY}px`,
                          width: `${Math.max(1, fExactW)}px`,
                          height: `${Math.max(1, fExactH)}px`,
                          borderRadius: isCircle ? '50%' : `${fRadius}px`,
                          opacity: zoneOpacity,
                          backdropFilter: `blur(${blurAmountPx}px)`,
                          WebkitBackdropFilter: `blur(${blurAmountPx}px)`,
                          backgroundColor:
                            f.blurStyle === 'dark'
                              ? 'rgba(0, 0, 0, 0.35)'
                              : f.blurStyle === 'frost'
                              ? 'rgba(255, 255, 255, 0.30)'
                              : 'transparent',
                        }}
                      />
                    );
                  })}
              </div>

              {/* Layer 3: Focus Contour Borders for ALL enabled zones with showBorder */}
              <svg
                id="focus-contour-border-svg"
                className="absolute inset-0 w-full h-full pointer-events-none overflow-visible z-20"
                viewBox={`0 0 ${curScreenW} ${curScreenH}`}
                shapeRendering="geometricPrecision"
                style={{ imageRendering: 'auto' }}
              >
                {allFocuses.map((f, idx) => {
                  if (!f.enabled || !f.showBorder) return null;
                  const bWidth = Math.max(1, Math.round((f.borderWidth || 2) * effectiveZoom));
                  const pixelOffset = bWidth % 2 === 1 ? 0.5 : 0;
                  const fExactX = Math.round(((f.x / 100) * curScreenW) * 10) / 10;
                  const fExactY = Math.round((f.y / 100) * curScreenH) + pixelOffset;
                  const fExactW = Math.round(((f.width / 100) * curScreenW) * 10) / 10;
                  const fExactH = Math.round((f.height / 100) * curScreenH);

                  let fRadius = 0;
                  if (f.shape === 'pill' || f.shape === 'circle') {
                    fRadius = Math.min(fExactW, fExactH) / 2;
                  } else if (f.shape === 'rectangle') {
                    fRadius = 0;
                  } else {
                    fRadius = Math.min(f.radius * effectiveZoom, fExactW / 2, fExactH / 2);
                  }

                  return f.shape === 'circle' ? (
                    <ellipse
                      key={`contour-border-${f.id || idx}`}
                      cx={fExactX + fExactW / 2}
                      cy={fExactY + fExactH / 2}
                      rx={Math.max(0.1, fExactW / 2)}
                      ry={Math.max(0.1, fExactH / 2)}
                      fill="none"
                      stroke={f.borderColor || '#cc0000'}
                      strokeWidth={bWidth}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray={f.borderStyle === 'dashed' ? '4 4' : undefined}
                    />
                  ) : (
                    <rect
                      key={`contour-border-${f.id || idx}`}
                      x={fExactX}
                      y={fExactY}
                      width={Math.max(0.1, fExactW)}
                      height={Math.max(0.1, fExactH)}
                      rx={fRadius}
                      ry={fRadius}
                      fill="none"
                      stroke={f.borderColor || '#cc0000'}
                      strokeWidth={bWidth}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray={f.borderStyle === 'dashed' ? '4 4' : undefined}
                    />
                  );
                })}
              </svg>

              {/* Visual Magnetic Guidelines (Shown when centered or snapped for active focus) */}
              {!isExporting && showHandles && selectedObjectType === 'zone' && activeFocus.enabled && activeFocus.showHandles !== false && (
                <>
                  {/* Horizontal Center Guide (Vertical axis line at X = 50%) */}
                  {isHorizontallyCentered && (
                    <div
                      id="guide-line-center-x"
                      className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-0 border-l border-dashed border-blue-500/50 z-25 pointer-events-none"
                    />
                  )}

                  {/* Vertical Center Guide (Horizontal axis line at Y = 50%) */}
                  {isVerticallyCentered && (
                    <div
                      id="guide-line-center-y"
                      className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-0 border-t border-dashed border-blue-500/50 z-25 pointer-events-none"
                    />
                  )}
                </>
              )}

              {/* Interactive Visual Focus Boxes for ALL enabled zones */}
              {allFocuses.map((f, idx) => {
                if (!f.enabled) return null;
                const isActive = idx === activeFocusIndex;
                const isSelectedZone = isActive && selectedObjectType === 'zone';
                const isBlur = f.mode === 'blur';
                const showHandlesForZone = showHandles && f.showHandles !== false;
                const canInteract = !isExporting && !isSpacePressed && !isHandToolActive;
                const disableHoverForShape =
                  !f.shape || f.shape === 'pill' || f.shape === 'circle';
                const isZoneHovered =
                  !disableHoverForShape &&
                  canInteract &&
                  hoveredObj?.kind === 'zone' &&
                  hoveredObj.index === idx;
                const isZoneDragged = isActive && isDragging;
                const showHoverFeedback =
                  !disableHoverForShape && (isZoneHovered || (isZoneDragged && canInteract));
                const hoverColor = isBlur ? '#0284c7' : '#2563eb';
                const hoverBg = isBlur ? 'rgba(2, 132, 199, 0.10)' : 'rgba(37, 99, 235, 0.08)';
                const zoneWPx = Math.round(((f.width / 100) * curScreenW) / effectiveZoom);
                const zoneHPx = Math.round(((f.height / 100) * curScreenH) / effectiveZoom);
                const showTagBelow = f.y < 10;

                return (
                  <div
                    key={`interactive-box-${f.id || idx}`}
                    id={`interactive-focus-box-${idx}`}
                    onPointerEnter={() => {
                      if (canInteract && !disableHoverForShape) {
                        setHoveredObj({ kind: 'zone', index: idx });
                      }
                    }}
                    onPointerLeave={() => {
                      if (!disableHoverForShape) {
                        setHoveredObj((prev) =>
                          prev?.kind === 'zone' && prev.index === idx ? null : prev
                        );
                      }
                    }}
                    className={`absolute group touch-none select-none box-border transition-[box-shadow,background-color] duration-75 ${
                      isZoneHovered || isSelectedZone ? 'z-25' : 'z-20'
                    } ${
                      isSpacePressed || isHandToolActive
                        ? 'pointer-events-none'
                        : isZoneDragged
                        ? 'cursor-grabbing'
                        : 'cursor-grab'
                    }`}
                    style={{
                      left: `${f.x}%`,
                      top: `${f.y}%`,
                      width: `${f.width}%`,
                      height: `${f.height}%`,
                      borderRadius:
                        f.shape === 'pill'
                          ? '9999px'
                          : f.shape === 'circle'
                          ? '50%'
                          : f.shape === 'rectangle'
                          ? '0px'
                          : `${f.radius * effectiveZoom}px`,
                      backgroundColor: showHoverFeedback ? hoverBg : 'transparent',
                      border:
                        !f.showBorder && !isExporting
                          ? !showHandlesForZone
                            ? 'none'
                            : isSelectedZone
                            ? isBlur
                              ? '1.5px dashed rgba(2, 132, 199, 0.8)'
                              : '1px dashed rgba(204, 0, 0, 0.6)'
                            : isBlur
                            ? 'none'
                            : '1px dashed rgba(100, 116, 139, 0.4)'
                          : 'none',
                      boxShadow: showHoverFeedback
                        ? `0 0 0 1.5px ${hoverColor}, 0 0 0 3px rgba(255, 255, 255, 0.85)`
                        : 'none',
                    }}
                    tabIndex={0}
                    role="region"
                    aria-label={`Zone ${isBlur ? 'de flou' : 'de focus'} ${f.name || idx + 1}`}
                    onKeyDown={(e) => {
                      if (
                        isSelectedZone &&
                        ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)
                      ) {
                        e.preventDefault();
                        e.stopPropagation();
                        // Standard: 1px, Précision Alt: 0.1px (micro-ajustement), Grand pas Shift: 10px
                        const stepPx = e.altKey ? 0.1 : e.shiftKey ? 10 : 1;
                        const stepXPct = (stepPx / curScreenW) * 100;
                        const stepYPct = (stepPx / curScreenH) * 100;

                        let deltaX = 0;
                        let deltaY = 0;
                        if (e.key === 'ArrowLeft') deltaX = -stepXPct;
                        if (e.key === 'ArrowRight') deltaX = stepXPct;
                        if (e.key === 'ArrowUp') deltaY = -stepYPct;
                        if (e.key === 'ArrowDown') deltaY = stepYPct;

                        onUpdateFocus(
                          {
                            x: Math.round((f.x + deltaX) * 1000) / 1000,
                            y: Math.round((f.y + deltaY) * 1000) / 1000,
                          },
                          idx
                        );
                      }
                    }}
                    onPointerDown={(e) => handlePointerDown(e, 'move', idx)}
                  >
                    {/* Illustrator-style Smart Object Hover Tag */}
                    {showHoverFeedback && (
                      <div
                        className={`absolute left-1/2 -translate-x-1/2 z-40 pointer-events-none px-2 py-0.5 rounded-md shadow-md border border-white/40 text-[10px] font-semibold text-white whitespace-nowrap flex items-center gap-1.5 ${
                          showTagBelow ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
                        } ${isBlur ? 'bg-sky-600' : 'bg-blue-600'}`}
                      >
                        <span>{isBlur ? '💧' : '🎯'}</span>
                        <span>{f.name || `Zone ${idx + 1}`}</span>
                        <span className="font-mono text-[9px] opacity-85">
                          {zoneWPx}×{zoneHPx}px
                        </span>
                        <span className="px-1 py-0.2 rounded bg-white/20 text-[8.5px] uppercase tracking-wide">
                          {isSelectedZone ? 'Actif' : 'Cliquer'}
                        </span>
                      </div>
                    )}

                    {/* Illustrator-style Corner Anchor Previews on Hover (when active handles aren't already shown) */}
                    {isZoneHovered && (!isSelectedZone || !showHandlesForZone) && (
                      <div className="absolute inset-0 pointer-events-none">
                        <span
                          className={`absolute -top-0.5 -left-0.5 w-1.5 h-1.5 bg-white border ${
                            isBlur ? 'border-sky-600' : 'border-blue-600'
                          }`}
                        />
                        <span
                          className={`absolute -top-0.5 -right-0.5 w-1.5 h-1.5 bg-white border ${
                            isBlur ? 'border-sky-600' : 'border-blue-600'
                          }`}
                        />
                        <span
                          className={`absolute -bottom-0.5 -left-0.5 w-1.5 h-1.5 bg-white border ${
                            isBlur ? 'border-sky-600' : 'border-blue-600'
                          }`}
                        />
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-1.5 h-1.5 bg-white border ${
                            isBlur ? 'border-sky-600' : 'border-blue-600'
                          }`}
                        />
                      </div>
                    )}

                    {/* Subtle Inner Crosshair on active focus zone (only when handles are enabled) */}
                    {!isExporting && isSelectedZone && showHandlesForZone && (
                      <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-[inherit]">
                        <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-0 border-t border-dashed border-slate-500/40 opacity-70" />
                        <div className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-0 border-l border-dashed border-slate-500/40 opacity-70" />
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-1 h-1 rounded-full bg-slate-600/60 shadow-2xs" />
                      </div>
                    )}

                    {/* Resize Handles (Only for selected zone when handles enabled) */}
                    {!isExporting && isSelectedZone && showHandlesForZone && (
                      <>
                        {/* Corners */}
                        <div
                          id="handle-nw"
                          title="Redimensionner coin haut gauche"
                          className="absolute -top-0.5 -left-0.5 w-1.5 h-1.5 bg-white rounded-none shadow-xs cursor-nwse-resize z-30 opacity-80 group-hover:opacity-100 hover:!opacity-100 hover:scale-125 transition-transform touch-none after:content-[''] after:absolute after:-inset-2"
                          onPointerDown={(e) => handlePointerDown(e, 'nw', idx)}
                        />
                        <div
                          id="handle-ne"
                          title="Redimensionner coin haut droit"
                          className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 bg-white rounded-none shadow-xs cursor-nesw-resize z-30 opacity-80 group-hover:opacity-100 hover:!opacity-100 hover:scale-125 transition-transform touch-none after:content-[''] after:absolute after:-inset-2"
                          onPointerDown={(e) => handlePointerDown(e, 'ne', idx)}
                        />
                        <div
                          id="handle-sw"
                          title="Redimensionner coin bas gauche"
                          className="absolute -bottom-0.5 -left-0.5 w-1.5 h-1.5 bg-white rounded-none shadow-xs cursor-nesw-resize z-30 opacity-80 group-hover:opacity-100 hover:!opacity-100 hover:scale-125 transition-transform touch-none after:content-[''] after:absolute after:-inset-2"
                          onPointerDown={(e) => handlePointerDown(e, 'sw', idx)}
                        />
                        <div
                          id="handle-se"
                          title="Redimensionner coin bas droit"
                          className="absolute -bottom-0.5 -right-0.5 w-1.5 h-1.5 bg-white rounded-none shadow-xs cursor-nwse-resize z-30 opacity-80 group-hover:opacity-100 hover:!opacity-100 hover:scale-125 transition-transform touch-none after:content-[''] after:absolute after:-inset-2"
                          onPointerDown={(e) => handlePointerDown(e, 'se', idx)}
                        />

                        {/* Edges */}
                        <div
                          id="handle-e"
                          title="Étirer horizontalement"
                          className="absolute top-1/2 -right-0.5 -translate-y-1/2 w-1.5 h-1.5 bg-white rounded-none shadow-xs cursor-ew-resize z-30 opacity-80 group-hover:opacity-100 hover:!opacity-100 hover:scale-125 transition-transform touch-none after:content-[''] after:absolute after:-inset-2"
                          onPointerDown={(e) => handlePointerDown(e, 'e', idx)}
                        />
                        <div
                          id="handle-w"
                          title="Étirer horizontalement"
                          className="absolute top-1/2 -left-0.5 -translate-y-1/2 w-1.5 h-1.5 bg-white rounded-none shadow-xs cursor-ew-resize z-30 opacity-80 group-hover:opacity-100 hover:!opacity-100 hover:scale-125 transition-transform touch-none after:content-[''] after:absolute after:-inset-2"
                          onPointerDown={(e) => handlePointerDown(e, 'w', idx)}
                        />
                        <div
                          id="handle-n"
                          title="Étirer verticalement"
                          className="absolute -top-0.5 left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-white rounded-none shadow-xs cursor-ns-resize z-30 opacity-80 group-hover:opacity-100 hover:!opacity-100 hover:scale-125 transition-transform touch-none after:content-[''] after:absolute after:-inset-2"
                          onPointerDown={(e) => handlePointerDown(e, 'n', idx)}
                        />
                        <div
                          id="handle-s"
                          title="Étirer verticalement"
                          className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-white rounded-none shadow-xs cursor-ns-resize z-30 opacity-80 group-hover:opacity-100 hover:!opacity-100 hover:scale-125 transition-transform touch-none after:content-[''] after:absolute after:-inset-2"
                          onPointerDown={(e) => handlePointerDown(e, 's', idx)}
                        />
                      </>
                    )}
                  </div>
                );
              })}

              {/* Layer 4: Arrow Annotations SVG Render Layer (Crisp Vector Canvas) */}
              {arrows && arrows.length > 0 && (
                <svg
                  id="arrows-canvas-layer"
                  className="absolute inset-0 w-full h-full pointer-events-none z-25 overflow-visible"
                  viewBox={`0 0 ${curScreenW} ${curScreenH}`}
                >
                  {arrows.map((arrow, idx) => {
                    if (!arrow.enabled) return null;
                    const cx = (arrow.x / 100) * curScreenW;
                    const cy = (arrow.y / 100) * curScreenH;
                    const pathD = getArrowSvgPath(arrow, effectiveZoom);
                    const isArrowActive = idx === (activeArrowIndex ?? 0);
                    const canInteract = !isExporting && !isSpacePressed && !isHandToolActive;
                    const isArrowHovered =
                      canInteract && hoveredObj?.kind === 'arrow' && hoveredObj.index === idx;
                    const showArrowHoverOutline =
                      isArrowHovered || (canInteract && isDraggingArrow && isArrowActive);

                    return (
                      <g
                        key={arrow.id || `arrow-svg-${idx}`}
                        transform={`translate(${cx}, ${cy}) rotate(${arrow.rotation ?? 180})`}
                        opacity={arrow.opacity ?? 1.0}
                      >
                        {showArrowHoverOutline && (
                          <>
                            <path
                              d={pathD}
                              fill="none"
                              stroke="rgba(255, 255, 255, 0.9)"
                              strokeWidth={4}
                              strokeLinejoin="round"
                              strokeLinecap="round"
                            />
                            <path
                              d={pathD}
                              fill="none"
                              stroke="#2563eb"
                              strokeWidth={2}
                              strokeLinejoin="round"
                              strokeLinecap="round"
                            />
                          </>
                        )}
                        <path d={pathD} fill={arrow.color || '#cc0000'} />
                      </g>
                    );
                  })}
                </svg>
              )}

              {/* Layer 5: Interactive Arrow Overlays & Controls when not exporting */}
              {!isExporting &&
                arrows &&
                arrows.map((arrow, idx) => {
                  if (!arrow.enabled) return null;
                  const isArrowActive = idx === (activeArrowIndex ?? 0);
                  const isSelectedArrow = isArrowActive && selectedObjectType === 'arrow';
                  const canInteract = !isSpacePressed && !isHandToolActive;
                  const isArrowHovered =
                    canInteract && hoveredObj?.kind === 'arrow' && hoveredObj.index === idx;
                  const showArrowSelectionBox = isSelectedArrow && showHandles;
                  const showArrowBox =
                    isArrowHovered || (isDraggingArrow && isArrowActive) || showArrowSelectionBox;
                  const showArrowHoverTag = isArrowHovered || (isDraggingArrow && isArrowActive);
                  const L = (arrow.size || 40) * effectiveZoom;
                  const boxSize = Math.max(L, (arrow.headWidth || 16) * effectiveZoom) + 16 * effectiveZoom;
                  const showTagBelow = arrow.y < 14;

                  return (
                    <div
                      key={`interactive-arrow-${arrow.id || idx}`}
                      id={`interactive-arrow-${idx}`}
                      tabIndex={0}
                      role="button"
                      aria-label={`Flèche ${arrow.name || idx + 1}`}
                      onPointerEnter={() => {
                        if (canInteract) setHoveredObj({ kind: 'arrow', index: idx });
                      }}
                      onPointerLeave={() => {
                        setHoveredObj((prev) =>
                          prev?.kind === 'arrow' && prev.index === idx ? null : prev
                        );
                      }}
                      onPointerDown={(e) => handleArrowPointerDown(e, idx)}
                      onKeyDown={(e) => {
                        if (
                          isSelectedArrow &&
                          ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)
                        ) {
                          e.preventDefault();
                          e.stopPropagation();
                          // Standard: 1px, Précision Alt: 0.1px (micro-ajustement), Grand pas Shift: 10px
                          const stepPx = e.altKey ? 0.1 : e.shiftKey ? 10 : 1;
                          const stepXPct = (stepPx / curScreenW) * 100;
                          const stepYPct = (stepPx / curScreenH) * 100;

                          let deltaX = 0;
                          let deltaY = 0;
                          if (e.key === 'ArrowLeft') deltaX = -stepXPct;
                          if (e.key === 'ArrowRight') deltaX = stepXPct;
                          if (e.key === 'ArrowUp') deltaY = -stepYPct;
                          if (e.key === 'ArrowDown') deltaY = stepYPct;

                          onUpdateArrow?.(
                            {
                              x: Math.round((arrow.x + deltaX) * 1000) / 1000,
                              y: Math.round((arrow.y + deltaY) * 1000) / 1000,
                            },
                            idx
                          );
                        }
                      }}
                      className={`absolute z-30 touch-none select-none transition-[border-color,background-color] duration-75 ${
                        isSpacePressed || isHandToolActive
                          ? 'pointer-events-none'
                          : isDraggingArrow && isArrowActive
                          ? 'cursor-grabbing'
                          : 'cursor-grab'
                      } ${
                        showArrowBox
                          ? isSelectedArrow
                            ? 'border-[1.5px] border-blue-600 bg-blue-500/[0.06] rounded-[3px]'
                            : 'border-[1.5px] border-blue-600/80 bg-blue-500/[0.05] rounded-[3px]'
                          : 'border border-transparent'
                      }`}
                      style={{
                        left: `${arrow.x}%`,
                        top: `${arrow.y}%`,
                        width: `${boxSize}px`,
                        height: `${boxSize}px`,
                        transform: 'translate(-50%, -50%)',
                      }}
                    >
                      {showArrowBox && (
                        <>
                          {/* Illustrator-style Bounding Box Corner Anchors */}
                          <span className="pointer-events-none absolute -top-0.5 -left-0.5 w-1.5 h-1.5 bg-white border border-blue-600" />
                          <span className="pointer-events-none absolute -top-0.5 -right-0.5 w-1.5 h-1.5 bg-white border border-blue-600" />
                          <span className="pointer-events-none absolute -bottom-0.5 -left-0.5 w-1.5 h-1.5 bg-white border border-blue-600" />
                          <span className="pointer-events-none absolute -bottom-0.5 -right-0.5 w-1.5 h-1.5 bg-white border border-blue-600" />

                          {/* Floating Smart Object Tag on Hover / Drag */}
                          {showArrowHoverTag && (
                            <div
                              className={`absolute left-1/2 -translate-x-1/2 z-40 pointer-events-none px-2 py-0.5 rounded-md shadow-md border border-white/40 bg-blue-600 text-[10px] font-semibold text-white whitespace-nowrap flex items-center gap-1.5 ${
                                showTagBelow ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
                              }`}
                            >
                              <span>↗</span>
                              <span>{arrow.name || `Flèche ${idx + 1}`}</span>
                              <span className="font-mono text-[9px] opacity-85">
                                {arrow.size || 40}×{arrow.headWidth || 16}px
                              </span>
                              <span className="px-1 py-0.2 rounded bg-white/20 text-[8.5px] uppercase tracking-wide">
                                {isSelectedArrow ? 'Actif' : 'Cliquer'}
                              </span>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      </div>

      {/* Info indicator under preview matching theme */}
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium text-slate-400">
        <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
        <span>
          Screen : <strong className="font-mono text-slate-600 font-semibold">{curScreenW} px × {curScreenH} px</strong>
          {' | '}Focus ({activeFocus.name || `Zone ${activeFocusIndex + 1}`}) : <strong className="font-mono text-emerald-600 font-semibold">{activeFocusWPx} px × {activeFocusHPx} px</strong>
          {' | '}Zones : <strong className="font-mono text-blue-600 font-semibold">{allFocuses.filter(f => f.enabled).length}/{allFocuses.length}</strong>
          {arrows && arrows.length > 0 && (
            <>
              {' | '}Flèches : <strong className="font-mono text-rose-600 font-semibold">{arrows.filter(a => a.enabled).length}/{arrows.length}</strong>
            </>
          )}
        </span>
      </div>
    </div>
  );
};
