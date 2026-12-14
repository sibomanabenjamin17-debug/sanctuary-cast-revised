import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, BringToFront, RotateCcw } from 'lucide-react';
import type { LiveLayerKey, LiveLayerTransform, OverlayLayout } from '../types';
import { clampLayerTransform, computeAnchorOffset } from './LayeredOverlayStage';

interface LayerPositionControlsProps {
  layer: LiveLayerKey;
  layout: OverlayLayout;
  transform?: LiveLayerTransform;
  hasAnyCustom?: boolean;
  compact?: boolean;
  onChange: (next: LiveLayerTransform) => void;
  onBringToFront?: () => void;
  onResetLayer: () => void;
  onResetAll?: () => void;
}

const LAYER_NAMES: Record<LiveLayerKey, string> = {
  scripture: 'Scripture',
  songs: 'Songs',
  preacher: 'Preacher L3',
  other: 'Social / Cue',
};

const ANCHOR_ROWS: Array<'top' | 'middle' | 'bottom'> = ['top', 'middle', 'bottom'];
const ANCHOR_COLS: Array<'left' | 'center' | 'right'> = ['left', 'center', 'right'];

export function LayerPositionControls({
  layer,
  layout,
  transform,
  hasAnyCustom = false,
  compact = false,
  onChange,
  onBringToFront,
  onResetLayer,
  onResetAll,
}: LayerPositionControlsProps) {
  const cur = clampLayerTransform(transform ?? { x: 0, y: 0, scale: 1 });
  const isModified = Boolean(transform && (cur.x !== 0 || cur.y !== 0 || cur.scale !== 1));

  const nudge = (dx: number, dy: number) => {
    onChange(clampLayerTransform({ ...cur, x: cur.x + dx, y: cur.y + dy }));
  };

  const applyAnchor = (col: 'left' | 'center' | 'right', row: 'top' | 'middle' | 'bottom') => {
    const pos = computeAnchorOffset(layout, col, row, cur.scale);
    onChange(clampLayerTransform({ ...cur, x: pos.x, y: pos.y }));
  };

  if (compact) {
    return (
      <div className="rounded border border-[#D99B26]/35 bg-[#12161E] px-2 py-1.5 space-y-1.5 text-[10px]">
        <div className="flex items-center justify-between gap-1">
          <span className="font-semibold text-[#E4B352] truncate">
            Move: {LAYER_NAMES[layer]}
          </span>
          <div className="flex items-center gap-1 shrink-0 font-mono tabular-nums text-slate-400">
            <span>
              {cur.x},{cur.y}
            </span>
            <span aria-hidden="true">·</span>
            <span>{Math.round(cur.scale * 100)}%</span>
            <button
              type="button"
              onClick={onResetLayer}
              title={`Reset ${LAYER_NAMES[layer]} position`}
              className="ml-0.5 px-1 py-0.5 rounded border border-white/12 text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              Reset
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-1.5">
          {/* 9-point snap grid */}
          <div className="grid grid-cols-3 gap-0.5 p-0.5 rounded bg-[#0B0D11] border border-white/10 shrink-0">
            {ANCHOR_ROWS.map((row) =>
              ANCHOR_COLS.map((col) => (
                <button
                  key={`${row}-${col}`}
                  type="button"
                  onClick={() => applyAnchor(col, row)}
                  title={`Snap ${row}-${col}`}
                  aria-label={`Snap ${LAYER_NAMES[layer]} ${row} ${col}`}
                  className="w-3.5 h-3 rounded-[2px] bg-white/10 hover:bg-[#D99B26] transition-colors cursor-pointer"
                />
              )),
            )}
          </div>

          {/* Nudge buttons */}
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => nudge(-24, 0)}
              className="p-1 rounded bg-[#0B0D11] border border-white/10 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Nudge left"
            >
              <ArrowLeft className="w-2.5 h-2.5" />
            </button>
            <button
              type="button"
              onClick={() => nudge(0, -24)}
              className="p-1 rounded bg-[#0B0D11] border border-white/10 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Nudge up"
            >
              <ArrowUp className="w-2.5 h-2.5" />
            </button>
            <button
              type="button"
              onClick={() => nudge(0, 24)}
              className="p-1 rounded bg-[#0B0D11] border border-white/10 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Nudge down"
            >
              <ArrowDown className="w-2.5 h-2.5" />
            </button>
            <button
              type="button"
              onClick={() => nudge(24, 0)}
              className="p-1 rounded bg-[#0B0D11] border border-white/10 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Nudge right"
            >
              <ArrowRight className="w-2.5 h-2.5" />
            </button>
          </div>

          {/* Scale slider */}
          <input
            type="range"
            min={45}
            max={145}
            step={1}
            value={Math.round(cur.scale * 100)}
            onChange={(e) =>
              onChange(clampLayerTransform({ ...cur, scale: Number(e.target.value) / 100 }))
            }
            aria-label={`Scale ${LAYER_NAMES[layer]}`}
            className="flex-1 min-w-[44px] accent-[#D99B26] cursor-pointer"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 rounded-lg bg-[#13161C] border border-[#D99B26]/35 text-xs">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="font-semibold text-[#E4B352] whitespace-nowrap">
          {LAYER_NAMES[layer]}
        </span>
        <span className="text-slate-600" aria-hidden="true">·</span>
        <span className="font-mono tabular-nums text-[11px] text-slate-300 whitespace-nowrap">
          X {cur.x >= 0 ? `+${cur.x}` : cur.x} · Y {cur.y >= 0 ? `+${cur.y}` : cur.y}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {/* 9-point quick anchor snap */}
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-slate-400">Snap</span>
          <div className="grid grid-cols-3 gap-0.5 p-1 rounded bg-[#0B0D11] border border-white/10">
            {ANCHOR_ROWS.map((row) =>
              ANCHOR_COLS.map((col) => (
                <button
                  key={`${row}-${col}`}
                  type="button"
                  onClick={() => applyAnchor(col, row)}
                  title={`Snap to ${row} ${col}`}
                  aria-label={`Snap ${LAYER_NAMES[layer]} to ${row} ${col}`}
                  className="w-3.5 h-2.5 rounded-[2px] bg-white/14 hover:bg-[#D99B26] transition-colors cursor-pointer"
                />
              )),
            )}
          </div>
        </div>

        {/* Fine X/Y nudge */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => nudge(-20, 0)}
            title="Move left 20px"
            aria-label="Move layer left"
            className="p-1.5 rounded bg-[#0B0D11] border border-white/10 text-slate-300 hover:text-white hover:border-white/25 cursor-pointer"
          >
            <ArrowLeft className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => nudge(0, -20)}
            title="Move up 20px"
            aria-label="Move layer up"
            className="p-1.5 rounded bg-[#0B0D11] border border-white/10 text-slate-300 hover:text-white hover:border-white/25 cursor-pointer"
          >
            <ArrowUp className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => nudge(0, 20)}
            title="Move down 20px"
            aria-label="Move layer down"
            className="p-1.5 rounded bg-[#0B0D11] border border-white/10 text-slate-300 hover:text-white hover:border-white/25 cursor-pointer"
          >
            <ArrowDown className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => nudge(20, 0)}
            title="Move right 20px"
            aria-label="Move layer right"
            className="p-1.5 rounded bg-[#0B0D11] border border-white/10 text-slate-300 hover:text-white hover:border-white/25 cursor-pointer"
          >
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        {/* Scale control */}
        <label className="flex items-center gap-2">
          <span className="text-[11px] text-slate-400">Size</span>
          <input
            type="range"
            min={45}
            max={145}
            step={1}
            value={Math.round(cur.scale * 100)}
            onChange={(e) =>
              onChange(clampLayerTransform({ ...cur, scale: Number(e.target.value) / 100 }))
            }
            className="w-24 accent-[#D99B26] cursor-pointer"
          />
          <span className="font-mono tabular-nums text-[11px] text-white w-9 text-right">
            {Math.round(cur.scale * 100)}%
          </span>
        </label>

        {/* Actions */}
        <div className="flex items-center gap-1.5">
          {onBringToFront && (
            <button
              type="button"
              onClick={onBringToFront}
              title="Bring this layer above other live layers"
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-white/12 bg-[#0B0D11] hover:bg-white/10 text-slate-200 text-[11px] font-medium cursor-pointer whitespace-nowrap"
            >
              <BringToFront className="w-3 h-3 text-[#D99B26]" />
              Front
            </button>
          )}
          <button
            type="button"
            disabled={!isModified}
            onClick={onResetLayer}
            title={`Reset ${LAYER_NAMES[layer]} to default placement`}
            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-white/12 bg-[#0B0D11] hover:bg-white/10 disabled:opacity-40 text-slate-200 text-[11px] font-medium cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
          {onResetAll && hasAnyCustom && (
            <button
              type="button"
              onClick={onResetAll}
              className="px-2 py-1 rounded border border-white/12 bg-[#0B0D11] hover:bg-white/10 text-slate-400 hover:text-white text-[11px] cursor-pointer whitespace-nowrap"
            >
              Reset All
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
