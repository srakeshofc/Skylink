import { useState } from 'react';
import { Smile, Sparkles, Sticker } from 'lucide-react';

const EMOJI_LIST = [
  '😀', '😂', '🥰', '😎', '🤔', '🙌', '👍', '👏',
  '🔥', '✨', '🎉', '💯', '❤️', '🙏', '👀', '🚀',
  '✅', '⚡', '☕', '📌', '📞', '💻', '🎧', '📅',
];

export const STICKER_PACK = [
  { id: 'wave', label: 'Hello!', bg: 'bg-sky-50 dark:bg-sky-950/60', accent: '#0078D4', glyph: '👋' },
  { id: 'approved', label: 'Approved', bg: 'bg-emerald-50 dark:bg-emerald-950/60', accent: '#16A34A', glyph: '✅' },
  { id: 'launch', label: 'Ship It', bg: 'bg-indigo-50 dark:bg-indigo-950/60', accent: '#4F46E5', glyph: '🚀' },
  { id: 'celebrate', label: 'Congrats!', bg: 'bg-amber-50 dark:bg-amber-950/60', accent: '#D97706', glyph: '🎉' },
  { id: 'idea', label: 'Great Idea', bg: 'bg-cyan-50 dark:bg-cyan-950/60', accent: '#0891B2', glyph: '💡' },
  { id: 'coffee', label: 'Coffee Break', bg: 'bg-slate-100 dark:bg-slate-800', accent: '#475569', glyph: '☕' },
];

export const GIF_CARDS = [
  { id: 'gif_clap', title: 'Standing Ovation', subtitle: 'Bravo!', emoji: '👏', gradient: 'from-[#0078D4] to-sky-500' },
  { id: 'gif_mindblown', title: 'Brilliant Move', subtitle: 'Genius', emoji: '✨', gradient: 'from-indigo-600 to-sky-500' },
  { id: 'gif_onmyway', title: 'On My Way', subtitle: 'Joining shortly', emoji: '🏃', gradient: 'from-emerald-600 to-teal-500' },
  { id: 'gif_thumbsup', title: 'Sounds Good', subtitle: 'Confirmed', emoji: '👍', gradient: 'from-sky-600 to-blue-700' },
];

interface RichPickerPopoverProps {
  onSelectEmoji: (emoji: string) => void;
  onSelectSticker: (stickerId: string, label: string) => void;
  onSelectGif: (gifId: string, title: string) => void;
}

export function RichPickerPopover({
  onSelectEmoji,
  onSelectSticker,
  onSelectGif,
}: RichPickerPopoverProps) {
  const [tab, setTab] = useState<'emoji' | 'sticker' | 'gif'>('emoji');

  return (
    <div className="w-72 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg overflow-hidden">
      <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 p-1.5 bg-slate-50 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setTab('emoji')}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors ${
            tab === 'emoji'
              ? 'bg-white dark:bg-slate-800 text-[#0078D4] shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <Smile className="h-3.5 w-3.5" />
          Emoji
        </button>
        <button
          type="button"
          onClick={() => setTab('sticker')}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors ${
            tab === 'sticker'
              ? 'bg-white dark:bg-slate-800 text-[#0078D4] shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <Sticker className="h-3.5 w-3.5" />
          Stickers
        </button>
        <button
          type="button"
          onClick={() => setTab('gif')}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors ${
            tab === 'gif'
              ? 'bg-white dark:bg-slate-800 text-[#0078D4] shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          GIFs
        </button>
      </div>

      <div className="p-3 max-h-60 overflow-y-auto">
        {tab === 'emoji' && (
          <div className="grid grid-cols-6 gap-1.5">
            {EMOJI_LIST.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => onSelectEmoji(em)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                {em}
              </button>
            ))}
          </div>
        )}

        {tab === 'sticker' && (
          <div className="grid grid-cols-2 gap-2">
            {STICKER_PACK.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => onSelectSticker(st.id, st.label)}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200/70 dark:border-slate-700/70 p-3 ${st.bg} hover:scale-[1.02] transition-transform`}
              >
                <span className="text-2xl">{st.glyph}</span>
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {st.label}
                </span>
              </button>
            ))}
          </div>
        )}

        {tab === 'gif' && (
          <div className="grid grid-cols-2 gap-2">
            {GIF_CARDS.map((gif) => (
              <button
                key={gif.id}
                type="button"
                onClick={() => onSelectGif(gif.id, gif.title)}
                className={`flex flex-col items-start justify-between rounded-xl bg-gradient-to-br ${gif.gradient} p-3 text-left text-white hover:opacity-95 transition-opacity`}
              >
                <span className="text-2xl animate-bounce">{gif.emoji}</span>
                <div className="mt-2">
                  <div className="text-xs font-bold leading-tight">{gif.title}</div>
                  <div className="text-[11px] text-white/80">{gif.subtitle}</div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
