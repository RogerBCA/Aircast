import { useEffect, useRef, useState } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { ChevronDown, ChevronUp, ListMusic, Plus, Trash2, Upload } from "lucide-react";
import { api } from "@/lib/api";
import { useT } from "@/i18n/context";
import type { MusicSnapshot } from "@/types";

const AUDIO_EXTENSIONS = ["mp3", "wav", "flac", "ogg", "m4a"];

function filterAudioPaths(paths: string[]): string[] {
  return paths.filter((p) => {
    const idx = p.lastIndexOf(".");
    if (idx === -1) return false;
    return AUDIO_EXTENSIONS.includes(p.slice(idx + 1).toLowerCase());
  });
}

function isPointInside(el: HTMLElement | null, x: number, y: number): boolean {
  if (!el) return false;
  const rect = el.getBoundingClientRect();
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

interface Props {
  snapshot: MusicSnapshot;
  onChange: () => void;
}

export function MusicQueue({ snapshot, onChange }: Props) {
  const { t } = useT();
  const dropZoneRef = useRef<HTMLElement>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [dropError, setDropError] = useState<string | null>(null);
  const errorTimerRef = useRef<number | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    return () => {
      if (errorTimerRef.current !== null) window.clearTimeout(errorTimerRef.current);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | null = null;

    const showInvalid = () => {
      setDropError(t("queue.dropInvalid"));
      if (errorTimerRef.current !== null) window.clearTimeout(errorTimerRef.current);
      errorTimerRef.current = window.setTimeout(() => setDropError(null), 3000);
    };

    getCurrentWebview()
      .onDragDropEvent((event) => {
        const payload = event.payload;
        if (payload.type === "leave") {
          setIsDraggingOver(false);
          return;
        }
        const scale = window.devicePixelRatio || 1;
        const x = payload.position.x / scale;
        const y = payload.position.y / scale;
        const inside = isPointInside(dropZoneRef.current, x, y);

        if (payload.type === "enter" || payload.type === "over") {
          setIsDraggingOver(inside);
          return;
        }

        if (payload.type === "drop") {
          setIsDraggingOver(false);
          if (!inside) return;
          const valid = filterAudioPaths(payload.paths);
          if (valid.length === 0) {
            showInvalid();
            return;
          }
          setDropError(null);
          void api.musicEnqueue(valid).then(() => onChangeRef.current());
        }
      })
      .then((fn) => {
        if (cancelled) fn();
        else unlisten = fn;
      })
      .catch(() => {
        // Non-Tauri environment (e.g. plain browser / tests)
      });

    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [t]);

  async function handleAdd() {
    const selected = await openDialog({
      multiple: true,
      filters: [{ name: "Audio", extensions: AUDIO_EXTENSIONS }],
    });
    if (!selected) return;
    const paths = Array.isArray(selected) ? selected : [selected];
    if (paths.length === 0) return;
    await api.musicEnqueue(paths);
    onChange();
  }

  async function handleRemove(id: string) {
    await api.musicRemove(id);
    onChange();
  }

  async function handleMove(id: string, delta: number) {
    await api.musicMove(id, delta);
    onChange();
  }

  return (
    <section
      ref={dropZoneRef}
      className={[
        "relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl bg-zinc-900 transition-shadow",
        isDraggingOver ? "ring-2 ring-inset ring-rose-500/80" : "",
      ].join(" ")}
    >
      <header className="flex shrink-0 items-center justify-between px-6 py-4">
        <h3 className="flex items-center gap-2 text-sm font-medium text-zinc-200">
          <ListMusic className="h-4 w-4 text-zinc-500" />
          {t("queue.title")}
        </h3>
        <button
          type="button"
          onClick={handleAdd}
          className="flex items-center gap-1.5 rounded-full bg-rose-500 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-rose-400"
        >
          <Plus className="h-3.5 w-3.5" />
          {t("queue.add")}
        </button>
      </header>

      {dropError && (
        <div className="mx-3 mb-2 rounded-lg bg-rose-500/15 px-3 py-1.5 text-xs text-rose-300 ring-1 ring-rose-500/30">
          {dropError}
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-3">
        {snapshot.queue.length === 0 && !snapshot.current && (
          <EmptyState onAdd={handleAdd} isDraggingOver={isDraggingOver} />
        )}

        {snapshot.current && (
          <div className="mb-2 flex items-center gap-3 rounded-xl bg-rose-500/15 px-4 py-3">
            <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-rose-400" />
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-zinc-100">
              {snapshot.current.info.title}
            </span>
            <span className="shrink-0 text-xs text-rose-300">{t("queue.nowPlaying")}</span>
          </div>
        )}

        {snapshot.queue.map((track, idx) => (
          <div
            key={track.id}
            className="group flex items-center gap-3 rounded-xl px-4 py-2.5 hover:bg-zinc-800/60"
          >
            <span className="w-5 shrink-0 text-right text-xs font-medium text-zinc-600">
              {idx + 1}
            </span>
            <span className="min-w-0 flex-1 truncate text-sm text-zinc-200">{track.title}</span>
            {track.durationSecs !== null && (
              <span className="shrink-0 text-xs tabular-nums text-zinc-500">
                {formatDuration(track.durationSecs)}
              </span>
            )}
            <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
              <IconBtn onClick={() => handleMove(track.id, -1)} title={t("queue.moveUp")} disabled={idx === 0}>
                <ChevronUp className="h-4 w-4" />
              </IconBtn>
              <IconBtn
                onClick={() => handleMove(track.id, 1)}
                title={t("queue.moveDown")}
                disabled={idx === snapshot.queue.length - 1}
              >
                <ChevronDown className="h-4 w-4" />
              </IconBtn>
              <IconBtn onClick={() => handleRemove(track.id)} title={t("queue.remove")} danger>
                <Trash2 className="h-4 w-4" />
              </IconBtn>
            </div>
          </div>
        ))}
      </div>
      {isDraggingOver && (snapshot.queue.length > 0 || snapshot.current) && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-rose-500/80 bg-zinc-950/80 backdrop-blur-[1px]">
          <div className="rounded-full bg-rose-500/20 p-3 text-rose-400">
            <Upload className="h-6 w-6" />
          </div>
          <div className="text-sm font-semibold text-zinc-100">{t("queue.dropTitle")}</div>
          <div className="text-xs text-zinc-400">{t("queue.dropFormats")}</div>
        </div>
      )}
    </section>
  );
}

function EmptyState({ onAdd, isDraggingOver }: { onAdd: () => void; isDraggingOver: boolean }) {
  const { t } = useT();
  return (
    <button
      type="button"
      onClick={onAdd}
      className={[
        "m-3 flex flex-1 flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors",
        isDraggingOver
          ? "border-rose-500/80 bg-rose-500/10 text-zinc-100"
          : "border-zinc-700/60 bg-zinc-800/40 text-zinc-400 hover:border-zinc-600 hover:bg-zinc-800/80 hover:text-zinc-200",
      ].join(" ")}
    >
      <div
        className={[
          "rounded-full p-3 transition-colors",
          isDraggingOver ? "bg-rose-500/20 text-rose-400" : "bg-zinc-800",
        ].join(" ")}
      >
        {isDraggingOver ? <Upload className="h-6 w-6" /> : <ListMusic className="h-6 w-6" />}
      </div>
      <div>
        <div className="text-sm font-semibold text-zinc-200">
          {isDraggingOver ? t("queue.dropTitle") : t("queue.empty")}
        </div>
        <div className="mt-1 text-xs text-zinc-500">
          {isDraggingOver ? t("queue.dropFormats") : t("queue.emptyHint")}
        </div>
      </div>
    </button>
  );
}

function IconBtn({
  children,
  onClick,
  title,
  disabled,
  danger,
}: {
  children: React.ReactNode;
  onClick: () => void;
  title: string;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      disabled={disabled}
      className={[
        "rounded-full p-1.5 transition-colors disabled:opacity-30",
        danger
          ? "text-zinc-500 hover:bg-rose-500 hover:text-white"
          : "text-zinc-400 hover:bg-zinc-700 hover:text-zinc-100",
      ].join(" ")}
    >
      {children}
    </button>
  );
}

function formatDuration(seconds: number): string {
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
