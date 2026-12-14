import React, { useState } from 'react';
import { Clock, Pause, Play, Plus, Repeat, Trash2, Zap } from 'lucide-react';
import {
  LIMITS,
  makeSafeId,
  type AutomationActionType,
  type AutomationRule,
  type AutomationTriggerType,
  type CameraSource,
} from '../types';

interface AutomationDeckProps {
  rules: AutomationRule[];
  cameras: CameraSource[];
  autoClearSec: number;
  autoClearRemaining: number | null;
  loopEnabled: boolean;
  loopIntervalSec: number;
  queueLength: number;
  onChangeAutoClearSec: (sec: number) => void;
  onToggleLoop: (enabled: boolean) => void;
  onChangeLoopInterval: (sec: number) => void;
  onSaveRule: (rule: AutomationRule, isNew: boolean) => Promise<void>;
  onToggleRule: (ruleId: string, enabled: boolean) => Promise<void>;
  onDeleteRule: (ruleId: string) => Promise<void>;
  onShowToast: (msg: string) => void;
}

const TRIGGER_LABELS: Record<AutomationTriggerType, string> = {
  'scene-change': 'When camera/scene activates',
  'verse-live': 'When scripture goes live',
  'auto-clear': 'After overlay is live',
  'loop-cues': 'Pre-service cue cycle',
};

const ACTION_LABELS: Record<AutomationActionType, string> = {
  'set-layout': 'Switch overlay layout',
  'clear-overlay': 'Clear live text',
  'obs-source-show': 'Show OBS source',
  'obs-source-hide': 'Hide OBS source',
  'obs-scene-switch': 'Switch OBS scene',
  'advance-cue': 'Advance next cue',
};

