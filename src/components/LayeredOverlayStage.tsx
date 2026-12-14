import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type {
  BackgroundTemplate,
  BroadcastState,
  LayerTransformMap,
  LiveLayerKey,
  LiveLayersMap,
  LiveLayerTransform,
  LogoBugPosition,
  OverlayLayout,
  OverlayTheme,
  SectionThemeMap,
  SlidePayload,
} from '../types';
import { OverlayStage } from './OverlayStage';

interface LayeredOverlayStageProps {
  slide: SlidePayload;
  theme: OverlayTheme;
  liveLayers?: LiveLayersMap;
  layerTransforms?: LayerTransformMap;
  sectionThemes?: SectionThemeMap;
  customBackgrounds?: BackgroundTemplate[];
  isLiveVisible: boolean;
  isBlackout: boolean;
  isHoldLogo: boolean;
  churchName: string;
  churchLogoUrl?: string;
  holdLogoSize?: number;
  showLogoBug?: boolean;
  logoBugPosition?: LogoBugPosition;
  logoBugSize?: number;
  logoBugOpacity?: number;
  showLogoOnBlackout?: boolean;
  blackoutText?: string;
  holdSubtitle?: string;
  customVideoUrl?: string;
  kenBurns?: boolean;
  isPreviewMonitor?: boolean;
  showSafeGuides?: boolean;
  showAlphaChecker?: boolean;
  revision?: number;
  // Interactive direct drag-to-move / drag-to-scale props (monitor only — never on OBS output)
  interactiveMove?: boolean;
  selectedLayer?: LiveLayerKey | null;
  onSelectLayer?: (layer: LiveLayerKey | null) => void;
  onChangeLayerTransform?: (layer: LiveLayerKey, next: LiveLayerTransform, commit?: boolean) => void;
  onResetLayerTransform?: (layer: LiveLayerKey) => void;
  className?: string;
}

const LAYER_ORDER: LiveLayerKey[] = ['scripture', 'songs', 'other', 'preacher'];

const LAYER_LABELS: Record<LiveLayerKey, string> = {
  scripture: 'Scripture',
  songs: 'Songs',
  preacher: 'Preacher L3',
  other: 'Social / Cue',
};

const SNAP_THRESHOLD_PX = 20;

export function clampLayerTransform(t: LiveLayerTransform): LiveLayerTransform {
  const x = Math.round(Math.max(-920, Math.min(920, Number.isFinite(t.x) ? t.x : 0)));
  const y = Math.round(Math.max(-500, Math.min(500, Number.isFinite(t.y) ? t.y : 0)));
  const scale = Number(
    Math.max(0.45, Math.min(1.45, Number.isFinite(t.scale) ? t.scale : 1)).toFixed(2),
  );
  return {
    x,
    y,
    scale,
    ...(typeof t.zIndex === 'number' && Number.isFinite(t.zIndex) ? { zIndex: t.zIndex } : {}),
  };
}

/** Natural hitbox in 1920x1080 space corresponding to an OverlayStage layout */
function getLayoutHitbox(layout: OverlayLayout): { x: number; y: number; w: number; h: number } {
  switch (layout) {
    case 'lower-third':
      return { x: 96, y: 760, w: 1728, h: 256 };
    case 'upper-ribbon':
      return { x: 96, y: 58, w: 1728, h: 245 };
    case 'side-card':
      return { x: 1090, y: 120, w: 750, h: 840 };
    case 'dual-split':
      return { x: 104, y: 205, w: 1712, h: 670 };
    case 'fullscreen':
    default:
      return { x: 184, y: 230, w: 1552, h: 620 };
  }
}

