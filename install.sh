#!/usr/bin/env bash
# Installs the Cinnamon Transparent Panel extension for the current user.
#   ./install.sh           install (or update) and enable the extension
#   ./install.sh --remove  disable and remove the extension
# License: GNU GPL v3 or later - see the LICENSE file
set -euo pipefail

UUID="cinnamon-transparent-panel@ugeen65"
# Extensions doing the same things: keeping them enabled together doubles the effects.
DUPLICATES=("cinnamon-zoom-panel@ugeen65" "transparent-panels@germanfr")

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEST="$HOME/.local/share/cinnamon/extensions"
LOCALE_DIR="$HOME/.local/share/locale"

# Messages in Italian if the system language is Italian, otherwise in English.
if [[ "${LC_ALL:-${LC_MESSAGES:-${LANG:-}}}" == it* ]]; then
  M_ROOT="Non lanciarlo con sudo: eseguilo come utente normale."
  M_REMOVED="Estensione disattivata e rimossa. Il pannello torna come prima."
  M_PYTHON="Serve python3."
  M_NOTFOUND="Non trovo la cartella $UUID accanto a questo script."
  M_COPIED="Estensione copiata in"
  M_DISABLED="Ho disattivato '%s': fa le stesse cose e gli effetti si sarebbero sommati.\n"
  M_ENABLED="Estensione attivata."
  M_SETTINGS="Le regolazioni (opacità, ingrandimento, rimbalzo) sono in:
  Impostazioni di sistema → Estensioni → Cinnamon Transparent Panel → ingranaggio
Se non vedi cambiamenti, riavvia Cinnamon con Ctrl+Alt+Esc."
else
  M_ROOT="Do not run it with sudo: run it as a normal user."
  M_REMOVED="Extension disabled and removed. The panel is back as before."
  M_PYTHON="python3 is required."
  M_NOTFOUND="Cannot find the $UUID folder next to this script."
  M_COPIED="Extension copied to"
  M_DISABLED="Disabled '%s': it does the same things and the effects would add up.\n"
  M_ENABLED="Extension enabled."
  M_SETTINGS="Settings (opacity, magnification, bounce) are in:
  System Settings → Extensions → Cinnamon Transparent Panel → gear icon
If you see no change, restart Cinnamon with Ctrl+Alt+Esc."
fi

if [[ $EUID -eq 0 ]]; then
  echo "$M_ROOT" >&2
  exit 1
fi

# Adds or removes an extension from the list of enabled ones.
# Usage: extension add|remove UUID   -> prints "changed" if the list was modified
extension() {
  local current new
  current="$(gsettings get org.cinnamon enabled-extensions)"
  new="$(python3 - "$1" "$2" "$current" <<'PY'
import ast, sys
action, uuid, current = sys.argv[1], sys.argv[2], sys.argv[3]
current = current.replace("@as ", "")
items = ast.literal_eval(current) if current.strip() else []
if action == "add" and uuid not in items:
    items.append(uuid)
elif action == "remove":
    items = [x for x in items if x != uuid]
print(repr(items))
PY
)"
  if [[ "$new" != "$current" ]]; then
    gsettings set org.cinnamon enabled-extensions "$new"
    echo changed
  fi
}

# Compiles the translations (po/*.po) into ~/.local/share/locale, where Cinnamon
# looks for them. Done in Python so the gettext package is not needed.
install_translations() {
  local po lang
  for po in "$DIR/$UUID/po/"*.po; do
    [[ -f "$po" ]] || continue
    lang="$(basename "$po" .po)"
    mkdir -p "$LOCALE_DIR/$lang/LC_MESSAGES"
    python3 - "$po" "$LOCALE_DIR/$lang/LC_MESSAGES/$UUID.mo" <<'PY'
import ast, struct, sys

def parse(path):
    entries, key, cur, field = {}, None, None, None
    def flush():
        if key is not None and cur is not None:
            entries[key] = cur
    for line in open(path, encoding="utf-8"):
        line = line.strip()
        if line.startswith("msgid "):
            flush()
            key, cur, field = ast.literal_eval(line[6:]), None, "id"
        elif line.startswith("msgstr "):
            cur, field = ast.literal_eval(line[7:]), "str"
        elif line.startswith('"'):
            if field == "id":
                key += ast.literal_eval(line)
            elif field == "str":
                cur += ast.literal_eval(line)
    flush()
    return {k: v for k, v in entries.items() if v}

def write_mo(entries, path):
    keys = sorted(entries)
    ids = b"".join(k.encode() + b"\0" for k in keys)
    strs = b"".join(entries[k].encode() + b"\0" for k in keys)
    n = len(keys)
    start = 7 * 4 + 16 * n
    offsets, o_id, o_str = [], 0, 0
    for k in keys:
        a, b = k.encode(), entries[k].encode()
        offsets.append((len(a), start + o_id, len(b), start + len(ids) + o_str))
        o_id += len(a) + 1
        o_str += len(b) + 1
    out = struct.pack("Iiiiiii", 0x950412de, 0, n, 7 * 4, 7 * 4 + 8 * n, 0, 0)
    out += b"".join(struct.pack("ii", l, o) for l, o, _, _ in offsets)
    out += b"".join(struct.pack("ii", l, o) for _, _, l, o in offsets)
    open(path, "wb").write(out + ids + strs)

write_mo(parse(sys.argv[1]), sys.argv[2])
PY
  done
}

if [[ "${1:-}" == "--remove" || "${1:-}" == "--rimuovi" ]]; then
  extension remove "$UUID" >/dev/null
  rm -rf "${DEST:?}/$UUID"
  rm -f "$LOCALE_DIR"/*/LC_MESSAGES/"$UUID.mo"
  echo "$M_REMOVED"
  exit 0
fi

command -v python3 >/dev/null || { echo "$M_PYTHON" >&2; exit 1; }
[[ -f "$DIR/$UUID/extension.js" ]] || { echo "$M_NOTFOUND" >&2; exit 1; }

mkdir -p "$DEST"
# If it was already enabled, disable it while updating, then enable it again.
extension remove "$UUID" >/dev/null
rm -rf "${DEST:?}/$UUID"
cp -r "$DIR/$UUID" "$DEST/"
install_translations
echo "$M_COPIED $DEST/$UUID"

for d in "${DUPLICATES[@]}"; do
  if [[ "$(extension remove "$d")" == "changed" ]]; then
    # shellcheck disable=SC2059
    printf "$M_DISABLED" "$d"
  fi
done

sleep 1
extension add "$UUID" >/dev/null
echo "$M_ENABLED"
echo
echo "$M_SETTINGS"
