import { createTauriAdapter } from "./tauri";
import { createWebAdapter } from "./web";
import type { PlatformAdapter } from "./types";

export { PlatformError } from "./types";
export type { PlatformKind, AirdropRequest, AirdropResult, Frame } from "./types";

/** Pure detection helper so it can be unit-tested without a Window object. */
export function isTauriRuntime(scope: unknown = globalThis): boolean {
  if (!scope || typeof scope !== "object") return false;
  const globals = scope as { __TAURI_INTERNALS__?: unknown; __TAURI__?: unknown };
  return Boolean(globals.__TAURI_INTERNALS__ ?? globals.__TAURI__);
}

let current: PlatformAdapter | null = null;

/** Lazily picks the adapter; the chosen instance is stable for the page lifetime. */
export function getPlatform(): PlatformAdapter {
  if (!current) {
    current = isTauriRuntime() ? createTauriAdapter() : createWebAdapter();
  }
  return current;
}