/** 9-point quick anchor helper returning 1920x1080 offset (x, y) for a layer's layout */
export function computeAnchorOffset(
  layout: OverlayLayout,
  col: 'left' | 'center' | 'right',
  row: 'top' | 'middle' | 'bottom',
  scale = 1,
): { x: number; y: number } {
  const box = getLayoutHitbox(layout);
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const halfW = (box.w * scale) / 2;
  const halfH = (box.h * scale) / 2;
  const marginX = 64;
  const marginY = 52;

  let targetCx = 960;
  if (col === 'left') targetCx = Math.max(marginX + halfW, 960 - Math.max(180, (1920 - box.w * scale) / 2 - marginX));
  if (col === 'right') targetCx = Math.min(1920 - marginX - halfW, 960 + Math.max(180, (1920 - box.w * scale) / 2 - marginX));

  let targetCy = 540;
  if (row === 'top') targetCy = marginY + halfH;
  if (row === 'bottom') targetCy = 1080 - marginY - halfH;

  // For wide bars with little horizontal travel, still allow intentional subtle shift
  const rawX = col === 'center' ? 0 : targetCx - cx;
  const rawY = targetCy - cy;

  return {
    x: Math.round(Math.max(-920, Math.min(920, rawX))),
    y: Math.round(Math.max(-500, Math.min(500, rawY))),
  };
}

function isThemeAlpha(t: OverlayTheme): boolean {
  return Boolean(t.transparentBg || t.backgroundId === 'alpha-transparent');
}

function isThemeChroma(t: OverlayTheme): boolean {
  return !isThemeAlpha(t) && Boolean(t.chromaKey || t.backgroundId === 'chroma-green');
}

function hasSlideText(s?: SlidePayload): boolean {
  return Boolean(s && s.kind !== 'empty' && (s.body.trim() || s.title.trim()));
}

export function resolveLayerTheme(
  layer: LiveLayerKey,
  baseTheme: OverlayTheme,
  sectionThemes?: SectionThemeMap,
): OverlayTheme {
  if (layer === 'preacher') {
    const custom = sectionThemes?.preacher;
    if (custom) {
      return { ...custom, layout: custom.layout || 'lower-third' };
    }
    // Always keep preacher lower-third compact so it coexists cleanly with Scripture & Songs
    return {
      ...baseTheme,
      layout: 'lower-third',
      transparentBg: true,
    };
  }
  if (layer === 'scripture' && sectionThemes?.scripture) {
    return sectionThemes.scripture;
  }
  if (layer === 'songs' && sectionThemes?.songs) {
    return sectionThemes.songs;
  }
  return baseTheme;
}

export function resolveBackdropTheme(
  baseTheme: OverlayTheme,
  liveLayers?: LiveLayersMap,
  sectionThemes?: SectionThemeMap,
  isLiveVisible = true,
): OverlayTheme {
  if (!liveLayers || !isLiveVisible) return baseTheme;
  const activeOpaque: Array<{ key: LiveLayerKey; theme: OverlayTheme; updatedAt: number }> = [];
  const activeKeys: LiveLayerKey[] = [];
  for (const key of ['scripture', 'songs', 'other', 'preacher'] as LiveLayerKey[]) {
    const entry = liveLayers[key];
    if (entry?.visible && hasSlideText(entry.slide)) {
      activeKeys.push(key);
      const t = resolveLayerTheme(key, baseTheme, sectionThemes);
      if (!isThemeAlpha(t)) {
        activeOpaque.push({ key, theme: t, updatedAt: entry.updatedAt || 0 });
      }
    }
  }
  if (activeOpaque.length > 0) {
    const primary = activeOpaque.find((a) => a.key === 'scripture' || a.key === 'songs');
    if (primary) {
      const bothMain = activeOpaque.filter((a) => a.key === 'scripture' || a.key === 'songs');
      bothMain.sort((a, b) => b.updatedAt - a.updatedAt);
      return bothMain[0].theme;
    }
    return activeOpaque[0].theme;
  }
  if (activeKeys.length > 0) {
    return { ...baseTheme, transparentBg: true, backgroundId: 'alpha-transparent' };
  }
  return baseTheme;
}

