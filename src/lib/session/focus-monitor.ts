export interface FocusLossGuardContext {
  isTerminal: boolean;
  isPaused: boolean;
  isSuspended: boolean;
  isDisqualified: boolean;
  supersededByNewTab: boolean;
  requiresFullscreenEntry: boolean;
  suppressFullscreenTransition: boolean;
  isSubmitting: boolean;
  hasDocumentFocus: boolean;
  isDocumentHidden: boolean;
  activeElementTagName?: string | null;
}

/**
 * Determines whether a browser window `blur` event should be recorded as an
 * authentic focus loss rather than a false positive.
 *
 * Excludes:
 * - paused, suspended, terminal, or fullscreen-entry gates
 * - active submission/confirm transitions
 * - transient OS/dialog focus flickers where document focus has returned
 * - focus moving inside embedded HTML/CSS preview iframes (`activeElementTagName === 'IFRAME'`)
 * - already-hidden documents handled by `visibilitychange`
 */
export function shouldReportWindowBlur(ctx: FocusLossGuardContext): boolean {
  if (
    ctx.isTerminal ||
    ctx.isPaused ||
    ctx.isSuspended ||
    ctx.isDisqualified ||
    ctx.supersededByNewTab ||
    ctx.requiresFullscreenEntry ||
    ctx.suppressFullscreenTransition ||
    ctx.isSubmitting
  ) {
    return false;
  }

  if (ctx.hasDocumentFocus) {
    return false;
  }

  if (ctx.isDocumentHidden) {
    return false;
  }

  const tag = (ctx.activeElementTagName || '').trim().toUpperCase();
  if (tag === 'IFRAME') {
    return false;
  }

  return true;
}

export type FocusTriggerKind =
  | 'visibility_hidden'
  | 'visibility_visible'
  | 'window_blur'
  | 'window_focus'
  | 'fullscreen_exit'
  | 'fullscreen_enter';

export function buildFocusIncidentId(
  prefix: 'vis' | 'blur' | 'fs',
  nowMs = Date.now(),
  bucketMs = 2000
): string {
  const bucket = Math.floor(nowMs / bucketMs);
  return `${prefix}-${bucket}`;
}
