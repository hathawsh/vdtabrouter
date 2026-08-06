# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

VD Tab Router: a Firefox WebExtension + Python native-messaging host that ensures links opened from external applications appear on the *current* KDE/KWin virtual desktop, instead of loading in a Firefox window sitting on a hidden desktop. Linux/Wayland/KDE-specific; depends on the `kdotool` CLI being installed.

## Install / run

There is no build step, package manager, or test suite. The extension is plain JS (Manifest V2) and the host is a single Python 3 script.

- `./install.sh` — symlinks `host/org.hathawaymix.vdnativemsg.json` into `~/.mozilla/native-messaging-hosts/` and marks the host script executable. Note: the manifest's `path` is an absolute path to this repo checkout; if the repo moves, the manifest must be updated.
- Load the extension via `about:debugging` → "This Firefox" → "Load Temporary Add-on" → pick `extension/manifest.json`.
- Debug via the extension's background-page console (`about:debugging` → Inspect); `background.js` logs each routing decision.

## Architecture

The core problem: a WebExtension cannot ask the window manager which virtual desktop its window is on. The workaround is a **tracer-tab handshake** spanning both components:

1. `extension/background.js` detects an externally opened link: a tab created with no `openerTabId` that receives an http/file URL within 2 seconds (`candidateTabs` set). Tabs with an opener, or that stay blank (manual Ctrl+T), are ignored — this is deliberate, so normal in-browser navigation is never intercepted.
2. It generates a 4-digit nonce and asks the native host (`check_nonce`) to confirm no window title on the system already matches `Routing: <nonce>`.
3. It swaps the tab's URL to `extension/tracer.html?id=<nonce>`, whose `tracer.js` sets the document title to `Routing: <nonce>`, making the tab findable by the window manager.
4. It asks the host (`locate_tracer`) whether that title exists **on the current desktop** (`kdotool search --desktop <current>`). If yes, the tab is visible — restore the original URL in place. If no, the window is on a hidden desktop — close the tab and open the URL in a brand-new window (which KWin places on the current desktop).

`host/vdnativemsg.py` is a stateless stdin/stdout loop speaking the native-messaging framing (4-byte length prefix + JSON). It only shells out to `kdotool`; all routing logic lives in the extension.

Loop prevention matters: the new window created in step 4 fires `tabs.onCreated` again. The `routingTabs` set (5-second TTL) and the consumption of the `candidateTabs` tag guard against re-routing the same navigation.

## Coupling to watch

- The extension ID `{662615b4-66ab-4b6b-a240-c517f4b5cb60}` must match between `extension/manifest.json` and the host manifest's `allowed_extensions`.
- The native host name `org.hathawaymix.vdnativemsg` appears in `background.js`, the host manifest filename, and its `name` field — all three must agree.
- The `Routing: <nonce>` title format is shared between `background.js`, `tracer.js`, and the regex-based `kdotool search --name` in the host; nonces are kept regex-safe (digits only) on purpose.
