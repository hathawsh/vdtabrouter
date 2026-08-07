# VD Tab Router

A Firefox extension that makes links opened from external applications appear on your **current** KDE virtual desktop.

## The problem

If Firefox's only window lives on virtual desktop 3 and you click a link in a chat app on desktop 1, Firefox loads the page in that hidden window — and nothing appears where you're actually working. You then have to hunt across desktops to find the page you just opened.

## The fix

VD Tab Router detects tabs opened by external applications, figures out whether the receiving Firefox window is on the desktop you're currently looking at, and if it isn't, moves the page into a fresh window — which KWin places on the current desktop.

Ordinary browsing is left alone: tabs opened by clicking links inside Firefox, and blank tabs you open manually (Ctrl+T), are never intercepted.

## How it works

A WebExtension has no way to ask the window manager which virtual desktop its window is on, so the extension performs a small handshake with a native helper:

1. When an externally opened tab starts loading, the extension pauses it and swaps in a tiny "tracer" page whose window title is `Routing: <nonce>` (a random 4-digit number, pre-checked for uniqueness).
2. A native-messaging host (`host/vdnativemsg.py`) uses [`kdotool`](https://github.com/jinliu/kdotool) to ask KWin whether a window with that title exists on the *current* desktop.
3. If it does, the window is already visible — the original URL is restored in place. If not, the tab is closed and the URL opens in a new window on the current desktop.

The whole round trip takes a fraction of a second.

## Requirements

- Linux with KDE Plasma (KWin), including Wayland
- [`kdotool`](https://github.com/jinliu/kdotool) on your `PATH`
- Firefox
- Python 3

## Installation

1. Clone this repository and run the installer:

   ```sh
   ./install.sh
   ```

   This links the native-messaging host manifest into `~/.mozilla/native-messaging-hosts/`. The manifest points at the script inside this checkout, so keep the repository where it is (re-run the installer after editing the manifest's `path` if you move it).

2. Install the extension. Either:

   - **Signed .xpi (permanent):** in Firefox, open `about:addons` → gear icon → **Install Add-on From File…** and select the signed `.xpi`. To build one yourself, get [AMO API credentials](https://addons.mozilla.org/en-US/developers/addon/api/key/) and run:

     ```sh
     WEB_EXT_API_KEY='user:...' WEB_EXT_API_SECRET='...' \
       npx web-ext sign --source-dir extension --channel unlisted
     ```

     The signed file lands in `web-ext-artifacts/`. (Change the `gecko.id` in `extension/manifest.json` first — an add-on ID can only be signed by the AMO account that first used it.)

   - **Temporary (unloads on restart):** open `about:debugging` → **This Firefox** → **Load Temporary Add-on…** → select `extension/manifest.json`.

## Troubleshooting

Open `about:debugging` → **This Firefox** → **Inspect** next to the extension. The background console logs every routing decision, e.g.:

```
Intercepted external link: https://example.com/
[4821] Tracer on hidden desktop. Rerouting to new window...
```

If routing never triggers, check that `kdotool get_desktop` works from a terminal and that the host manifest symlink in `~/.mozilla/native-messaging-hosts/` resolves.

## Repository layout

- `extension/` — the WebExtension (background script, tracer page)
- `host/` — the Python native-messaging host and its manifest
- `install.sh` — installs the host manifest for the current user
