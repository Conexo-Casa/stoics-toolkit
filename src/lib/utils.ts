import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Cross-browser clipboard copy.
 *
 * Tries the modern Clipboard API first (Chrome, Edge, Safari HTTPS).
 * Falls back to the legacy execCommand('copy') approach which works
 * reliably in Firefox on Linux/Gnome and other environments where
 * navigator.clipboard is unavailable or permission is denied.
 */
export async function copyToClipboard(text: string): Promise<void> {
  // Modern API — available in most browsers over HTTPS
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Fall through to legacy method
    }
  }

  // Legacy fallback — works in Firefox on Linux/Gnome
  const textarea = document.createElement('textarea');
  textarea.value = text;
  // Keep it off-screen so it doesn't cause layout shifts
  textarea.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:none;outline:none;box-shadow:none;background:transparent;opacity:0;';
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();

  const success = document.execCommand('copy');
  document.body.removeChild(textarea);

  if (!success) {
    throw new Error('execCommand copy failed');
  }
}
