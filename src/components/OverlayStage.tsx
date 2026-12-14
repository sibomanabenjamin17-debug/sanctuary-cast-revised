import { Fragment, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type {
  BackgroundTemplate,
  LogoBugPosition,
  OverlayTheme,
  OverlayTransition,
  SlidePayload,
} from '../types';
import { BACKGROUND_TEMPLATES } from '../lib/templates';
import { getInitials, isSafeImageUrl } from '../lib/imageUtils';

interface OverlayStageProps {
  slide: SlidePayload;
  theme: OverlayTheme;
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
  customBackgrounds?: BackgroundTemplate[];
  kenBurns?: boolean;
  isPreviewMonitor?: boolean;
  showSafeGuides?: boolean;
  showAlphaChecker?: boolean;
  foregroundOnly?: boolean;
  backgroundOnly?: boolean;
  horizontalOffsetPx?: number;
  verticalOffsetPx?: number;
  contentScale?: number;
  disableTransformTransition?: boolean;
  className?: string;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return `rgba(11, 13, 17, ${alpha})`;
}

function getTransitionVariants(type: OverlayTransition, reducedMotion: boolean) {
  if (reducedMotion || type === 'cut') {
    return {
      initial: { opacity: 1, y: 0, x: 0, scale: 1, filter: 'blur(0px)' },
      animate: { opacity: 1, y: 0, x: 0, scale: 1, filter: 'blur(0px)' },
      exit: { opacity: 0 },
    };
  }
  switch (type) {
    case 'rise':
      return {
        initial: { opacity: 0, y: 28 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: -18 },
      };
    case 'blur':
      return {
        initial: { opacity: 0, filter: 'blur(14px)', scale: 1.015 },
        animate: { opacity: 1, filter: 'blur(0px)', scale: 1 },
        exit: { opacity: 0, filter: 'blur(10px)', scale: 0.99 },
      };
    case 'slide':
      return {
        initial: { opacity: 0, x: -42 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: 36 },
      };
    case 'scale':
      return {
        initial: { opacity: 0, scale: 0.94 },
        animate: { opacity: 1, scale: 1 },
        exit: { opacity: 0, scale: 1.03 },
      };
    case 'word-reveal':
    case 'crossfade':
    default:
      return {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
      };
  }
}

const PLATFORM_LABELS: Record<string, string> = {
  youtube: 'YouTube Live',
  facebook: 'Facebook Live',
  instagram: 'Instagram',
  x: 'X / Post',
  prayer: 'Prayer Request',
  congregation: 'Congregation',
};

export function OverlayStage({
  slide,
  theme,
  isLiveVisible,
  isBlackout,
  isHoldLogo,
  churchName,
  churchLogoUrl = '',
  holdLogoSize = 176,
  showLogoBug = false,
  logoBugPosition = 'top-right',
  logoBugSize = 88,
  logoBugOpacity = 0.85,
  showLogoOnBlackout = false,
  blackoutText,
  holdSubtitle,
  customVideoUrl = '',
  customBackgrounds = [],
  kenBurns = true,
  isPreviewMonitor = false,
  showSafeGuides = false,
  showAlphaChecker = true,
  foregroundOnly = false,
  backgroundOnly = false,
  horizontalOffsetPx = 0,
  verticalOffsetPx = 0,
  contentScale = 1,
  disableTransformTransition = false,
  className = '',
}: OverlayStageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [imgFailed, setImgFailed] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const reducedMotion = Boolean(useReducedMotion());

  const template =
    customBackgrounds.find((t) => t.id === theme.backgroundId) ||
    BACKGROUND_TEMPLATES.find((t) => t.id === theme.backgroundId) ||
    BACKGROUND_TEMPLATES[0];

  const resolvedGradientCss = theme.customBgCss?.trim() || template.gradientCss;
  const resolvedPatternCss = theme.customBgPattern ?? template.patternCss ?? '';
  const resolvedVignette =
    typeof theme.customBgVignette === 'number'
      ? theme.customBgVignette
      : (template.vignetteOpacity ?? 0);
  const resolvedImgBlur =
    typeof theme.customBgBlur === 'number' ? theme.customBgBlur : (template.imageBlur ?? 0);
  const resolvedImgBrightness =
    typeof theme.customBgBrightness === 'number'
      ? theme.customBgBrightness
      : (template.imageBrightness ?? 1);

  const resolvedImg = theme.customBgUrl?.trim() ? theme.customBgUrl.trim() : template.imageUrl || '';
  const validLogoUrl = isSafeImageUrl(churchLogoUrl) && !logoFailed ? churchLogoUrl.trim() : '';
  const validAvatarUrl = isSafeImageUrl(slide.avatarUrl) && !avatarFailed ? slide.avatarUrl!.trim() : '';

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedImg]);

  useEffect(() => {
    setLogoFailed(false);
  }, [churchLogoUrl]);

  useEffect(() => {
    setAvatarFailed(false);
  }, [slide.avatarUrl]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateScale = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setScale(Math.min(rect.width / 1920, rect.height / 1080));
      }
    };
    updateScale();
    const ro = new ResizeObserver(updateScale);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const isAlphaMode =
    theme.transparentBg || template.id === 'alpha-transparent';
  const isChromaMode =
    !isAlphaMode && (theme.chromaKey || template.id === 'chroma-green');

  const fontClass =
    theme.fontFamily === 'serif'
      ? 'font-serif'
      : theme.fontFamily === 'mono'
        ? 'font-mono'
        : 'font-sans';

  const durationSec =
    reducedMotion || theme.transition === 'cut'
      ? 0.01
      : Math.max(0.08, Math.min(2.5, theme.transitionMs / 1000));

  const variants = getTransitionVariants(theme.transition, reducedMotion);

  // Reference 1920x1080 font sizing scaled proportionally
  const baseFontPx = theme.fontSize * 1.48;
  const shadowCss =
    theme.shadowStrength > 0
      ? `0 ${Math.round(4 * theme.shadowStrength)}px ${Math.round(28 * theme.shadowStrength)}px rgba(0,0,0,${(
          0.9 * theme.shadowStrength
        ).toFixed(2)})`
      : 'none';

  const panelBg = hexToRgba(theme.panelColor, theme.panelOpacity);
  const panelBorder =
    theme.panelOpacity > 0.12
      ? '1px solid rgba(255,255,255,0.12)'
      : '1px solid transparent';

  const slideKey = `${slide.id}-${slide.title}-${slide.body.slice(0, 24)}-${theme.layout}`;
  const hasContent =
    !backgroundOnly &&
    isLiveVisible &&
    !isBlackout &&
    !isHoldLogo &&
    slide.kind !== 'empty' &&
    Boolean(slide.body.trim() || slide.title.trim());

  const renderBodyText = (text: string, verseNum?: number) => {
    const showNum = theme.showVerseNumbers && slide.kind === 'verse' && verseNum;
    if (theme.transition === 'word-reveal' && !reducedMotion) {
      const lines = text.split('\n');
      let wordIdx = 0;
      return (
        <>
          {showNum && (
            <sup
              className="font-mono tabular-nums mr-3 font-semibold opacity-85"
              style={{ color: theme.accentColor, fontSize: '0.48em' }}
            >
              {verseNum}
            </sup>
          )}
          {lines.map((line, lIdx) => {
            const lineWords = line.split(/\s+/).filter(Boolean);
            return (
              <Fragment key={`line-${lIdx}`}>
                {lIdx > 0 && <br />}
                {lineWords.map((word) => {
                  const currentIdx = wordIdx++;
                  return (
                    <motion.span
                      key={`${currentIdx}-${word}`}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: Math.min(0.42, durationSec),
                        delay: Math.min(currentIdx * 0.028, 0.9),
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className="inline-block mr-[0.28em]"
                    >
                      {word}
                    </motion.span>
                  );
                })}
              </Fragment>
            );
          })}
        </>
      );
    }

    return (
      <span className="whitespace-pre-line">
        {showNum && (
          <sup
            className="font-mono tabular-nums mr-3 font-semibold opacity-85"
            style={{ color: theme.accentColor, fontSize: '0.48em' }}
          >
            {verseNum}
          </sup>
        )}
        {text}
      </span>
    );
  };

  const renderMetaHeader = () => {
    if (slide.kind === 'social') {
      const plat = PLATFORM_LABELS[slide.platform || 'congregation'] || 'Live Feed';
      return (
        <div
          className="flex items-center gap-4 text-[26px] font-sans font-semibold tracking-wide"
          style={{
            color: theme.accentColor,
            justifyContent:
              theme.textAlign === 'center'
                ? 'center'
                : theme.textAlign === 'right'
                  ? 'flex-end'
                  : 'flex-start',
          }}
        >
          <span>{slide.title}</span>
          {slide.subtitle && (
            <>
              <span className="opacity-45" aria-hidden="true">·</span>
              <span className="font-normal opacity-80" style={{ color: theme.textColor }}>
                {slide.subtitle}
              </span>
            </>
          )}
          <span className="opacity-45" aria-hidden="true">·</span>
          <span className="font-normal opacity-75">{plat}</span>
        </div>
      );
    }

    if (slide.kind === 'lower-third') {
      return null;
    }

    return (
      <div
        className="flex items-center gap-4 font-sans font-semibold tracking-wide"
        style={{
          color: theme.accentColor,
          fontSize: theme.layout === 'fullscreen' ? '34px' : '27px',
          justifyContent:
            theme.textAlign === 'center'
              ? 'center'
              : theme.textAlign === 'right'
                ? 'flex-end'
                : 'flex-start',
        }}
      >
        <span>{slide.title}</span>
        {theme.showTranslation && slide.subtitle && (
          <>
            <span className="opacity-40" aria-hidden="true">·</span>
            <span className="font-normal opacity-80" style={{ color: theme.textColor, fontSize: '0.78em' }}>
              {slide.subtitle}
            </span>
          </>
        )}
      </div>
    );
  };

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden select-none ${
        !foregroundOnly && isAlphaMode && isPreviewMonitor && showAlphaChecker
          ? 'alpha-checkerboard'
          : ''
      } ${className}`}
      style={{
        backgroundColor: foregroundOnly
          ? 'transparent'
          : isBlackout
            ? '#000000'
            : isChromaMode
              ? '#00B140'
              : isAlphaMode
                ? 'transparent'
                : '#07090d',
      }}
    >
      {/* Scaled 1920x1080 Broadcast Reference Canvas */}
      <div
        className="absolute left-1/2 top-1/2 origin-center overflow-hidden"
        style={{
          width: 1920,
          height: 1080,
          transform: `translate(-50%, -50%) scale(${scale})`,
        }}
      >
        {/* Background Layer */}
        {!foregroundOnly && !isBlackout && !isAlphaMode && !isChromaMode && (
          <div className="absolute inset-0 overflow-hidden" style={{ background: resolvedGradientCss }}>
            {customVideoUrl ? (
              <video
                key={customVideoUrl}
                src={customVideoUrl}
                autoPlay
                loop
                muted
                playsInline
                className="w-full h-full object-cover"
              />
            ) : resolvedImg && !imgFailed ? (
              <img
                src={resolvedImg}
                alt={template.name}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className={`w-full h-full object-cover ${
                  kenBurns && !reducedMotion ? 'animate-sanctuary-kenburns' : ''
                }`}
                style={{
                  filter:
                    resolvedImgBlur > 0 || resolvedImgBrightness !== 1
                      ? `blur(${resolvedImgBlur}px) brightness(${resolvedImgBrightness})`
                      : undefined,
                  transform: resolvedImgBlur > 0 ? 'scale(1.06)' : undefined,
                }}
              />
            ) : template.motionClass ? (
              <div
                className={`absolute -inset-24 ${template.motionClass}`}
                style={{ background: resolvedGradientCss }}
              />
            ) : null}

            {/* Atmospheric Pattern Overlay (custom & architectural presets) */}
            {resolvedPatternCss && (
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  backgroundImage: resolvedPatternCss,
                  backgroundSize: resolvedPatternCss.includes('linear-gradient(90deg') && !resolvedPatternCss.includes('repeating-')
                    ? '64px 64px'
                    : undefined,
                }}
              />
            )}

            {/* Optional Custom Vignette */}
            {resolvedVignette > 0 && (
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background: `radial-gradient(ellipse 74% 68% at 50% 48%, transparent 35%, rgba(4,6,10,${Math.min(
                    0.92,
                    resolvedVignette,
                  ).toFixed(2)}) 100%)`,
                }}
              />
            )}

            {/* Measured Contrast Scrim for WCAG AA legibility */}
            {theme.scrimOpacity > 0 && (
              <div
                className="absolute inset-0"
                style={{
                  background: `radial-gradient(ellipse 90% 80% at 50% 50%, rgba(7,9,13,${(
                    theme.scrimOpacity * 0.78
                  ).toFixed(2)}) 0%, rgba(7,9,13,${Math.min(0.96, theme.scrimOpacity * 1.18).toFixed(
                    2,
                  )}) 100%)`,
                }}
              />
            )}
          </div>
        )}

        {/* Blackout Screen — displays NYAKISI RGC cleanly on pure black */}
        <AnimatePresence>
          {!foregroundOnly && isBlackout && (
            <motion.div
              key="blackout-wordmark"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-0 bg-black flex flex-col items-center justify-center text-center px-24 gap-8"
            >
              {showLogoOnBlackout && validLogoUrl && (
                <img
                  src={validLogoUrl}
                  alt={churchName || 'Church logo'}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoFailed(true)}
                  className="object-contain opacity-90"
                  style={{
                    maxWidth: Math.min(220, Math.max(84, holdLogoSize * 0.78)),
                    maxHeight: Math.min(220, Math.max(84, holdLogoSize * 0.78)),
                  }}
                />
              )}
              <span
                className="font-sans font-bold uppercase tracking-[0.16em] text-white"
                style={{
                  fontSize: 128,
                  lineHeight: 1.08,
                  textWrap: 'balance',
                }}
              >
                {(blackoutText || churchName || 'NYAKISI RGC').toUpperCase()}
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Sanctuary Hold / Logo Screen */}
        <AnimatePresence>
          {!foregroundOnly && isHoldLogo && !isBlackout && (
            <motion.div
              key="hold-logo"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-0 flex flex-col items-center justify-center text-center px-28"
            >
              {validLogoUrl ? (
                <div className="mb-10 flex items-center justify-center">
                  <img
                    src={validLogoUrl}
                    alt={churchName || 'Church logo'}
                    referrerPolicy="no-referrer"
                    onError={() => setLogoFailed(true)}
                    className="object-contain"
                    style={{
                      maxWidth: Math.min(460, Math.max(96, holdLogoSize * 1.45)),
                      maxHeight: Math.min(340, Math.max(96, holdLogoSize)),
                      filter: 'drop-shadow(0 14px 36px rgba(0,0,0,0.65))',
                    }}
                  />
                </div>
              ) : (
                <div
                  className="w-20 h-20 rounded-full flex items-center justify-center mb-10 border"
                  style={{ borderColor: hexToRgba(theme.accentColor, 0.55), color: theme.accentColor }}
                >
                  <svg viewBox="0 0 32 32" className="w-9 h-9" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path d="M16 4v24M8 12h16" strokeLinecap="round" />
                  </svg>
                </div>
              )}
              <h2
                className="font-serif font-semibold tracking-tight"
                style={{
                  color: theme.textColor,
                  fontSize: 92,
                  textShadow: shadowCss,
                  textWrap: 'balance',
                }}
              >
                {churchName || 'Nyakisi RGC'}
              </h2>
              <p
                className="font-sans mt-5 tracking-[0.22em] text-[24px] opacity-80"
                style={{ color: theme.accentColor }}
              >
                {(holdSubtitle || 'WORSHIP GATHERING').toUpperCase()}
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Active Animated Content Overlay */}
        <div
          className="absolute inset-0"
          style={
            horizontalOffsetPx !== 0 || verticalOffsetPx !== 0 || contentScale !== 1
              ? {
                  transform: `translate3d(${Math.round(horizontalOffsetPx)}px, ${Math.round(verticalOffsetPx)}px, 0) scale(${contentScale})`,
                  transformOrigin: 'center center',
                  transition: disableTransformTransition
                    ? 'none'
                    : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
                  willChange: disableTransformTransition ? 'transform' : undefined,
                }
              : {
                  transform: 'translate3d(0px, 0px, 0) scale(1)',
                  transformOrigin: 'center center',
                  transition: disableTransformTransition
                    ? 'none'
                    : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
                }
          }
        >
        <AnimatePresence mode="wait">
          {hasContent && (
            <motion.div
              key={slideKey}
              initial={variants.initial}
              animate={variants.animate}
              exit={variants.exit}
              transition={{ duration: durationSec, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-0"
            >
              {/* 1. FULLSCREEN CENTER */}
              {theme.layout === 'fullscreen' && (
                <div className="w-full h-full flex items-center justify-center px-[132px] py-[104px]">
                  <div
                    className="w-full max-w-[1540px] px-[76px] py-[62px] space-y-7"
                    style={{
                      backgroundColor: panelBg,
                      border: panelBorder,
                      borderRadius: theme.borderRadius * 1.5,
                      backdropFilter: theme.backdropBlur > 0 ? `blur(${theme.backdropBlur}px)` : undefined,
                      textAlign: theme.textAlign,
                      boxShadow:
                        theme.panelOpacity > 0.14
                          ? '0 28px 80px rgba(0,0,0,0.52), 0 6px 20px rgba(0,0,0,0.34), inset 0 1px 0 rgba(255,255,255,0.16)'
                          : undefined,
                    }}
                  >
                    {slide.kind === 'lower-third' ? (
                      <div className="flex flex-col items-center text-center gap-6">
                        {(validAvatarUrl || slide.preacherStyle || slide.sermonHeading) && (
                          <div
                            className="w-[184px] h-[184px] overflow-hidden shrink-0 flex items-center justify-center"
                            style={{
                              borderRadius:
                                slide.avatarShape === 'square'
                                  ? 10
                                  : slide.avatarShape === 'rounded'
                                    ? 32
                                    : 9999,
                              border: `4px solid ${theme.accentColor}`,
                              backgroundColor: hexToRgba(theme.panelColor, 0.92),
                              boxShadow: '0 22px 54px rgba(0,0,0,0.55)',
                            }}
                          >
                            {validAvatarUrl ? (
                              <img
                                src={validAvatarUrl}
                                alt={slide.title}
                                referrerPolicy="no-referrer"
                                onError={() => setAvatarFailed(true)}
                                className={`w-full h-full object-cover ${
                                  slide.avatarPosition === 'top'
                                    ? 'object-top'
                                    : slide.avatarPosition === 'bottom'
                                      ? 'object-bottom'
                                      : 'object-center'
                                }`}
                              />
                            ) : (
                              <span
                                className="font-serif font-bold text-[66px]"
                                style={{ color: theme.accentColor }}
                              >
                                {getInitials(slide.title)}
                              </span>
                            )}
                          </div>
                        )}
                        <div className="space-y-3">
                          {slide.body && (
                            <div
                              className="font-sans font-bold uppercase tracking-[0.18em] text-[28px]"
                              style={{ color: theme.accentColor, textShadow: shadowCss }}
                            >
                              {slide.body}
                            </div>
                          )}
                          <div
                            className={`${fontClass} font-bold leading-tight`}
                            style={{ color: theme.textColor, fontSize: Math.min(86, baseFontPx * 1.24), textShadow: shadowCss }}
                          >
                            {slide.title}
                          </div>
                          {slide.sermonHeading && (
                            <div
                              className="font-sans text-[40px] font-medium pt-2 opacity-95"
                              style={{ color: theme.textColor, textShadow: shadowCss }}
                            >
                              “{slide.sermonHeading}”
                            </div>
                          )}
                          {slide.subtitle && (
                            <div
                              className="font-mono text-[24px] tracking-wider opacity-80 pt-1"
                              style={{ color: theme.accentColor }}
                            >
                              {slide.subtitle}
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <>
                        {slide.kind === 'point' && renderMetaHeader()}
                        {slide.kind === 'social' && renderMetaHeader()}
                        {(() => {
                          const rawLen = slide.body.length;
                          const lineCount = slide.body.split('\n').length;
                          const fsScale =
                            rawLen > 520 || lineCount >= 8
                              ? 0.56
                              : rawLen > 380 || lineCount >= 6
                                ? 0.66
                                : rawLen > 270 || lineCount >= 5
                                  ? 0.76
                                  : rawLen > 180
                                    ? 0.86
                                    : 1;
                          const fsFontPx = Math.max(30, Math.round(baseFontPx * fsScale));
                          return (
                            <div
                              className={`${fontClass} ${slide.kind === 'quote' && !slide.id.startsWith('song_') ? 'italic' : 'font-normal'}`}
                              style={{
                                color: theme.textColor,
                                fontSize: fsFontPx,
                                lineHeight: rawLen > 270 ? Math.min(theme.lineHeight, 1.38) : theme.lineHeight,
                                letterSpacing: `${theme.letterSpacing}em`,
                                textShadow: shadowCss,
                                textWrap: 'balance',
                                overflowWrap: 'break-word',
                              }}
                            >
                              {slide.kind === 'quote' && !slide.id.startsWith('song_')
                                ? `“${slide.body}”`
                                : renderBodyText(slide.body, slide.verseNumber)}
                            </div>
                          );
                        })()}
                        {slide.kind !== 'point' && slide.kind !== 'social' && (
                          <div className="pt-2">{renderMetaHeader()}</div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* 2. LOWER THIRD BROADCAST (4 selectable TV-grade scripture styles) */}
              {theme.layout === 'lower-third' && (() => {
                const ltStyle = theme.lowerThirdStyle || 'broadcast-bar';
                const bottomPad = Math.min(180, Math.max(20, theme.lowerThirdMargin ?? 60));
                const isSong = slide.id.startsWith('song_');
                const bodyLen = slide.body.length;
                const lengthScale =
                  bodyLen > 380
                    ? 0.54
                    : bodyLen > 280
                      ? 0.62
                      : bodyLen > 190
                        ? 0.7
                        : bodyLen > 120
                          ? 0.78
                          : 0.84;
                const ltFontPx = Math.min(50, Math.max(23, Math.round(baseFontPx * lengthScale)));
                const ltBodyNode =
                  slide.kind === 'quote' && !isSong
                    ? `“${slide.body}”`
                    : renderBodyText(slide.body, slide.verseNumber);
                const justifyClass =
                  theme.textAlign === 'center'
                    ? 'justify-center'
                    : theme.textAlign === 'right'
                      ? 'justify-end'
                      : 'justify-start';
                const itemsClass =
                  theme.textAlign === 'center'
                    ? 'items-center'
                    : theme.textAlign === 'right'
                      ? 'items-end'
                      : 'items-start';
                const subtitleShort = slide.translationCode || slide.subtitle?.split('·')[0]?.trim() || '';
                const showDual = Boolean(theme.lowerThirdShowDual && slide.secondaryBody);
                const strongShadow = '0 3px 14px rgba(0,0,0,0.95), 0 8px 32px rgba(0,0,0,0.82)';
                const brandTag = (churchName || 'Nyakisi RGC').toUpperCase();

                // Dedicated TV-grade Preacher Lower Third (photo + name + title + sermon heading)
                if (
                  slide.kind === 'lower-third' &&
                  Boolean(validAvatarUrl || slide.sermonHeading || slide.preacherStyle)
                ) {
                  const pStyle = slide.preacherStyle || 'broadcast-plate';
                  const pAlign = slide.preacherAlign || 'left';
                  const isRight = pAlign === 'right';
                  const isCenter = pAlign === 'center';
                  const showBrand = slide.showChurchTag !== false;
                  const avatarRadius =
                    slide.avatarShape === 'square'
                      ? 10
                      : slide.avatarShape === 'rounded'
                        ? 26
                        : 9999;
                  const objPos =
                    slide.avatarPosition === 'top'
                      ? 'object-top'
                      : slide.avatarPosition === 'bottom'
                        ? 'object-bottom'
                        : 'object-center';

                  const renderPortrait = (sizePx: number, borderWidth = 4) => (
                    <div
                      className="shrink-0 overflow-hidden flex items-center justify-center relative"
                      style={{
                        width: sizePx,
                        height: sizePx,
                        borderRadius: avatarRadius,
                        border: `${borderWidth}px solid ${theme.accentColor}`,
                        backgroundColor: '#12161E',
                        boxShadow: '0 16px 40px rgba(0,0,0,0.65)',
                      }}
                    >
                      {validAvatarUrl ? (
                        <img
                          src={validAvatarUrl}
                          alt={slide.title}
                          referrerPolicy="no-referrer"
                          onError={() => setAvatarFailed(true)}
                          className={`w-full h-full object-cover ${objPos}`}
                        />
                      ) : (
                        <span
                          className="font-serif font-bold select-none"
                          style={{ color: theme.accentColor, fontSize: Math.round(sizePx * 0.36) }}
                        >
                          {getInitials(slide.title)}
                        </span>
                      )}
                    </div>
                  );

                  const renderChurchBadge = (darkText = false) =>
                    showBrand ? (
                      <span
                        className="inline-flex items-center gap-2 font-sans font-bold uppercase tracking-[0.2em] text-[15px] shrink-0"
                        style={{
                          color: darkText ? '#0B0D11' : theme.textColor,
                          opacity: darkText ? 0.8 : 0.72,
                        }}
                      >
                        {validLogoUrl && (
                          <img
                            src={validLogoUrl}
                            alt=""
                            referrerPolicy="no-referrer"
                            onError={() => setLogoFailed(true)}
                            className="w-[22px] h-[22px] object-contain"
                          />
                        )}
                        {brandTag}
                      </span>
                    ) : null;

                  const wrapJustify = isCenter
                    ? 'justify-center'
                    : isRight
                      ? 'justify-end'
                      : 'justify-start';
                  const rowDir = isRight ? 'flex-row-reverse' : 'flex-row';
                  const textAlignCss = isRight ? 'right' : 'left';

                  if (pStyle === 'minimal-nameplate') {
                    return (
                      <div
                        className={`w-full h-full flex items-end ${wrapJustify}`}
                        style={{
                          background: `linear-gradient(to top, ${hexToRgba(theme.panelColor, 0.92)} 0%, ${hexToRgba(theme.panelColor, 0.62)} 24%, rgba(7,9,13,0) 46%)`,
                          paddingLeft: 96,
                          paddingRight: 96,
                          paddingBottom: bottomPad,
                        }}
                      >
                        <div className={`flex ${rowDir} items-center gap-7 max-w-[1520px]`}>
                          {renderPortrait(148, 3)}
                          <div className="space-y-2 min-w-0" style={{ textAlign: textAlignCss }}>
                            <div
                              className={`flex items-center gap-3.5 ${isRight ? 'justify-end' : 'justify-start'}`}
                            >
                              {slide.body && (
                                <span
                                  className="font-sans font-bold uppercase tracking-[0.16em] text-[22px]"
                                  style={{ color: theme.accentColor, textShadow: strongShadow }}
                                >
                                  {slide.body}
                                </span>
                              )}
                              {slide.body && showBrand && (
                                <span className="text-white/40 text-[20px]" aria-hidden="true">·</span>
                              )}
                              {renderChurchBadge(false)}
                            </div>
                            <div
                              className={`${fontClass} font-bold leading-none`}
                              style={{ color: theme.textColor, fontSize: 58, textShadow: strongShadow }}
                            >
                              {slide.title}
                            </div>
                            <div
                              className={`h-[3px] w-[140px] ${isRight ? 'ml-auto' : ''}`}
                              style={{ backgroundColor: theme.accentColor }}
                            />
                            {(slide.sermonHeading || slide.subtitle) && (
                              <div
                                className="font-sans text-[28px] font-medium pt-0.5 leading-snug"
                                style={{ color: theme.textColor, textShadow: strongShadow }}
                              >
                                {slide.sermonHeading}
                                {slide.sermonHeading && slide.subtitle && (
                                  <span className="mx-3 opacity-50" aria-hidden="true">·</span>
                                )}
                                {slide.subtitle && (
                                  <span className="font-mono text-[22px]" style={{ color: theme.accentColor }}>
                                    {slide.subtitle}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  }

                  if (pStyle === 'glass-ribbon') {
                    return (
                      <div
                        className={`w-full h-full flex items-end ${wrapJustify} px-[88px]`}
                        style={{ paddingBottom: bottomPad }}
                      >
                        <div
                          className="overflow-hidden max-w-[1560px] min-w-[780px]"
                          style={{
                            backgroundColor: hexToRgba(theme.panelColor, Math.max(0.74, theme.panelOpacity)),
                            border: '1px solid rgba(255,255,255,0.18)',
                            borderRadius: Math.max(16, theme.borderRadius * 1.5),
                            backdropFilter: `blur(${Math.max(18, theme.backdropBlur)}px)`,
                            boxShadow: '0 28px 72px rgba(0,0,0,0.62)',
                          }}
                        >
                          <div
                            className="h-[3px] w-full"
                            style={{
                              background: `linear-gradient(90deg, ${theme.accentColor} 0%, ${hexToRgba(theme.accentColor, 0.35)} 100%)`,
                            }}
                          />
                          <div className={`flex ${rowDir} items-center gap-7 px-[38px] py-[26px]`}>
                            {renderPortrait(142, 3)}
                            <div className="flex-1 min-w-0 space-y-1.5" style={{ textAlign: textAlignCss }}>
                              <div
                                className={`flex items-center gap-3 ${isRight ? 'justify-end' : 'justify-start'}`}
                              >
                                {slide.body && (
                                  <span
                                    className="font-sans font-bold uppercase tracking-[0.15em] text-[20px]"
                                    style={{ color: theme.accentColor }}
                                  >
                                    {slide.body}
                                  </span>
                                )}
                                {slide.body && showBrand && (
                                  <span className="text-white/30" aria-hidden="true">·</span>
                                )}
                                {renderChurchBadge(false)}
                              </div>
                              <div
                                className={`${fontClass} font-bold leading-[1.08]`}
                                style={{ color: theme.textColor, fontSize: 54, textShadow: shadowCss }}
                              >
                                {slide.title}
                              </div>
                            </div>
                          </div>
                          {(slide.sermonHeading || slide.subtitle) && (
                            <div
                              className={`px-[38px] py-[16px] border-t border-white/12 flex ${rowDir} items-center justify-between gap-6`}
                              style={{ backgroundColor: 'rgba(0,0,0,0.34)' }}
                            >
                              <div className={`flex ${rowDir} items-center gap-3 min-w-0`}>
                                <span
                                  className="font-mono font-bold uppercase tracking-[0.16em] text-[15px] shrink-0"
                                  style={{ color: theme.accentColor }}
                                >
                                  SERMON
                                </span>
                                <span className="text-white/30 text-[18px]" aria-hidden="true">·</span>
                                <span
                                  className="font-sans font-medium text-[26px] truncate"
                                  style={{ color: theme.textColor }}
                                >
                                  {slide.sermonHeading || slide.subtitle}
                                </span>
                              </div>
                              {slide.sermonHeading && slide.subtitle && (
                                <span
                                  className="font-mono font-semibold text-[20px] shrink-0"
                                  style={{ color: theme.accentColor }}
                                >
                                  {slide.subtitle}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  }

                  if (pStyle === 'editorial-gold') {
                    return (
                      <div
                        className={`w-full h-full flex items-end ${wrapJustify} px-[88px]`}
                        style={{ paddingBottom: bottomPad }}
                      >
                        <div
                          className={`flex ${rowDir} items-stretch max-w-[1580px] min-w-[780px] overflow-hidden`}
                          style={{
                            borderRadius: Math.max(10, theme.borderRadius * 1.1),
                            boxShadow: '0 26px 68px rgba(0,0,0,0.68)',
                            border: '1px solid rgba(255,255,255,0.14)',
                          }}
                        >
                          <div
                            className="p-5 flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: hexToRgba(theme.panelColor, 0.96),
                              borderRight: isRight ? undefined : `4px solid ${theme.accentColor}`,
                              borderLeft: isRight ? `4px solid ${theme.accentColor}` : undefined,
                            }}
                          >
                            {renderPortrait(152, 2)}
                          </div>
                          <div className="flex flex-col justify-between flex-1 min-w-0">
                            <div
                              className="px-[40px] py-[24px] space-y-1.5 flex-1 flex flex-col justify-center"
                              style={{
                                backgroundColor: hexToRgba(theme.panelColor, Math.max(0.88, theme.panelOpacity)),
                                backdropFilter: `blur(${Math.max(12, theme.backdropBlur)}px)`,
                                textAlign: textAlignCss,
                              }}
                            >
                              <div className={`flex items-center justify-between gap-6 ${isRight ? 'flex-row-reverse' : ''}`}>
                                <span
                                  className="font-sans font-bold uppercase tracking-[0.16em] text-[20px]"
                                  style={{ color: theme.accentColor }}
                                >
                                  {slide.body || 'MINISTER'}
                                </span>
                                {renderChurchBadge(false)}
                              </div>
                              <div
                                className={`${fontClass} font-bold leading-tight`}
                                style={{ color: theme.textColor, fontSize: 54, textShadow: shadowCss }}
                              >
                                {slide.title}
                              </div>
                            </div>
                            {(slide.sermonHeading || slide.subtitle) && (
                              <div
                                className={`px-[40px] py-[14px] flex ${rowDir} items-center justify-between gap-6`}
                                style={{
                                  backgroundColor: theme.accentColor,
                                  color: '#0B0D11',
                                }}
                              >
                                <span className="font-sans font-extrabold text-[25px] tracking-tight truncate">
                                  {slide.sermonHeading || slide.subtitle}
                                </span>
                                {slide.sermonHeading && slide.subtitle && (
                                  <span className="font-mono font-bold text-[19px] opacity-85 shrink-0">
                                    {slide.subtitle}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  }

                  // Default: 'broadcast-plate' — Classic TV Network Preacher Lower Third
                  return (
                    <div
                      className={`w-full h-full flex items-end ${wrapJustify} px-[84px]`}
                      style={{ paddingBottom: bottomPad }}
                    >
                      <div className={`flex ${rowDir} items-center max-w-[1620px] min-w-[820px]`}>
                        {/* Overlapping Portrait Frame */}
                        <div className={`relative z-10 ${isRight ? '-ml-9' : '-mr-9'}`}>
                          {renderPortrait(178, 5)}
                        </div>

                        {/* Stacked Title Tab + Nameplate + Sermon Strip */}
                        <div className="flex-1 min-w-0 flex flex-col">
                          {/* Top Gold Title Tab */}
                          <div
                            className={`flex items-end ${isRight ? 'justify-end pr-[56px]' : 'justify-start pl-[56px]'}`}
                          >
                            <div
                              className="inline-flex items-center gap-3.5 px-[28px] py-[10px]"
                              style={{
                                backgroundColor: theme.accentColor,
                                color: '#0B0D11',
                                borderTopLeftRadius: 8,
                                borderTopRightRadius: 8,
                                boxShadow: '0 -4px 18px rgba(0,0,0,0.35)',
                              }}
                            >
                              <span className="font-sans font-extrabold uppercase tracking-[0.12em] text-[20px] leading-none">
                                {slide.body || 'PREACHER'}
                              </span>
                              {showBrand && (
                                <>
                                  <span className="opacity-40 font-bold" aria-hidden="true">·</span>
                                  {renderChurchBadge(true)}
                                </>
                              )}
                            </div>
                          </div>

                          {/* Main Name + Sermon Plate */}
                          <div
                            className="overflow-hidden"
                            style={{
                              backgroundColor: hexToRgba(theme.panelColor, Math.max(0.9, theme.panelOpacity)),
                              borderTop: `3px solid ${theme.accentColor}`,
                              borderRight: '1px solid rgba(255,255,255,0.14)',
                              borderBottom: '1px solid rgba(255,255,255,0.14)',
                              borderLeft: '1px solid rgba(255,255,255,0.14)',
                              borderRadius: Math.max(10, theme.borderRadius),
                              backdropFilter: `blur(${Math.max(14, theme.backdropBlur)}px)`,
                              boxShadow: '0 24px 64px rgba(0,0,0,0.68)',
                              paddingLeft: isRight ? 40 : 62,
                              paddingRight: isRight ? 62 : 40,
                              paddingTop: 22,
                              paddingBottom: 22,
                              textAlign: textAlignCss,
                            }}
                          >
                            <div
                              className={`${fontClass} font-bold leading-[1.08]`}
                              style={{ color: theme.textColor, fontSize: 56, textShadow: shadowCss }}
                            >
                              {slide.title}
                            </div>

                            {(slide.sermonHeading || slide.subtitle) && (
                              <div
                                className={`mt-2.5 pt-2.5 border-t border-white/12 flex ${rowDir} items-center gap-3.5`}
                              >
                                <span
                                  className="font-mono font-bold uppercase tracking-[0.16em] text-[15px] shrink-0"
                                  style={{ color: theme.accentColor }}
                                >
                                  MESSAGE
                                </span>
                                <span
                                  className="font-sans font-medium text-[27px] leading-tight truncate"
                                  style={{ color: theme.textColor }}
                                >
                                  {slide.sermonHeading || slide.subtitle}
                                </span>
                                {slide.sermonHeading && slide.subtitle && (
                                  <>
                                    <span className="text-white/35 text-[22px]" aria-hidden="true">·</span>
                                    <span
                                      className="font-mono font-semibold text-[21px] shrink-0"
                                      style={{ color: theme.accentColor }}
                                    >
                                      {slide.subtitle}
                                    </span>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                }

                if (ltStyle === 'cinema-scrim') {
                  return (
                    <div
                      className="w-full h-full flex items-end justify-center"
                      style={{
                        background: `linear-gradient(to top, ${hexToRgba(theme.panelColor, Math.max(0.88, theme.panelOpacity))} 0%, ${hexToRgba(theme.panelColor, Math.max(0.68, theme.panelOpacity * 0.82))} 24%, rgba(7,9,13,0) 48%)`,
                        paddingLeft: 120,
                        paddingRight: 120,
                        paddingBottom: bottomPad,
                      }}
                    >
                      <div
                        className={`w-full max-w-[1640px] flex flex-col ${itemsClass} gap-3.5`}
                        style={{ textAlign: theme.textAlign }}
                      >
                        {slide.kind === 'lower-third' ? (
                          <div className="space-y-1.5">
                            <div
                              className={`${fontClass} font-semibold`}
                              style={{ color: theme.textColor, fontSize: Math.min(62, baseFontPx * 1.1), textShadow: strongShadow }}
                            >
                              {slide.title}
                            </div>
                            <div className="font-sans text-[28px] tracking-wide" style={{ color: theme.accentColor, textShadow: strongShadow }}>
                              {slide.body}{slide.subtitle ? ` · ${slide.subtitle}` : ''}
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className={`flex items-center gap-4 ${justifyClass} font-sans`}>
                              <span
                                className="font-bold uppercase tracking-[0.14em] text-[24px]"
                                style={{ color: theme.accentColor, textShadow: strongShadow }}
                              >
                                {slide.title}
                              </span>
                              {theme.showTranslation && slide.subtitle && (
                                <>
                                  <span className="opacity-45 text-white text-[22px]" aria-hidden="true">·</span>
                                  <span className="text-[20px] font-medium tracking-wide opacity-85" style={{ color: theme.textColor, textShadow: strongShadow }}>
                                    {slide.subtitle}
                                  </span>
                                </>
                              )}
                            </div>
                            <div
                              className="h-[2px] w-[140px] opacity-80"
                              style={{ backgroundColor: theme.accentColor }}
                            />
                            <div
                              className={`${fontClass} ${slide.kind === 'quote' && !isSong ? 'italic' : ''}`}
                              style={{
                                color: theme.textColor,
                                fontSize: ltFontPx,
                                lineHeight: Math.min(1.42, theme.lineHeight),
                                letterSpacing: `${theme.letterSpacing}em`,
                                textShadow: strongShadow,
                                textWrap: 'balance',
                              }}
                            >
                              {ltBodyNode}
                            </div>
                            {showDual && (
                              <div
                                className="font-sans text-[24px] opacity-82 leading-snug pt-1"
                                style={{ color: theme.textColor, textShadow: strongShadow }}
                              >
                                <span className="font-mono text-[20px] mr-2.5" style={{ color: theme.accentColor }}>
                                  {slide.secondaryLabel?.split('·')[0]?.trim()}
                                </span>
                                {slide.secondaryBody}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                }

                if (ltStyle === 'minimal-subtitle') {
                  return (
                    <div
                      className="w-full h-full flex items-end justify-center px-[130px]"
                      style={{ paddingBottom: bottomPad }}
                    >
                      <div
                        className={`w-full max-w-[1580px] flex flex-col ${itemsClass} gap-3`}
                        style={{ textAlign: theme.textAlign }}
                      >
                        <div
                          className={`${fontClass} font-medium ${slide.kind === 'quote' && !isSong ? 'italic' : ''}`}
                          style={{
                            color: theme.textColor,
                            fontSize: Math.min(52, ltFontPx + 2),
                            lineHeight: 1.38,
                            letterSpacing: `${theme.letterSpacing}em`,
                            textShadow: strongShadow,
                            textWrap: 'balance',
                          }}
                        >
                          {slide.kind === 'lower-third' ? slide.title : ltBodyNode}
                        </div>
                        {showDual && slide.kind !== 'lower-third' && (
                          <div
                            className="font-sans text-[25px] opacity-88 leading-snug"
                            style={{ color: theme.textColor, textShadow: strongShadow }}
                          >
                            {slide.secondaryBody}
                          </div>
                        )}
                        <div
                          className="inline-flex items-center gap-3 px-6 py-2 font-sans text-[22px] tracking-[0.1em] uppercase font-semibold"
                          style={{
                            backgroundColor: hexToRgba(theme.panelColor, 0.78),
                            borderRadius: Math.max(6, theme.borderRadius * 0.75),
                            border: `1px solid ${hexToRgba(theme.accentColor, 0.45)}`,
                            color: theme.accentColor,
                            backdropFilter: 'blur(10px)',
                            boxShadow: '0 8px 28px rgba(0,0,0,0.55)',
                          }}
                        >
                          <span>{slide.kind === 'lower-third' ? slide.body : slide.title}</span>
                          {theme.showTranslation && subtitleShort && slide.kind !== 'lower-third' && (
                            <>
                              <span className="opacity-45" aria-hidden="true">·</span>
                              <span style={{ color: theme.textColor }} className="font-mono text-[19px] opacity-90">
                                {subtitleShort}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                }

                if (ltStyle === 'floating-glass') {
                  const isStacked = theme.textAlign === 'center' || slide.kind === 'lower-third';
                  return (
                    <div
                      className="w-full h-full flex items-end justify-center px-[88px]"
                      style={{ paddingBottom: bottomPad }}
                    >
                      <div
                        className="w-full max-w-[1744px] overflow-hidden"
                        style={{
                          backgroundColor: hexToRgba(theme.panelColor, Math.max(0.68, theme.panelOpacity)),
                          border: '1px solid rgba(255,255,255,0.16)',
                          borderRadius: Math.max(10, theme.borderRadius * 1.4),
                          backdropFilter: `blur(${Math.max(14, theme.backdropBlur)}px)`,
                          boxShadow: '0 28px 72px rgba(0,0,0,0.56)',
                        }}
                      >
                        <div
                          className="h-[3px] w-full"
                          style={{
                            background: `linear-gradient(90deg, transparent 0%, ${theme.accentColor} 20%, ${theme.accentColor} 80%, transparent 100%)`,
                          }}
                        />
                        {isStacked ? (
                          <div className="px-[56px] py-[32px] space-y-2.5" style={{ textAlign: theme.textAlign }}>
                            {slide.kind === 'lower-third' ? (
                              <>
                                <div className={`${fontClass} font-semibold`} style={{ color: theme.textColor, fontSize: Math.min(60, baseFontPx * 1.08) }}>
                                  {slide.title}
                                </div>
                                <div className="font-sans text-[26px]" style={{ color: theme.accentColor }}>
                                  {slide.body}{slide.subtitle ? ` · ${slide.subtitle}` : ''}
                                </div>
                              </>
                            ) : (
                              <>
                                {renderMetaHeader()}
                                <div
                                  className={`${fontClass} ${slide.kind === 'quote' && !isSong ? 'italic' : ''}`}
                                  style={{
                                    color: theme.textColor,
                                    fontSize: ltFontPx,
                                    lineHeight: Math.min(1.42, theme.lineHeight),
                                    letterSpacing: `${theme.letterSpacing}em`,
                                    textShadow: shadowCss,
                                  }}
                                >
                                  {ltBodyNode}
                                </div>
                                {showDual && (
                                  <div className="font-sans text-[23px] opacity-78 pt-1" style={{ color: theme.textColor }}>
                                    <span className="font-mono text-[19px] mr-2" style={{ color: theme.accentColor }}>
                                      {slide.secondaryLabel?.split('·')[0]?.trim()}
                                    </span>
                                    {slide.secondaryBody}
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-stretch">
                            <div
                              className="w-[330px] shrink-0 px-[38px] py-[30px] flex flex-col justify-center gap-1.5 border-r border-white/12"
                              style={{ backgroundColor: hexToRgba(theme.accentColor, 0.1) }}
                            >
                              <div
                                className="font-sans font-bold uppercase tracking-[0.06em] text-[28px] leading-tight"
                                style={{ color: theme.accentColor }}
                              >
                                {slide.title}
                              </div>
                              {theme.showTranslation && slide.subtitle && (
                                <div className="font-mono text-[18px] opacity-80 truncate" style={{ color: theme.textColor }}>
                                  {subtitleShort || slide.subtitle}
                                </div>
                              )}
                              <div className="font-sans text-[13px] tracking-[0.2em] uppercase opacity-45 mt-1" style={{ color: theme.textColor }}>
                                {brandTag}
                              </div>
                            </div>
                            <div className="flex-1 px-[46px] py-[30px] flex flex-col justify-center gap-2" style={{ textAlign: theme.textAlign }}>
                              <div
                                className={`${fontClass} ${slide.kind === 'quote' && !isSong ? 'italic' : ''}`}
                                style={{
                                  color: theme.textColor,
                                  fontSize: ltFontPx,
                                  lineHeight: Math.min(1.4, theme.lineHeight),
                                  letterSpacing: `${theme.letterSpacing}em`,
                                  textShadow: shadowCss,
                                }}
                              >
                                {ltBodyNode}
                              </div>
                              {showDual && (
                                <div className="font-sans text-[22px] opacity-78 leading-snug" style={{ color: theme.textColor }}>
                                  <span className="font-mono text-[18px] mr-2" style={{ color: theme.accentColor }}>
                                    {slide.secondaryLabel?.split('·')[0]?.trim()}
                                  </span>
                                  {slide.secondaryBody}
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                }

                // Default: 'broadcast-bar' — sharp TV church lower-third with docked accent reference plate
                return (
                  <div
                    className="w-full h-full flex items-end justify-center px-[84px]"
                    style={{ paddingBottom: bottomPad }}
                  >
                    <div className={`w-full max-w-[1752px] flex flex-col ${itemsClass}`}>
                      {/* Docked Reference Header Tab */}
                      {slide.kind !== 'lower-third' && (
                        <div className="w-full flex items-end justify-between">
                          <div
                            className={`inline-flex items-center gap-3.5 px-[32px] py-[12px] font-sans ${
                              theme.textAlign === 'center'
                                ? 'mx-auto'
                                : theme.textAlign === 'right'
                                  ? 'ml-auto'
                                  : ''
                            }`}
                            style={{
                              backgroundColor: theme.accentColor,
                              color: '#0B0D11',
                              borderTopLeftRadius: Math.max(6, theme.borderRadius * 0.7),
                              borderTopRightRadius: Math.max(6, theme.borderRadius * 0.7),
                              boxShadow: '0 -4px 24px rgba(0,0,0,0.3)',
                            }}
                          >
                            <span className="font-extrabold uppercase tracking-[0.09em] text-[25px] leading-none">
                              {slide.title}
                            </span>
                            {theme.showTranslation && subtitleShort && (
                              <>
                                <span className="opacity-45 font-bold" aria-hidden="true">·</span>
                                <span className="font-mono font-bold text-[20px] leading-none opacity-85">
                                  {subtitleShort}
                                </span>
                              </>
                            )}
                          </div>
                          {theme.textAlign === 'left' && (
                            <span
                              className="font-sans font-semibold tracking-[0.22em] text-[15px] uppercase px-4 pb-2 opacity-75"
                              style={{ color: theme.textColor, textShadow: strongShadow }}
                            >
                              {brandTag}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Main Scripture Bar */}
                      <div
                        className="w-full px-[48px] py-[30px] space-y-2.5"
                        style={{
                          backgroundColor: hexToRgba(theme.panelColor, Math.max(0.84, theme.panelOpacity)),
                          borderTop: `3px solid ${theme.accentColor}`,
                          borderLeft: '1px solid rgba(255,255,255,0.12)',
                          borderRight: '1px solid rgba(255,255,255,0.12)',
                          borderBottom: '1px solid rgba(255,255,255,0.12)',
                          borderBottomLeftRadius: Math.max(6, theme.borderRadius),
                          borderBottomRightRadius: Math.max(6, theme.borderRadius),
                          borderTopRightRadius:
                            slide.kind === 'lower-third' || theme.textAlign === 'left'
                              ? Math.max(6, theme.borderRadius)
                              : 0,
                          borderTopLeftRadius:
                            slide.kind === 'lower-third' || theme.textAlign === 'right'
                              ? Math.max(6, theme.borderRadius)
                              : 0,
                          backdropFilter: `blur(${Math.max(12, theme.backdropBlur)}px)`,
                          textAlign: theme.textAlign,
                          boxShadow: '0 24px 64px rgba(0,0,0,0.62)',
                        }}
                      >
                        {slide.kind === 'lower-third' ? (
                          <div className="flex items-center justify-between gap-8">
                            <div className="space-y-1">
                              <div
                                className={`${fontClass} font-bold`}
                                style={{ color: theme.textColor, fontSize: Math.min(60, baseFontPx * 1.12) }}
                              >
                                {slide.title}
                              </div>
                              <div className="font-sans text-[27px] font-medium" style={{ color: theme.accentColor }}>
                                {slide.body}{slide.subtitle ? ` · ${slide.subtitle}` : ''}
                              </div>
                            </div>
                            <span className="font-sans font-semibold tracking-[0.22em] text-[18px] uppercase opacity-55 shrink-0" style={{ color: theme.textColor }}>
                              {brandTag}
                            </span>
                          </div>
                        ) : (
                          <>
                            <div
                              className={`${fontClass} ${slide.kind === 'quote' && !isSong ? 'italic' : ''}`}
                              style={{
                                color: theme.textColor,
                                fontSize: ltFontPx,
                                lineHeight: Math.min(1.4, theme.lineHeight),
                                letterSpacing: `${theme.letterSpacing}em`,
                                textShadow: shadowCss,
                              }}
                            >
                              {ltBodyNode}
                            </div>
                            {showDual && (
                              <div
                                className="font-sans text-[23px] opacity-80 leading-snug pt-2 border-t border-white/10"
                                style={{ color: theme.textColor }}
                              >
                                <span className="font-mono text-[19px] mr-2.5" style={{ color: theme.accentColor }}>
                                  {slide.secondaryLabel?.split('·')[0]?.trim()}
                                </span>
                                {slide.secondaryBody}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* 3. UPPER RIBBON */}
              {theme.layout === 'upper-ribbon' && (
                <div className="w-full h-full flex items-start justify-center px-[96px] pt-[64px]">
                  <div
                    className="w-full max-w-[1728px] px-[52px] py-[32px] space-y-2.5"
                    style={{
                      backgroundColor: hexToRgba(theme.panelColor, Math.max(0.72, theme.panelOpacity)),
                      border: '1px solid rgba(255,255,255,0.16)',
                      borderRadius: theme.borderRadius * 1.25,
                      backdropFilter: `blur(${Math.max(10, theme.backdropBlur)}px)`,
                      textAlign: theme.textAlign,
                      boxShadow: '0 24px 64px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.18)',
                    }}
                  >
                    {renderMetaHeader()}
                    <div
                      className={fontClass}
                      style={{
                        color: theme.textColor,
                        fontSize: Math.min(48, Math.max(30, baseFontPx * 0.78)),
                        lineHeight: 1.38,
                        letterSpacing: `${theme.letterSpacing}em`,
                      }}
                    >
                      {renderBodyText(slide.body, slide.verseNumber)}
                    </div>
                  </div>
                </div>
              )}

              {/* 4. SIDE PILLAR CARD (keeps speaker visible on left) */}
              {theme.layout === 'side-card' && (
                <div className="w-full h-full flex items-center justify-end p-[84px]">
                  <div
                    className="w-[740px] max-h-[880px] px-[56px] py-[52px] flex flex-col justify-center space-y-6"
                    style={{
                      backgroundColor: hexToRgba(theme.panelColor, Math.max(0.72, theme.panelOpacity)),
                      border: '1px solid rgba(255,255,255,0.14)',
                      borderRadius: theme.borderRadius * 1.4,
                      backdropFilter: `blur(${Math.max(10, theme.backdropBlur)}px)`,
                      textAlign: 'left',
                      boxShadow: '0 24px 72px rgba(0,0,0,0.52)',
                    }}
                  >
                    <div
                      className="font-sans font-semibold text-[28px] tracking-wide"
                      style={{ color: theme.accentColor }}
                    >
                      {slide.title}
                    </div>
                    <div
                      className={fontClass}
                      style={{
                        color: theme.textColor,
                        fontSize: Math.min(54, Math.max(32, baseFontPx * 0.85)),
                        lineHeight: theme.lineHeight,
                        letterSpacing: `${theme.letterSpacing}em`,
                        textShadow: shadowCss,
                      }}
                    >
                      {renderBodyText(slide.body, slide.verseNumber)}
                    </div>
                    {theme.showTranslation && slide.subtitle && (
                      <div
                        className="font-sans text-[22px] opacity-70 pt-3 border-t border-white/12"
                        style={{ color: theme.textColor }}
                      >
                        {slide.subtitle}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 5. SPLIT DUAL-TRANSLATION COMPARISON */}
              {theme.layout === 'dual-split' && (
                <div className="w-full h-full flex flex-col justify-center px-[110px] py-[100px] space-y-8">
                  <div
                    className="font-sans font-semibold text-[36px] text-center tracking-wide"
                    style={{ color: theme.accentColor, textShadow: shadowCss }}
                  >
                    {slide.title}
                  </div>
                  <div className="grid grid-cols-2 gap-10 items-stretch">
                    <div
                      className="p-[52px] flex flex-col justify-between space-y-6"
                      style={{
                        backgroundColor: hexToRgba(theme.panelColor, Math.max(0.64, theme.panelOpacity)),
                        border: '1px solid rgba(255,255,255,0.16)',
                        borderRadius: theme.borderRadius * 1.35,
                        backdropFilter: `blur(${Math.max(10, theme.backdropBlur)}px)`,
                        boxShadow: '0 26px 68px rgba(0,0,0,0.48), inset 0 1px 0 rgba(255,255,255,0.16)',
                      }}
                    >
                      <div
                        className={fontClass}
                        style={{
                          color: theme.textColor,
                          fontSize: Math.min(52, Math.max(32, baseFontPx * 0.88)),
                          lineHeight: theme.lineHeight,
                          textShadow: shadowCss,
                        }}
                      >
                        {renderBodyText(slide.body, slide.verseNumber)}
                      </div>
                      <div className="font-mono text-[22px] opacity-80" style={{ color: theme.accentColor }}>
                        {slide.translationCode || slide.subtitle || 'Primary Translation'}
                      </div>
                    </div>

                    <div
                      className="p-[52px] flex flex-col justify-between space-y-6"
                      style={{
                        backgroundColor: hexToRgba(theme.panelColor, Math.max(0.64, theme.panelOpacity)),
                        border: '1px solid rgba(255,255,255,0.16)',
                        borderRadius: theme.borderRadius * 1.35,
                        backdropFilter: `blur(${Math.max(10, theme.backdropBlur)}px)`,
                        boxShadow: '0 26px 68px rgba(0,0,0,0.48), inset 0 1px 0 rgba(255,255,255,0.16)',
                      }}
                    >
                      <div
                        className={fontClass}
                        style={{
                          color: theme.textColor,
                          fontSize: Math.min(52, Math.max(32, baseFontPx * 0.88)),
                          lineHeight: theme.lineHeight,
                          textShadow: shadowCss,
                        }}
                      >
                        {slide.secondaryBody
                          ? renderBodyText(slide.secondaryBody, slide.verseNumber)
                          : renderBodyText(slide.body, slide.verseNumber)}
                      </div>
                      <div className="font-mono text-[22px] opacity-75" style={{ color: theme.accentColor }}>
                        {slide.secondaryLabel || 'Select Secondary Translation in Scripture Deck'}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
        </div>

        {/* Optional Persistent Live Broadcast Corner Logo Bug */}
        {!foregroundOnly && showLogoBug && validLogoUrl && !isBlackout && !isHoldLogo && (() => {
          const bugSize = Math.min(180, Math.max(44, logoBugSize));
          const bugOpacity = Math.min(1, Math.max(0.18, logoBugOpacity));
          const posStyle: Record<string, number> =
            logoBugPosition === 'top-left'
              ? { top: 44, left: 64 }
              : logoBugPosition === 'bottom-left'
                ? { bottom: 44, left: 64 }
                : logoBugPosition === 'bottom-right'
                  ? { bottom: 44, right: 64 }
                  : { top: 44, right: 64 };
          return (
            <div
              className="pointer-events-none absolute z-20 flex items-center justify-center"
              style={{ ...posStyle, opacity: bugOpacity }}
            >
              <img
                src={validLogoUrl}
                alt={churchName || 'Church logo'}
                referrerPolicy="no-referrer"
                onError={() => setLogoFailed(true)}
                className="object-contain"
                style={{
                  maxWidth: bugSize * 1.8,
                  maxHeight: bugSize,
                  filter: 'drop-shadow(0 4px 16px rgba(0,0,0,0.65))',
                }}
              />
            </div>
          );
        })()}

        {/* Optional Broadcast Title-Safe / Action-Safe Guides (Studio monitor only) */}
        {!foregroundOnly && isPreviewMonitor && showSafeGuides && (
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute inset-[5%] border border-dashed border-white/25" />
            <div className="absolute inset-[10%] border border-dashed border-[#D99B26]/40" />
          </div>
        )}
      </div>
    </div>
  );
}
