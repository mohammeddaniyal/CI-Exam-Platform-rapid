import React from 'react';
import { Badge } from '@/components/ui/badge';
import type { BadgeProps } from '@/components/ui/badge';
import type { SessionStatus } from '@/types/exam';
import { formatSessionStatusLabel } from '@/lib/session/session-engine';

const STATUS_VARIANTS: Record<SessionStatus, BadgeProps['variant']> = {
  waiting: 'outline',
  active: 'success',
  paused: 'warning',
  disconnected: 'error',
  suspended: 'warning',
  submitted: 'steel',
  force_submitted: 'brand',
  expired: 'default',
  disqualified: 'error',
};

const STATUS_EXTRA_CLASSES: Partial<Record<SessionStatus, string>> = {
  suspended: 'bg-orange-100 text-orange-900 border-orange-300',
  disqualified: 'bg-red-700 text-white border-red-800',
  disconnected: 'bg-rose-50 text-rose-800 border-rose-300',
  expired: 'bg-slate-100 text-slate-700 border-slate-300',
};

/**
 * Displays a consistent badge for any live examination SessionStatus.
 */
export function SessionStatusBadge({ status, className }: { status: SessionStatus; className?: string }) {
  return (
    <Badge
      variant={STATUS_VARIANTS[status] || 'outline'}
      className={`${STATUS_EXTRA_CLASSES[status] || ''} ${className || ''}`.trim()}
    >
      {formatSessionStatusLabel(status)}
    </Badge>
  );
}

/**
 * Formats seconds as MM:SS or HH:MM:SS for monitor & countdown displays.
 */
export function formatRemainingCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Formats an ISO timestamp for display in the browser's local timezone.
 */
export function formatLocalTimestamp(iso?: string): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/**
 * Hydration-safe local date/time label avoiding React text mismatches between Node SSR and browser locales.
 */
export function LocalTimestamp({
  iso,
  mode = 'datetime',
}: {
  iso?: string;
  mode?: 'datetime' | 'date' | 'time';
}) {
  if (!iso) return <span suppressHydrationWarning>—</span>;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return <span suppressHydrationWarning>—</span>;

  const text =
    mode === 'date'
      ? date.toLocaleDateString()
      : mode === 'time'
      ? date.toLocaleTimeString()
      : formatLocalTimestamp(iso);

  return <span suppressHydrationWarning>{text}</span>;
}

/**
 * Formats relative heartbeat recency in seconds/minutes.
 */
export function formatHeartbeatAge(iso?: string, nowMs = Date.now()): string {
  if (!iso) return 'No heartbeat';
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return 'No heartbeat';
  const diffSec = Math.max(0, Math.round((nowMs - ts) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${mins}m ${secs}s ago`;
}
