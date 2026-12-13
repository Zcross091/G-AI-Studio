export const DEFAULT_SHORTCUT_PROFILE = {
  summonShortcut: 'CommandOrControl+Shift+G',
  paletteShortcut: 'CommandOrControl+K',
  drawerShortcut: 'CommandOrControl+Shift+W',
  newPromptShortcut: 'CommandOrControl+Shift+N',
  thinkingShortcut: 'CommandOrControl+Shift+T',
  compactModeDefault: false,
  alwaysOnTop: true,
  launchAtLogin: true,
};

export function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return true;
  return /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent);
}

export function formatShortcutLabel(shortcut: string, mac = isMacPlatform()): string {
  const parts = shortcut.split('+').map((p) => p.trim()).filter(Boolean);
  return parts
    .map((part) => {
      switch (part) {
        case 'CommandOrControl':
          return mac ? '⌘' : 'Ctrl';
        case 'Shift':
          return mac ? '⇧' : 'Shift';
        case 'Alt':
          return mac ? '⌥' : 'Alt';
        case 'Control':
          return mac ? '⌃' : 'Ctrl';
        case 'Space':
          return 'Space';
        default:
          return part.length === 1 ? part.toUpperCase() : part;
      }
    })
    .join(mac ? '' : '+');
}

export function matchesShortcut(event: KeyboardEvent, shortcut: string): boolean {
  if (!shortcut) return false;
  const parts = shortcut.split('+').map((p) => p.trim());
  const needsPrimary = parts.includes('CommandOrControl');
  const needsShift = parts.includes('Shift');
  const needsAlt = parts.includes('Alt');
  const keyPart = parts.find(
    (p) => !['CommandOrControl', 'Shift', 'Alt', 'Control'].includes(p),
  );
  if (!keyPart) return false;

  const hasPrimary = event.metaKey || event.ctrlKey;
  if (needsPrimary !== hasPrimary) return false;
  if (needsShift !== event.shiftKey) return false;
  if (needsAlt !== event.altKey) return false;

  const eventKey =
    event.code === 'Space'
      ? 'Space'
      : event.key.length === 1
        ? event.key.toUpperCase()
        : event.key;

  return eventKey.toUpperCase() === keyPart.toUpperCase();
}

export function captureShortcutFromEvent(event: KeyboardEvent): string | null {
  const ignoredKeys = new Set(['Meta', 'Control', 'Shift', 'Alt', 'CapsLock', 'Tab', 'Escape']);
  if (ignoredKeys.has(event.key)) return null;

  const hasPrimary = event.metaKey || event.ctrlKey;
  const hasAlt = event.altKey;
  if (!hasPrimary && !hasAlt) {
    return null; // Require at least Cmd/Ctrl or Option/Alt for global hotkey safety
  }

  const mods: string[] = [];
  if (hasPrimary) mods.push('CommandOrControl');
  if (event.shiftKey) mods.push('Shift');
  if (hasAlt) mods.push('Alt');

  let key = event.code === 'Space' ? 'Space' : event.key;
  if (event.code.startsWith('Key')) {
    key = event.code.slice(3);
  } else if (event.code.startsWith('Digit')) {
    key = event.code.slice(5);
  } else if (key.length === 1) {
    key = key.toUpperCase();
  }

  return [...mods, key].join('+');
}
