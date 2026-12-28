import { describe, expect, it } from "vitest";
import { isTauriRuntime } from "../src/lib/platform";
import { createWebAdapter } from "../src/lib/platform/web";
import { PlatformError } from "../src/lib/platform/types";

describe("platform adapter boundary", () => {
  it("detects Tauri runtimes by globals", () => {
    expect(isTauriRuntime({})).toBe(false);
    expect(isTauriRuntime({ __TAURI_INTERNALS__: {} })).toBe(true);
    expect(isTauriRuntime({ __TAURI__: {} })).toBe(true);
    expect(isTauriRuntime(null)).toBe(false);
  });

  it("web adapter reports WASM as not ready instead of faking physics", async () => {
    const web = createWebAdapter();
    expect(web.kind).toBe("web");
    await expect(web.simulateAirdrop({ h0: 800, vx0: 25, vy0: 0, k: 0.004 })).rejects.toBeInstanceOf(
      PlatformError,
    );
  });
});
