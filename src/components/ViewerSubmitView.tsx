import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, Send } from 'lucide-react';
import type { SocialPlatform } from '../types';
import { BroadcastRelayClient } from '../lib/broadcastRelay';

interface ViewerSubmitViewProps {
  roomCode: string;
  onExitInline?: () => void;
}

export function ViewerSubmitView({ roomCode, onExitInline }: ViewerSubmitViewProps) {
  const [author, setAuthor] = useState('');
  const [handle, setHandle] = useState('');
  const [platform, setPlatform] = useState<SocialPlatform>('prayer');
  const [message, setMessage] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [connected, setConnected] = useState(false);

  const relayRef = useRef<BroadcastRelayClient | null>(null);

  useEffect(() => {
    const client = new BroadcastRelayClient('viewer', roomCode, '', {
      onStatus: (st) => setConnected(st === 'connected'),
      onViewerAck: (ok, text) => {
        setFeedback({ ok, text });
        if (ok) setMessage('');
      },
    });
    relayRef.current = client;
    return () => client.close();
  }, [roomCode]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!author.trim() || !message.trim()) return;
    setFeedback(null);
    relayRef.current?.submitViewerMessage(author.trim(), handle.trim(), message.trim(), platform);
  };

  return (
    <div className="min-h-screen bg-[#0B0D11] text-[#F2F4F8] flex items-center justify-center p-5">
      <div className="w-full max-w-md bg-[#13161C] border border-white/10 rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-serif text-2xl font-semibold text-white">Live Prayer &amp; Greeting</h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Room {roomCode} · {connected ? 'Connected to Media Desk' : 'Connecting...'}
            </p>
          </div>
          {onExitInline && (
            <button
              type="button"
              onClick={onExitInline}
              className="p-2 text-slate-400 hover:text-white cursor-pointer"
              aria-label="Back to studio"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-1.5 bg-[#0E1116] p-1 rounded-lg border border-white/8">
            <button
              type="button"
              onClick={() => setPlatform('prayer')}
              className={`py-2 rounded-md text-xs font-medium cursor-pointer ${
                platform === 'prayer' ? 'bg-[#262C38] text-white' : 'text-slate-400'
              }`}
            >
              Prayer Request
            </button>
            <button
              type="button"
              onClick={() => setPlatform('congregation')}
              className={`py-2 rounded-md text-xs font-medium cursor-pointer ${
                platform === 'congregation' ? 'bg-[#262C38] text-white' : 'text-slate-400'
              }`}
            >
              Stream Greeting
            </button>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Your Name</label>
            <input
              type="text"
              required
              maxLength={80}
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="First name or family name"
              className="w-full bg-[#0E1116] border border-white/10 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#D99B26]"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">City or Handle (optional)</label>
            <input
              type="text"
              maxLength={80}
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="e.g. Watching from London"
              className="w-full bg-[#0E1116] border border-white/10 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#D99B26]"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Message</label>
            <textarea
              rows={4}
              required
              maxLength={600}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Share your prayer request or encouragement..."
              className="w-full bg-[#0E1116] border border-white/10 rounded-lg px-3 py-2.5 text-sm text-white leading-relaxed focus:outline-none focus:border-[#D99B26]"
            />
          </div>

          {feedback && (
            <div
              className={`flex items-center gap-2 text-xs px-3 py-2.5 rounded-lg border ${
                feedback.ok
                  ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300'
                  : 'bg-amber-950/40 border-amber-500/30 text-amber-300'
              }`}
            >
              {feedback.ok && <CheckCircle2 className="w-4 h-4 shrink-0" />}
              <span>{feedback.text}</span>
            </div>
          )}

          <button
            type="submit"
            className="w-full py-3 rounded-lg bg-[#D99B26] text-[#0B0D11] text-sm font-semibold hover:bg-[#EAB308] inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            Send to Sanctuary Desk
          </button>
        </form>

        <p className="text-[11px] text-slate-500 text-center">
          All messages are reviewed by the church media team before appearing on the livestream overlay.
        </p>
      </div>
    </div>
  );
}