export function resolveCompositeTransparency(state: BroadcastState): {
  isAlpha: boolean;
  isChroma: boolean;
} {
  if (state.isHoldLogo) {
    return {
      isAlpha: isThemeAlpha(state.theme),
      isChroma: isThemeChroma(state.theme),
    };
  }
  const hasLayers = Boolean(
    state.liveLayers && Object.values(state.liveLayers).some((l) => l && hasSlideText(l.slide)),
  );
  const backdropTheme = hasLayers
    ? resolveBackdropTheme(state.theme, state.liveLayers, state.sectionThemes, state.isLiveVisible)
    : state.theme;
  const isAlpha = isThemeAlpha(backdropTheme);
  const isChroma = isThemeChroma(backdropTheme);
  return { isAlpha, isChroma };
}

interface DragSession {
  mode: 'move' | 'scale';
  layer: LiveLayerKey;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startX: number;
  startY: number;
  startScale: number;
  zIndex?: number;
}

export function LayeredOverlayStage({
  slide,
  theme,
  liveLayers,
  layerTransforms,
  sectionThemes,
  customBackgrounds = [],
  isLiveVisible,
  isBlackout,
  isHoldLogo,
  churchName,
  churchLogoUrl,
  holdLogoSize,
  showLogoBug,
  logoBugPosition,
  logoBugSize,
  logoBugOpacity,
  showLogoOnBlackout,
  blackoutText,
  holdSubtitle,
  customVideoUrl,
  kenBurns = true,
  isPreviewMonitor = false,
  showSafeGuides = false,
  showAlphaChecker = true,
  revision = 0,
  interactiveMove = false,
  selectedLayer = null,
  onSelectLayer,
  onChangeLayerTransform,
  onResetLayerTransform,
  className = '',
}: LayeredOverlayStageProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [canvasScale, setCanvasScale] = useState(1);
  const [hoveredLayer, setHoveredLayer] = useState<LiveLayerKey | null>(null);
  const [dragState, setDragState] = useState<{
    layer: LiveLayerKey;
    mode: 'move' | 'scale';
    x: number;
    y: number;
    scale: number;
    snapX: boolean;
    snapY: boolean;
  } | null>(null);
  const dragRef = useRef<DragSession | null>(null);
  const lastEmitRef = useRef<number>(0);

  useEffect(() => {
    if (!interactiveMove) return;
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCanvasScale(Math.min(rect.width / 1920, rect.height / 1080));
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [interactiveMove]);

  const hasMultiLayerMap = Boolean(liveLayers && Object.keys(liveLayers).length > 0);

  if (!hasMultiLayerMap) {
    return (
      <OverlayStage
        slide={revision ? { ...slide, id: `${slide.id}_r${revision}` } : slide}
        theme={theme}
        customBackgrounds={customBackgrounds}
        isLiveVisible={isLiveVisible}
        isBlackout={isBlackout}
        isHoldLogo={isHoldLogo}
        churchName={churchName}
        churchLogoUrl={churchLogoUrl}
        holdLogoSize={holdLogoSize}
        showLogoBug={showLogoBug}
        logoBugPosition={logoBugPosition}
        logoBugSize={logoBugSize}
        logoBugOpacity={logoBugOpacity}
        showLogoOnBlackout={showLogoOnBlackout}
        blackoutText={blackoutText}
        holdSubtitle={holdSubtitle}
        customVideoUrl={customVideoUrl}
        kenBurns={kenBurns}
        isPreviewMonitor={isPreviewMonitor}
        showSafeGuides={showSafeGuides}
        showAlphaChecker={showAlphaChecker}
        className={className}
      />
    );
  }

  const activeEntries = LAYER_ORDER.map((key, baseIdx) => {
    const entry = liveLayers?.[key];
    if (!entry || !entry.visible || !hasSlideText(entry.slide)) return null;
    const customZ = layerTransforms?.[key]?.zIndex;
    return {
      key,
      entry,
      baseIdx,
      sortZ: typeof customZ === 'number' ? customZ : baseIdx,
      resolvedTheme: resolveLayerTheme(key, theme, sectionThemes),
    };
  })
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .sort((a, b) => a.sortZ - b.sortZ);

  const backdropTheme = isHoldLogo
    ? theme
    : resolveBackdropTheme(theme, liveLayers, sectionThemes, isLiveVisible);

  const scriptureActive = activeEntries.find((e) => e.key === 'scripture');
  const songsActive = activeEntries.find((e) => e.key === 'songs');
  const preacherActive = activeEntries.find((e) => e.key === 'preacher');
  const bothMainActive = Boolean(scriptureActive && songsActive);
  const bothMainCentered =
    bothMainActive &&
    (scriptureActive!.resolvedTheme.layout === 'fullscreen' ||
      scriptureActive!.resolvedTheme.layout === 'dual-split') &&
    (songsActive!.resolvedTheme.layout === 'fullscreen' ||
      songsActive!.resolvedTheme.layout === 'dual-split');

  const computeAutoPlacement = (
    key: LiveLayerKey,
    layerTheme: OverlayTheme,
  ): { theme: OverlayTheme; offsetX: number; offsetY: number; contentScale: number } => {
    let effTheme = layerTheme;
    const offsetX = 0;
    let offsetY = 0;
    let contentScale = 1;

    if (bothMainCentered) {
      if (key === 'scripture') {
        offsetY = preacherActive ? -255 : -215;
        contentScale = 0.72;
        effTheme = {
          ...layerTheme,
          panelOpacity: Math.max(0.62, layerTheme.panelOpacity),
        };
      } else if (key === 'songs') {
        offsetY = preacherActive ? 85 : 210;
        contentScale = 0.72;
        effTheme = {
          ...layerTheme,
          panelOpacity: Math.max(0.62, layerTheme.panelOpacity),
        };
      }
    } else if (preacherActive && key !== 'preacher') {
      if (layerTheme.layout === 'lower-third') {
        const scriptureIsLower =
          scriptureActive && scriptureActive.resolvedTheme.layout === 'lower-third';
        if (key === 'songs' && scriptureIsLower) {
          offsetY = -360;
        } else if (
          key === 'other' &&
          (scriptureIsLower || songsActive?.resolvedTheme.layout === 'lower-third')
        ) {
          offsetY = -360;
        } else {
          offsetY = -195;
        }
      } else if (layerTheme.layout === 'fullscreen' || layerTheme.layout === 'dual-split') {
        offsetY = -95;
        contentScale = 0.9;
      }
    } else if (bothMainActive && key === 'songs') {
      if (
        scriptureActive?.resolvedTheme.layout === 'lower-third' &&
        layerTheme.layout === 'lower-third'
      ) {
        offsetY = -195;
      } else if (
        scriptureActive?.resolvedTheme.layout === 'upper-ribbon' &&
        layerTheme.layout === 'upper-ribbon'
      ) {
        offsetY = 185;
      }
    }

    if (
      key === 'other' &&
      (scriptureActive || songsActive) &&
      (layerTheme.layout === 'fullscreen' || layerTheme.layout === 'dual-split')
    ) {
      effTheme = {
        ...layerTheme,
        layout: 'upper-ribbon',
        panelOpacity: Math.max(0.76, layerTheme.panelOpacity),
      };
    }

    return { theme: effTheme, offsetX, offsetY, contentScale };
  };

  const resolveEffectivePlacement = (key: LiveLayerKey, layerTheme: OverlayTheme) => {
    const auto = computeAutoPlacement(key, layerTheme);
    // Live dragging overrides everything at 60fps
    if (dragState && dragState.layer === key) {
      return {
        theme: auto.theme,
        offsetX: dragState.x,
        offsetY: dragState.y,
        contentScale: dragState.scale,
        isCustom: true,
        isDragging: true,
      };
    }
    const custom = layerTransforms?.[key];
    if (custom) {
      const clamped = clampLayerTransform(custom);
      return {
        theme: auto.theme,
        offsetX: clamped.x,
        offsetY: clamped.y,
        contentScale: clamped.scale,
        isCustom: clamped.x !== 0 || clamped.y !== 0 || clamped.scale !== 1,
        isDragging: false,
      };
    }
    return {
      theme: auto.theme,
      offsetX: auto.offsetX,
      offsetY: auto.offsetY,
      contentScale: auto.contentScale,
      isCustom: false,
      isDragging: false,
    };
  };

  const beginDrag = (
    e: ReactPointerEvent<HTMLElement>,
    layer: LiveLayerKey,
    mode: 'move' | 'scale',
    currentX: number,
    currentY: number,
    currentScale: number,
  ) => {
    if (!interactiveMove || !onChangeLayerTransform) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    onSelectLayer?.(layer);

    const existingZ = layerTransforms?.[layer]?.zIndex;
    dragRef.current = {
      mode,
      layer,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: currentX,
      startY: currentY,
      startScale: currentScale,
      zIndex: existingZ,
    };
    setDragState({
      layer,
      mode,
      x: currentX,
      y: currentY,
      scale: currentScale,
      snapX: false,
      snapY: false,
    });
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const session = dragRef.current;
    if (!session || session.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const safeScale = canvasScale > 0.01 ? canvasScale : 0.25;
    const dxRef = (e.clientX - session.startClientX) / safeScale;
    const dyRef = (e.clientY - session.startClientY) / safeScale;

    let nextX = session.startX;
    let nextY = session.startY;
    let nextScale = session.startScale;
    let snapX = false;
    let snapY = false;

    if (session.mode === 'move') {
      nextX = session.startX + dxRef;
      nextY = session.startY + dyRef;
      if (!e.shiftKey) {
        if (Math.abs(nextX) <= SNAP_THRESHOLD_PX) {
          nextX = 0;
          snapX = true;
        }
        if (Math.abs(nextY) <= SNAP_THRESHOLD_PX) {
          nextY = 0;
          snapY = true;
        }
      }
    } else {
      // Corner drag-to-scale based on diagonal projection
      const deltaScale = (dxRef + dyRef) / 900;
      nextScale = session.startScale + deltaScale;
      if (!e.shiftKey && Math.abs(nextScale - 1) <= 0.03) {
        nextScale = 1;
      }
    }

    const clamped = clampLayerTransform({
      x: nextX,
      y: nextY,
      scale: nextScale,
      zIndex: session.zIndex,
    });

    setDragState({
      layer: session.layer,
      mode: session.mode,
      x: clamped.x,
      y: clamped.y,
      scale: clamped.scale,
      snapX,
      snapY,
    });

    const now = performance.now();
    if (now - lastEmitRef.current >= 45) {
      lastEmitRef.current = now;
      onChangeLayerTransform?.(session.layer, clamped, false);
    }
  };

  const finishDrag = (e: ReactPointerEvent<HTMLElement>) => {
    const session = dragRef.current;
    if (!session || session.pointerId !== e.pointerId) return;
    e.stopPropagation();
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if already released
    }
    const finalLocal = dragState;
    dragRef.current = null;
    setDragState(null);
    if (finalLocal && finalLocal.layer === session.layer) {
      onChangeLayerTransform?.(
        session.layer,
        clampLayerTransform({
          x: finalLocal.x,
          y: finalLocal.y,
          scale: finalLocal.scale,
          zIndex: session.zIndex,
        }),
        true,
      );
    }
  };

  const showInteractiveHandles =
    interactiveMove && isLiveVisible && !isBlackout && !isHoldLogo && activeEntries.length > 0;

  // Keep subtle vignette for opaque non-alpha backdrops so live screen text pops cleanly
  const isOpaqueBackdrop =
    !isThemeAlpha(backdropTheme) && !isThemeChroma(backdropTheme) && !isBlackout;

  return (
    <div
      ref={stageRef}
      onPointerDown={() => {
        if (interactiveMove && onSelectLayer) onSelectLayer(null);
      }}
      className={`relative w-full h-full overflow-hidden select-none ${className}`}
    >
      {/* Single shared backdrop + blackout + hold logo + corner bug + safe guides */}
      <OverlayStage
        slide={slide}
        theme={backdropTheme}
        customBackgrounds={customBackgrounds}
        isLiveVisible={isLiveVisible}
        isBlackout={isBlackout}
        isHoldLogo={isHoldLogo}
        churchName={churchName}
        churchLogoUrl={churchLogoUrl}
        holdLogoSize={holdLogoSize}
        showLogoBug={showLogoBug}
        logoBugPosition={logoBugPosition}
        logoBugSize={logoBugSize}
        logoBugOpacity={logoBugOpacity}
        showLogoOnBlackout={showLogoOnBlackout}
        blackoutText={blackoutText}
        holdSubtitle={holdSubtitle}
        customVideoUrl={customVideoUrl}
        kenBurns={kenBurns}
        isPreviewMonitor={isPreviewMonitor}
        showSafeGuides={showSafeGuides}
        showAlphaChecker={showAlphaChecker}
        backgroundOnly
        className="absolute inset-0"
      />

      {/* Subtle cinema edge vignette for richer broadcast contrast on opaque scenes */}
      {isOpaqueBackdrop && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            zIndex: 2,
            background:
              'radial-gradient(ellipse 88% 82% at 50% 50%, rgba(0,0,0,0) 48%, rgba(0,0,0,0.34) 100%)',
          }}
        />
      )}

      {/* Simultaneous foreground layers */}
      {isLiveVisible &&
        !isBlackout &&
        !isHoldLogo &&
        activeEntries.map(({ key, entry, resolvedTheme }, idx) => {
          const placed = resolveEffectivePlacement(key, resolvedTheme);
          return (
            <div
              key={key}
              className="absolute inset-0 pointer-events-none"
              style={{ zIndex: 5 + idx }}
            >
              <OverlayStage
                slide={
                  revision
                    ? { ...entry.slide, id: `${entry.slide.id}_l${key}` }
                    : entry.slide
                }
                theme={placed.theme}
                customBackgrounds={customBackgrounds}
                isLiveVisible={entry.visible && isLiveVisible}
                isBlackout={false}
                isHoldLogo={false}
                churchName={churchName}
                kenBurns={false}
                isPreviewMonitor={isPreviewMonitor}
                showAlphaChecker={false}
                foregroundOnly
                horizontalOffsetPx={placed.offsetX}
                verticalOffsetPx={placed.offsetY}
                contentScale={placed.contentScale}
                disableTransformTransition={placed.isDragging}
              />
            </div>
          );
        })}

      {/* Interactive 1920x1080 Drag & Scale Layer Handles (Studio & OBS Dock monitors only) */}
      {showInteractiveHandles && (
        <div
          className="absolute inset-0 flex items-center justify-center pointer-events-none"
          style={{ zIndex: 40 }}
        >
          <div
            className="relative shrink-0"
            style={{
              width: 1920,
              height: 1080,
              transform: `scale(${canvasScale})`,
              transformOrigin: 'center center',
            }}
          >
            {/* Dynamic snap crosshairs — visible only while actively dragging */}
            {dragState && dragState.mode === 'move' && (
              <>
                <div
                  className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 pointer-events-none"
                  style={{
                    width: dragState.snapX ? Math.max(2, 2 / canvasScale) : Math.max(1, 1 / canvasScale),
                    backgroundColor: dragState.snapX
                      ? 'rgba(217, 155, 38, 0.95)'
                      : 'rgba(255, 255, 255, 0.16)',
                  }}
                />
                <div
                  className="absolute left-0 right-0 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{
                    height: dragState.snapY ? Math.max(2, 2 / canvasScale) : Math.max(1, 1 / canvasScale),
                    backgroundColor: dragState.snapY
                      ? 'rgba(217, 155, 38, 0.95)'
                      : 'rgba(255, 255, 255, 0.16)',
                  }}
                />
              </>
            )}

            {activeEntries.map(({ key, resolvedTheme }, idx) => {
              const placed = resolveEffectivePlacement(key, resolvedTheme);
              const box = getLayoutHitbox(placed.theme.layout);
              const isSelected = selectedLayer === key;
              const isHovered = hoveredLayer === key;
              const isDraggingThis = dragState?.layer === key;
              const showChrome = isSelected || isHovered || isDraggingThis;
              const invScale = 1 / Math.max(0.08, canvasScale * placed.contentScale);
              const borderPx = Math.max(2, Math.round(1.75 * invScale));

              return (
                <div
                  key={`handle_${key}`}
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    zIndex: 10 + idx,
                    transform: `translate3d(${Math.round(placed.offsetX)}px, ${Math.round(placed.offsetY)}px, 0) scale(${placed.contentScale})`,
                    transformOrigin: 'center center',
                    transition: isDraggingThis
                      ? 'none'
                      : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                >
                  <div
                    role="button"
                    tabIndex={-1}
                    aria-label={`Drag ${LAYER_LABELS[key]} layer`}
                    onPointerEnter={() => setHoveredLayer(key)}
                    onPointerLeave={() => setHoveredLayer((cur) => (cur === key ? null : cur))}
                    onPointerDown={(e) =>
                      beginDrag(
                        e,
                        key,
                        'move',
                        placed.offsetX,
                        placed.offsetY,
                        placed.contentScale,
                      )
                    }
                    onPointerMove={handlePointerMove}
                    onPointerUp={finishDrag}
                    onPointerCancel={finishDrag}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      onResetLayerTransform?.(key);
                    }}
                    className={`absolute pointer-events-auto touch-none ${
                      isDraggingThis ? 'cursor-grabbing' : 'cursor-grab'
                    }`}
                    style={{
                      left: box.x,
                      top: box.y,
                      width: box.w,
                      height: box.h,
                      borderRadius: 20,
                      outline: showChrome
                        ? isSelected || isDraggingThis
                          ? `${borderPx}px solid #D99B26`
                          : `${borderPx}px dashed rgba(255,255,255,0.58)`
                        : `${borderPx}px solid transparent`,
                      backgroundColor: isDraggingThis
                        ? 'rgba(217, 155, 38, 0.06)'
                        : 'transparent',
                    }}
                  >
                    {/* Crisp inverse-scaled tag so label stays readable on tiny & huge monitors */}
                    {showChrome && (
                      <div
                        className="absolute left-0 top-0 pointer-events-none whitespace-nowrap font-sans font-semibold flex items-center gap-1.5"
                        style={{
                          transform: `translateY(-100%) scale(${invScale})`,
                          transformOrigin: 'bottom left',
                          padding: '2px 7px',
                          marginBottom: 2,
                          borderRadius: 4,
                          fontSize: 10,
                          lineHeight: 1.3,
                          backgroundColor:
                            isSelected || isDraggingThis
                              ? '#D99B26'
                              : 'rgba(11, 13, 17, 0.88)',
                          color: isSelected || isDraggingThis ? '#0B0D11' : '#F8FAFC',
                          boxShadow: '0 2px 8px rgba(0,0,0,0.45)',
                        }}
                      >
                        <span>{LAYER_LABELS[key]}</span>
                        {isDraggingThis && (
                          <span className="font-mono tabular-nums opacity-90">
                            {dragState.mode === 'scale'
                              ? `${Math.round(placed.contentScale * 100)}%`
                              : `${placed.offsetX}, ${placed.offsetY}`}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Bottom-right corner resize handle on selected layer */}
                    {(isSelected || isDraggingThis) && (
                      <div
                        title="Drag corner to scale layer"
                        onPointerDown={(e) =>
                          beginDrag(
                            e,
                            key,
                            'scale',
                            placed.offsetX,
                            placed.offsetY,
                            placed.contentScale,
                          )
                        }
                        onPointerMove={handlePointerMove}
                        onPointerUp={finishDrag}
                        onPointerCancel={finishDrag}
                        className="absolute right-0 bottom-0 cursor-nwse-resize touch-none pointer-events-auto"
                        style={{
                          width: Math.max(24, 14 * invScale),
                          height: Math.max(24, 14 * invScale),
                          transform: 'translate(45%, 45%)',
                          borderRadius: Math.max(4, 3 * invScale),
                          backgroundColor: '#D99B26',
                          border: `${Math.max(2, 1.5 * invScale)}px solid #0B0D11`,
                          boxShadow: '0 2px 10px rgba(0,0,0,0.6)',
                        }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
