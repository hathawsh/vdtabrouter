#!/usr/bin/env python3
import sys
import json
import struct
import subprocess

def get_message():
    raw_length = sys.stdin.buffer.read(4)
    if not raw_length:
        sys.exit(0)
    message_length = struct.unpack('@I', raw_length)[0]
    return json.loads(sys.stdin.buffer.read(message_length).decode('utf-8'))

def send_message(message):
    content = json.dumps(message).encode('utf-8')
    sys.stdout.buffer.write(struct.pack('@I', len(content)))
    sys.stdout.buffer.write(content)
    sys.stdout.buffer.flush()

def run_kdotool(args):
    try:
        return subprocess.check_output(["kdotool"] + args, text=True, stderr=subprocess.DEVNULL).strip()
    except subprocess.CalledProcessError:
        return ""

while True:
    msg = get_message()
    action = msg.get("action")

    if action == "check_nonce":
        # PRE-CHECK: Does this title exist anywhere on the system?
        title = msg.get("title", "")
        # kdotool search --name uses regex, so escape the title safely if needed
        # but "Routing: 1234" is naturally regex-safe.
        exists = bool(run_kdotool(["search", "--name", title]))
        send_message({"exists": exists})

    elif action == "locate_tracer":
        # ROUTING CHECK: Is this title on the current desktop?
        title = msg.get("title", "")
        current_desktop = run_kdotool(["get_desktop"])

        # Search specifically on the active desktop
        local_match = run_kdotool(["search", "--desktop", current_desktop, "--name", title])
        send_message({"is_local": bool(local_match)})
