/**
 * Client-side browser helpers for Fullscreen Focus Mode exit cleanup and
 * application-level navigation protection during active examinations.
 */

export const NAVIGATION_WARNING_MESSAGE =
  'Your examination is currently in progress. Please submit your examination before leaving this page.';

export const NAVIGATION_WARNING_COOLDOWN_MS = 4000;

export function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  const tag = el.tagName?.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return Boolean(el.isContentEditable);
}

export interface NavigationShortcutMatch {
  matched: boolean;
  direction?: 'back' | 'forward';
  shortcutLabel?: string;
}

/**
 * Identifies browser Back/Forward keyboard shortcuts cleanly while avoiding interference
 * with ordinary text-cursor navigation inside inputs or code editors.
 */
export function detectExamNavigationShortcut(event: {
  key?: string;
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  target?: EventTarget | null;
}): NavigationShortcutMatch {
  const key = event.key || '';
  const editable = isEditableKeyboardTarget(event.target ?? null);

  if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
    if (key === 'ArrowLeft') {
      return { matched: true, direction: 'back', shortcutLabel: 'Alt+ArrowLeft' };
    }
    if (key === 'ArrowRight') {
      return { matched: true, direction: 'forward', shortcutLabel: 'Alt+ArrowRight' };
    }
  }

  if (event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey) {
    if (key === '[') {
      return { matched: true, direction: 'back', shortcutLabel: 'Meta+[' };
    }
    if (key === ']') {
      return { matched: true, direction: 'forward', shortcutLabel: 'Meta+]' };
    }
    if (!editable && key === 'ArrowLeft') {
      return { matched: true, direction: 'back', shortcutLabel: 'Meta+ArrowLeft' };
    }
    if (!editable && key === 'ArrowRight') {
      return { matched: true, direction: 'forward', shortcutLabel: 'Meta+ArrowRight' };
    }
  }

  return { matched: false };
}

/**
 * Identifies auxiliary mouse Back (button 3) and Forward (button 4) gestures where exposed.
 */
export function detectNavigationMouseButton(button: number): NavigationShortcutMatch {
  if (button === 3) {
    return { matched: true, direction: 'back', shortcutLabel: 'MouseBackButton' };
  }
  if (button === 4) {
    return { matched: true, direction: 'forward', shortcutLabel: 'MouseForwardButton' };
  }
  return { matched: false };
}

export interface NavigationGuardTarget {
  history: {
    state: unknown;
    pushState: (data: unknown, unused: string, url?: string | URL | null) => void;
  };
  location: {
    pathname: string;
    search: string;
    hash: string;
  };
  addEventListener: (
    type: string,
    listener: (event: any) => void,
    options?: boolean | AddEventListenerOptions
  ) => void;
  removeEventListener: (
    type: string,
    listener: (event: any) => void,
    options?: boolean | EventListenerOptions
  ) => void;
}

export interface AttachExamNavigationGuardsOptions {
  target: NavigationGuardTarget;
  submissionId: string;
  isActive: () => boolean;
  onNavigationAttempt: (trigger: string, incidentId: string) => void;
  cooldownMs?: number;
  nowFn?: () => number;
}

/**
 * Attaches history (`popstate`), keyboard shortcut, auxiliary mouse button, and
 * `beforeunload` protections while an examination is active, returning a clean teardown function.
 */
export function attachExamNavigationGuards(options: AttachExamNavigationGuardsOptions): () => void {
  const {
    target,
    submissionId,
    isActive,
    onNavigationAttempt,
    cooldownMs = NAVIGATION_WARNING_COOLDOWN_MS,
    nowFn = Date.now,
  } = options;

  const guardedUrl = `${target.location.pathname}${target.location.search}${target.location.hash}`;
  let lastTriggerMs = 0;

  const pushGuardSentinel = () => {
    try {
      const currentState =
        target.history.state && typeof target.history.state === 'object'
          ? (target.history.state as Record<string, unknown>)
          : {};
      if (currentState.__ciExamGuard !== submissionId) {
        target.history.pushState(
          { ...currentState, __ciExamGuard: submissionId },
          '',
          guardedUrl
        );
      }
    } catch {
      // History API unavailable or restricted
    }
  };

  pushGuardSentinel();

  const notifyWithCooldown = (trigger: string) => {
    const now = nowFn();
    if (now - lastTriggerMs < cooldownMs) return;
    lastTriggerMs = now;
    onNavigationAttempt(trigger, `nav-${Math.floor(now / cooldownMs)}`);
  };

  const handlePopState = () => {
    if (!isActive()) return;
    try {
      const curState =
        target.history.state && typeof target.history.state === 'object'
          ? (target.history.state as Record<string, unknown>)
          : {};
      target.history.pushState(
        { ...curState, __ciExamGuard: submissionId },
        '',
        guardedUrl
      );
    } catch {
      // Ignore history push failure
    }
    notifyWithCooldown('browser_history');
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (!isActive()) return;
    const match = detectExamNavigationShortcut(event);
    if (match.matched) {
      event.preventDefault?.();
      event.stopPropagation?.();
      notifyWithCooldown(match.shortcutLabel || 'keyboard_shortcut');
    }
  };

  const handleMouseDown = (event: MouseEvent) => {
    if (!isActive()) return;
    const match = detectNavigationMouseButton(event.button);
    if (match.matched) {
      event.preventDefault?.();
      notifyWithCooldown(match.shortcutLabel || 'mouse_navigation');
    }
  };

  const handleBeforeUnload = (event: BeforeUnloadEvent) => {
    if (!isActive()) return;
    event.preventDefault?.();
    event.returnValue = '';
  };

  target.addEventListener('popstate', handlePopState);
  target.addEventListener('keydown', handleKeyDown, { capture: true });
  target.addEventListener('mousedown', handleMouseDown, { capture: true });
  target.addEventListener('beforeunload', handleBeforeUnload);

  return () => {
    target.removeEventListener('popstate', handlePopState);
    target.removeEventListener('keydown', handleKeyDown, { capture: true });
    target.removeEventListener('mousedown', handleMouseDown, { capture: true });
    target.removeEventListener('beforeunload', handleBeforeUnload);
  };
}

/**
 * Safely exits browser fullscreen if currently active without throwing if unsupported or already exited.
 */
export async function exitBrowserFullscreenSafely(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  if (!document.fullscreenElement) return false;
  if (typeof document.exitFullscreen !== 'function') return false;

  try {
    await document.exitFullscreen();
    return true;
  } catch {
    return false;
  }
}
