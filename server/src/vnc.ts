/**
 * VNC relay — stubbed in local-only mode.
 *
 * Orgo's cloud VNC (websockify) is not used in the local-first build. Browser
 * automation is handled by Orca (Playwright + Chrome CDP) instead. This module
 * is kept as a no-op so the build stays green; `attachVncRelay` is not wired
 * into the server entry point.
 */

import type { IncomingMessage, Server } from 'node:http';

/** No-op: VNC relay is unavailable without Orgo. */
export function attachVncRelay(_server: Server): void {
  console.log('[vnc] VNC relay disabled in local-only mode (Orca handles browser automation).');
}

/** Handle an upgrade request — always declines in local-only mode. */
export function handleVncUpgrade(_req: IncomingMessage, _socket: any, _head: Buffer): void {
  // intentionally unused
}
