import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  MessageSquarePlus,
  Play,
  QrCode,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  LIMITS,
  makeSafeId,
  type SlidePayload,
  type SocialItem,
  type SocialPlatform,
  type SocialStatus,
} from '../types';

interface SocialFeedDeckProps {
  items: SocialItem[];
  submitUrl: string;
  activeSlideId: string;
  viewerCount: number;
  onCreateItem: (item: SocialItem) => Promise<void>;
  onUpdateStatus: (id: string, status: SocialStatus) => Promise<void>;
  onToggleStar: (id: string, starred: boolean) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
  onPushToOverlay: (slide: SlidePayload) => void;
  onShowToast: (msg: string) => void;
}

const PLATFORMS: Array<{ id: SocialPlatform; label: string }> = [
  { id: 'youtube', label: 'YouTube Live' },
  { id: 'facebook', label: 'Facebook Live' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'x', label: 'X / Post' },
  { id: 'prayer', label: 'Prayer Wall' },
  { id: 'congregation', label: 'Congregation' },
];

export function SocialFeedDeck({
  items,
  submitUrl,
  activeSlideId,
  viewerCount,
  onCreateItem,
  onUpdateStatus,
  onToggleStar,
  onDeleteItem,
  onPushToOverlay,
  onShowToast,
}: SocialFeedDeckProps) {
  const [filter, setFilter] = useState<'active' | 'pending' | 'approved' | 'starred' | 'shown'>('active');
  const [platform, setPlatform] = useState<SocialPlatform>('youtube');
  const [author, setAuthor] = useState('');
  const [handle, setHandle] = useState('');
  const [message, setMessage] = useState('');
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [showQr, setShowQr] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!showQr) return;
    QRCode.toDataURL(submitUrl, {
      width: 220,
      margin: 2,
      color: { dark: '#0B0D11', light: '#F8F9FA' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [showQr, submitUrl]);

  const filtered = useMemo(() => {
    const sorted = [...items].sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
    return sorted.filter((it) => {
      if (it.status === 'dismissed') return false;
      if (filter === 'pending') return it.status === 'pending';
      if (filter === 'approved') return it.status === 'approved';
      if (filter === 'shown') return it.status === 'shown';
      if (filter === 'starred') return it.starred;
      return true;
    });
  }, [items, filter]);

  const counts = useMemo(() => {
    const active = items.filter((i) => i.status !== 'dismissed');
    return {
      active: active.length,
      pending: active.filter((i) => i.status === 'pending').length,
      approved: active.filter((i) => i.status === 'approved').length,
      starred: active.filter((i) => i.starred).length,
      shown: active.filter((i) => i.status === 'shown').length,
    };
  }, [items]);

  const handleAddSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!author.trim() || !message.trim()) return;
    const item: SocialItem = {
      id: makeSafeId('soc'),
      platform,
      author: author.trim().slice(0, LIMITS.AUTHOR_MAX),
      handle: handle.trim().slice(0, LIMITS.HANDLE_MAX),
      message: message.trim().slice(0, LIMITS.MESSAGE_MAX),
      status: 'approved',
      starred: false,
      createdAtMs: Date.now(),
    };
    await onCreateItem(item);
    setAuthor('');
    setHandle('');
    setMessage('');
    onShowToast('Added social comment to queue');
  };

  const handleBulkImport = async () => {
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 20);
    if (lines.length === 0) return;

    for (const line of lines) {
      const sep = line.indexOf(':');
      const a = sep > 0 && sep < 40 ? line.slice(0, sep).trim() : 'Livestream Viewer';
      const m = sep > 0 && sep < 40 ? line.slice(sep + 1).trim() : line;
      if (!m) continue;
      await onCreateItem({
        id: makeSafeId('soc'),
        platform,
        author: a.slice(0, LIMITS.AUTHOR_MAX),
        handle: PLATFORMS.find((p) => p.id === platform)?.label || '',
        message: m.slice(0, LIMITS.MESSAGE_MAX),
        status: 'pending',
        starred: false,
        createdAtMs: Date.now(),
      });
    }
    setBulkText('');
    setBulkMode(false);
    onShowToast(`Imported ${lines.length} comments into pending moderation queue`);
  };

  const pushItemLive = (item: SocialItem) => {
    onPushToOverlay({
      id: `social_${item.id}`,
      kind: 'social',
      title: item.author,
      body: item.message,
      subtitle: item.handle,
      platform: item.platform,
    });
    if (item.status !== 'shown' && item.status !== 'dismissed') {
      void onUpdateStatus(item.id, 'shown');
    }
  };

  return (
    <div className="h-full overflow-y-auto p-5 space-y-5 bg-[#0B0D11]">
      {/* Header + Live Congregation Link */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-white/8">
        <div>
          <h2 className="text-sm font-semibold text-white">Social Media &amp; Live Prayer Wall</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Moderate YouTube, Facebook, Instagram, X, and real-time congregation submissions before projecting live on OBS.
            {viewerCount > 0 && (
              <span className="text-emerald-400 ml-2 tabular-nums">
                · {viewerCount} online contributor{viewerCount === 1 ? '' : 's'} connected
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(submitUrl).catch(() => {});
              setCopied(true);
              onShowToast('Viewer prayer/comment link copied');
              window.setTimeout(() => setCopied(false), 1800);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-white/12 text-xs font-medium text-slate-200 hover:bg-white/6 cursor-pointer whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Link Copied' : 'Copy Viewer Link'}
          </button>
          <button
            type="button"
            onClick={() => setShowQr((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium cursor-pointer whitespace-nowrap ${
              showQr
                ? 'bg-[#D99B26] text-[#0B0D11] border-[#D99B26]'
                : 'border-white/12 text-slate-200 hover:bg-white/6'
            }`}
          >
            <QrCode className="w-3.5 h-3.5" />
            Viewer QR
          </button>
        </div>
      </div>

      {showQr && (
        <div className="bg-[#13161C] border border-white/10 rounded-lg p-4 flex flex-col sm:flex-row items-center gap-5">
          {qrDataUrl && (
            <img src={qrDataUrl} alt="Congregation submission QR code" className="w-36 h-36 rounded-md bg-white p-1 shrink-0" />
          )}
          <div className="space-y-2 min-w-0">
            <h3 className="text-sm font-semibold text-white">Live Congregation Submission Portal</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Share this QR code or URL in your YouTube/Facebook stream description. Viewers can submit prayer requests or live greetings that arrive instantly in your <strong>Pending</strong> queue below — nothing airs until you approve and click <strong>Air Live</strong>.
            </p>
            <p className="font-mono text-[11px] text-[#E4B352] break-all">{submitUrl}</p>
          </div>
        </div>
      )}

      {/* Composer / Bulk Import */}
      <div className="bg-[#13161C] border border-white/8 rounded-lg p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-white">
            {bulkMode ? 'Bulk Paste Stream Chat (Author: Message per line)' : 'Add Stream Comment or Prayer Request'}
          </span>
          <button
            type="button"
            onClick={() => setBulkMode((v) => !v)}
            className="text-xs text-[#E4B352] hover:underline cursor-pointer"
          >
            {bulkMode ? 'Single Entry' : 'Bulk Paste Chat'}
          </button>
        </div>

        {bulkMode ? (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value as SocialPlatform)}
                className="bg-[#0E1116] border border-white/10 rounded-md px-2.5 py-1.5 text-xs text-white"
              >
                {PLATFORMS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
              <span className="text-[11px] text-slate-400">Up to 20 lines imported as pending</span>
            </div>
            <textarea
              rows={3}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={`Sarah K.: Good morning from Nairobi!\nMark T.: Please pray for our youth retreat this weekend.`}
              className="w-full bg-[#0E1116] border border-white/10 rounded-md px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#D99B26]"
            />
            <button
              type="button"
              onClick={() => void handleBulkImport()}
              className="px-3.5 py-1.5 rounded-md bg-[#D99B26] text-[#0B0D11] text-xs font-semibold hover:bg-[#EAB308] cursor-pointer"
            >
              Import to Pending Queue
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleAddSingle(e)} className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value as SocialPlatform)}
              className="md:col-span-2 bg-[#0E1116] border border-white/10 rounded-md px-2.5 py-2 text-xs text-white"
            >
              {PLATFORMS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              maxLength={LIMITS.AUTHOR_MAX}
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="Viewer name"
              className="md:col-span-2 bg-[#0E1116] border border-white/10 rounded-md px-2.5 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#D99B26]"
            />
            <input
              type="text"
              maxLength={LIMITS.HANDLE_MAX}
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="@handle or city"
              className="md:col-span-2 bg-[#0E1116] border border-white/10 rounded-md px-2.5 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#D99B26]"
            />
            <input
              type="text"
              required
              maxLength={LIMITS.MESSAGE_MAX}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Comment or prayer request..."
              className="md:col-span-4 bg-[#0E1116] border border-white/10 rounded-md px-2.5 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#D99B26]"
            />
            <button
              type="submit"
              className="md:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-[#D99B26] text-[#0B0D11] text-xs font-semibold hover:bg-[#EAB308] cursor-pointer whitespace-nowrap"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              Add Item
            </button>
          </form>
        )}
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1 bg-[#13161C] p-1 rounded-lg border border-white/8 w-fit">
        {([
          { id: 'active', label: `All (${counts.active})` },
          { id: 'pending', label: `Pending (${counts.pending})` },
          { id: 'approved', label: `Approved (${counts.approved})` },
          { id: 'starred', label: `Starred (${counts.starred})` },
          { id: 'shown', label: `Aired (${counts.shown})` },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFilter(t.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors tabular-nums cursor-pointer whitespace-nowrap ${
              filter === t.id ? 'bg-[#262C38] text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Feed List */}
      {filtered.length === 0 ? (
        <div className="border border-dashed border-white/12 rounded-lg p-10 text-center text-xs text-slate-500">
          No messages in this queue. Share the viewer link or paste comments above.
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((item) => {
            const isOnAir = activeSlideId === `social_${item.id}`;
            const platLabel = PLATFORMS.find((p) => p.id === item.platform)?.label || item.platform;
            return (
              <div
                key={item.id}
                className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border p-3.5 transition-colors ${
                  isOnAir
                    ? 'bg-[#DC2626]/12 border-[#DC2626]'
                    : 'bg-[#13161C] border-white/8 hover:border-white/18'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-white">{item.author}</span>
                    {item.handle && (
                      <>
                        <span className="text-slate-600" aria-hidden="true">·</span>
                        <span className="text-slate-400">{item.handle}</span>
                      </>
                    )}
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="text-[#E4B352]">{platLabel}</span>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="capitalize text-slate-400">
                      {isOnAir ? 'On Air' : item.status}
                    </span>
                  </div>
                  <p className="text-sm text-slate-100 leading-relaxed">{item.message}</p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void onToggleStar(item.id, !item.starred)}
                    className={`p-1.5 rounded border border-white/10 cursor-pointer ${
                      item.starred ? 'text-[#E4B352] bg-[#D99B26]/12' : 'text-slate-400 hover:text-white'
                    }`}
                    aria-label="Star comment"
                  >
                    <Star className="w-3.5 h-3.5" fill={item.starred ? 'currentColor' : 'none'} />
                  </button>
                  {item.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => void onUpdateStatus(item.id, 'approved')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-emerald-600/20 text-emerald-300 hover:bg-emerald-600 hover:text-white text-xs font-medium cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Approve
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => pushItemLive(item)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#DC2626] text-white hover:bg-red-500 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3 h-3" />
                    Air Live
                  </button>
                  <button
                    type="button"
                    onClick={() => void onUpdateStatus(item.id, 'dismissed')}
                    className="p-1.5 rounded text-slate-400 hover:text-amber-300 cursor-pointer"
                    title="Dismiss (archive from queue)"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteItem(item.id)}
                    className="p-1.5 rounded text-slate-500 hover:text-red-400 cursor-pointer"
                    title="Delete permanently"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
