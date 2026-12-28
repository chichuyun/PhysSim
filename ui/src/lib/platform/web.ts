import { PlatformError, type PlatformAdapter } from "./types";

export function createWebAdapter(): PlatformAdapter {
  return {
    kind: "web",
    async simulateAirdrop() {
      throw new PlatformError(
        "wasm-not-ready",
        "浏览器端物理内核(WASM)尚未接入(M1 后续任务)；请使用桌面端打开仿真。",
      );
    },
    async simulate() {
      throw new PlatformError(
        "wasm-not-ready",
        "浏览器端物理内核(WASM)尚未接入(M1 后续任务)；请使用桌面端打开仿真。",
      );
    },
    async copyText(text: string): Promise<void> {
      await navigator.clipboard.writeText(text);
    },
    async setFullscreen(on: boolean): Promise<void> {
      if (on) await document.documentElement.requestFullscreen();
      else if (document.fullscreenElement) await document.exitFullscreen();
    },
    async isFullscreen(): Promise<boolean> {
      return Boolean(document.fullscreenElement);
    },
    log(level, message, data) {
      const line = `[physsim:${level}] ${message}`;
      if (data === undefined) console[level](line);
      else console[level](line, data);
    },
  };
}
