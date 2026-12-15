#!/usr/bin/env bash
# Installa l'estensione Cinnamon Transparent Panel per l'utente corrente.
#   ./install.sh            installa (o aggiorna) e attiva l'estensione
#   ./install.sh --rimuovi  disattiva e rimuove l'estensione
# Licenza: GNU GPL v3 o successiva - vedi il file LICENSE
set -euo pipefail

UUID="cinnamon-transparent-panel@ugeen65"
# Estensioni che fanno le stesse cose: tenerle attive insieme raddoppia gli effetti.
DOPPIONI=("cinnamon-zoom-panel@ugeen65" "transparent-panels@germanfr")

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEST="$HOME/.local/share/cinnamon/extensions"

if [[ $EUID -eq 0 ]]; then
  echo "Non lanciarlo con sudo: eseguilo come utente normale." >&2
  exit 1
fi

# Aggiunge o toglie un'estensione dall'elenco di quelle attive.
# Uso: estensione aggiungi|togli UUID   -> stampa "cambiato" se ha modificato l'elenco
estensione() {
  local attuali nuovo
  attuali="$(gsettings get org.cinnamon enabled-extensions)"
  nuovo="$(python3 - "$1" "$2" "$attuali" <<'PY'
import ast, sys
azione, uuid, attuali = sys.argv[1], sys.argv[2], sys.argv[3]
attuali = attuali.replace("@as ", "")
lista = ast.literal_eval(attuali) if attuali.strip() else []
if azione == "aggiungi" and uuid not in lista:
    lista.append(uuid)
elif azione == "togli":
    lista = [x for x in lista if x != uuid]
print(repr(lista))
PY
)"
  if [[ "$nuovo" != "$attuali" ]]; then
    gsettings set org.cinnamon enabled-extensions "$nuovo"
    echo cambiato
  fi
}

if [[ "${1:-}" == "--rimuovi" ]]; then
  estensione togli "$UUID" >/dev/null
  rm -rf "${DEST:?}/$UUID"
  echo "Estensione disattivata e rimossa. Il pannello torna come prima."
  exit 0
fi

command -v python3 >/dev/null || { echo "Serve python3." >&2; exit 1; }
[[ -f "$DIR/$UUID/extension.js" ]] || { echo "Non trovo la cartella $UUID accanto a questo script." >&2; exit 1; }

mkdir -p "$DEST"
# Se era già attiva la spegniamo durante l'aggiornamento, poi la riaccendiamo.
estensione togli "$UUID" >/dev/null
rm -rf "${DEST:?}/$UUID"
cp -r "$DIR/$UUID" "$DEST/"
echo "Estensione copiata in $DEST/$UUID"

for d in "${DOPPIONI[@]}"; do
  if [[ "$(estensione togli "$d")" == "cambiato" ]]; then
    echo "Ho disattivato '$d': fa le stesse cose e gli effetti si sarebbero sommati."
  fi
done

sleep 1
estensione aggiungi "$UUID" >/dev/null
echo "Estensione attivata."
echo
echo "Le regolazioni (opacità, ingrandimento, rimbalzo) sono in:"
echo "  Impostazioni di sistema → Estensioni → Cinnamon Transparent Panel → ingranaggio"
echo "Se non vedi cambiamenti, riavvia Cinnamon con Ctrl+Alt+Esc."