export function AutomationDeck({
  rules,
  cameras,
  autoClearSec,
  autoClearRemaining,
  loopEnabled,
  loopIntervalSec,
  queueLength,
  onChangeAutoClearSec,
  onToggleLoop,
  onChangeLoopInterval,
  onSaveRule,
  onToggleRule,
  onDeleteRule,
  onShowToast,
}: AutomationDeckProps) {
  const [name, setName] = useState('');
  const [triggerType, setTriggerType] = useState<AutomationTriggerType>('scene-change');
  const [triggerValue, setTriggerValue] = useState('cam-2');
  const [actionType, setActionType] = useState<AutomationActionType>('set-layout');
  const [actionValue, setActionValue] = useState('lower-third');
  const [delaySeconds, setDelaySeconds] = useState(0);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const label = name.trim() || `${TRIGGER_LABELS[triggerType]} → ${ACTION_LABELS[actionType]}`;
    const rule: AutomationRule = {
      id: makeSafeId('rule'),
      name: label.slice(0, LIMITS.RULE_NAME_MAX),
      triggerType,
      triggerValue: triggerValue.trim().slice(0, LIMITS.RULE_VAL_MAX),
      actionType,
      actionValue: actionValue.trim().slice(0, LIMITS.RULE_VAL_MAX),
      delaySeconds: Math.max(0, Math.min(600, Number(delaySeconds) || 0)),
      enabled: true,
    };
    await onSaveRule(rule, true);
    setName('');
    onShowToast(`Automation rule "${rule.name}" added`);
  };

  return (
    <div className="h-full overflow-y-auto p-5 space-y-6 bg-[#0B0D11]">
      <div>
        <h2 className="text-sm font-semibold text-white">Automated Video &amp; Overlay Engine</h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Automate lower-third fade-outs, pre-service scripture loops, camera-linked layout switching, and OBS source visibility.
        </p>
      </div>

      {/* Live Timers Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#13161C] border border-white/8 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <Clock className="w-4 h-4 text-[#D99B26]" />
              Auto-Hide Live Overlay Timer
            </div>
            {autoClearRemaining !== null && (
              <span className="font-mono text-xs tabular-nums text-[#E4B352]">
                Clearing in {autoClearRemaining}s
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400">
            Automatically clears scripture or social overlays after a set duration so graphics never linger over speakers.
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {[0, 12, 20, 30, 45, 60].map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => onChangeAutoClearSec(sec)}
                className={`px-3 py-1.5 rounded-md text-xs font-mono tabular-nums cursor-pointer transition-colors ${
                  autoClearSec === sec
                    ? 'bg-[#D99B26] text-[#0B0D11] font-semibold'
                    : 'bg-[#0E1116] border border-white/8 text-slate-300 hover:text-white'
                }`}
              >
                {sec === 0 ? 'Manual' : `${sec}s`}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-[#13161C] border border-white/8 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <Repeat className="w-4 h-4 text-[#D99B26]" />
              Pre-Service Auto-Advance Queue Loop
            </div>
            <button
              type="button"
              disabled={queueLength === 0}
              onClick={() => onToggleLoop(!loopEnabled)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer disabled:opacity-40 ${
                loopEnabled
                  ? 'bg-[#DC2626] text-white'
                  : 'bg-[#D99B26] text-[#0B0D11] hover:bg-[#EAB308]'
              }`}
            >
              {loopEnabled ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {loopEnabled ? 'Stop Loop' : 'Start Loop'}
            </button>
          </div>
          <p className="text-xs text-slate-400">
            Rotates through all {queueLength} items in your right-hand Service Queue automatically with animated transitions.
          </p>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-400">Interval</span>
            <input
              type="range"
              min={5}
              max={90}
              step={5}
              value={loopIntervalSec}
              onChange={(e) => onChangeLoopInterval(Number(e.target.value))}
              className="flex-1 accent-[#D99B26]"
            />
            <span className="font-mono text-xs tabular-nums text-white w-12 text-right">
              {loopIntervalSec}s
            </span>
          </div>
        </div>
      </div>

      {/* Add New Rule Form */}
      <form
        onSubmit={(e) => void handleCreate(e)}
        className="bg-[#13161C] border border-white/8 rounded-lg p-4 space-y-3"
      >
        <div className="flex items-center gap-2 text-xs font-semibold text-white">
          <Zap className="w-3.5 h-3.5 text-[#D99B26]" />
          Create Trigger Rule
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <input
            type="text"
            value={name}
            maxLength={LIMITS.RULE_NAME_MAX}
            onChange={(e) => setName(e.target.value)}
            placeholder="Rule name (e.g. Wide Shot → Side Pillar)"
            className="md:col-span-3 bg-[#0E1116] border border-white/10 rounded-md px-2.5 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#D99B26]"
          />
          <select
            value={triggerType}
            onChange={(e) => setTriggerType(e.target.value as AutomationTriggerType)}
            className="md:col-span-2 bg-[#0E1116] border border-white/10 rounded-md px-2 py-2 text-xs text-white"
          >
            {Object.entries(TRIGGER_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          {triggerType === 'scene-change' ? (
            <select
              value={triggerValue}
              onChange={(e) => setTriggerValue(e.target.value)}
              className="md:col-span-2 bg-[#0E1116] border border-white/10 rounded-md px-2 py-2 text-xs text-white"
            >
              {cameras.map((c) => (
                <option key={c.id} value={c.id}>
                  Cam {c.number} · {c.name}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              value={triggerValue}
              onChange={(e) => setTriggerValue(e.target.value)}
              placeholder="any / lower-third"
              className="md:col-span-2 bg-[#0E1116] border border-white/10 rounded-md px-2.5 py-2 text-xs text-white"
            />
          )}
          <select
            value={actionType}
            onChange={(e) => setActionType(e.target.value as AutomationActionType)}
            className="md:col-span-2 bg-[#0E1116] border border-white/10 rounded-md px-2 py-2 text-xs text-white"
          >
            {Object.entries(ACTION_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          {actionType === 'set-layout' ? (
            <select
              value={actionValue}
              onChange={(e) => setActionValue(e.target.value)}
              className="md:col-span-2 bg-[#0E1116] border border-white/10 rounded-md px-2 py-2 text-xs text-white"
            >
              <option value="fullscreen">Full Screen</option>
              <option value="lower-third">Lower Third</option>
              <option value="upper-ribbon">Upper Ribbon</option>
              <option value="side-card">Side Pillar</option>
              <option value="dual-split">Dual Split</option>
            </select>
          ) : (
            <input
              type="text"
              value={actionValue}
              onChange={(e) => setActionValue(e.target.value)}
              placeholder="OBS source/scene name"
              className="md:col-span-2 bg-[#0E1116] border border-white/10 rounded-md px-2.5 py-2 text-xs text-white"
            />
          )}
          <button
            type="submit"
            className="md:col-span-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-md bg-[#D99B26] text-[#0B0D11] text-xs font-semibold hover:bg-[#EAB308] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <label htmlFor="rule-delay">Delay (seconds):</label>
          <input
            id="rule-delay"
            type="number"
            min={0}
            max={600}
            value={delaySeconds}
            onChange={(e) => setDelaySeconds(Number(e.target.value))}
            className="w-20 bg-[#0E1116] border border-white/10 rounded px-2 py-1 font-mono text-xs text-white"
          />
        </div>
      </form>

      {/* Active Rules Table */}
      <div className="bg-[#13161C] border border-white/8 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-white/8 text-xs font-semibold text-white">
          Configured Rules <span className="text-slate-400 font-normal tabular-nums">· {rules.length}</span>
        </div>
        {rules.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">No automation rules configured.</div>
        ) : (
          <div className="divide-y divide-white/6">
            {rules.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-4 px-4 py-3 text-xs">
                <div className="min-w-0">
                  <div className={`font-semibold ${r.enabled ? 'text-white' : 'text-slate-500'}`}>
                    {r.name}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                    <span>{TRIGGER_LABELS[r.triggerType]}</span>
                    {r.triggerValue && <span className="font-mono text-slate-300">({r.triggerValue})</span>}
                    <span aria-hidden="true">→</span>
                    <span>{ACTION_LABELS[r.actionType]}</span>
                    {r.actionValue && <span className="font-mono text-[#E4B352]">{r.actionValue}</span>}
                    {r.delaySeconds > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{r.delaySeconds}s delay</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void onToggleRule(r.id, !r.enabled)}
                    className={`px-3 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                      r.enabled
                        ? 'bg-emerald-600/20 text-emerald-300 hover:bg-emerald-600/30'
                        : 'bg-white/6 text-slate-400 hover:text-white'
                    }`}
                  >
                    {r.enabled ? 'Enabled' : 'Paused'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteRule(r.id)}
                    className="p-1.5 text-slate-500 hover:text-red-400 cursor-pointer"
                    aria-label={`Delete ${r.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
