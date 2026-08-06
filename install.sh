#!/usr/bin/env bash
set -e

# Make the proxy executable
chmod +x host/vdnativemsg.py

# Firefox's standard directory for user-level native messaging hosts
MANIFEST_DIR="$HOME/.mozilla/native-messaging-hosts"
mkdir -p "$MANIFEST_DIR"

# Link the host manifest into Firefox's path
ln -sf "$(pwd)/host/org.hathawaymix.vdnativemsg.json" "$MANIFEST_DIR/org.hathawaymix.vdnativemsg.json"

echo "Native messaging host installed."
echo "You can now load the 'extension/' folder via about:debugging in Firefox."
