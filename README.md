# cinnamon-transparent-panel

**[English](#english) · [Italiano](#italiano)**

![Desktop with the transparent panel](screenshots/desktop.jpg)

![The panel up close](screenshots/pannello.png)

---

## English

A Cinnamon extension (Linux Mint, LMDE) that does three things on the panel:

1. **Transparent panel** with **any theme**: the background keeps the colour of
   the current theme and becomes as transparent as you want. Theme files are not touched.
2. **Icons that magnify** when the mouse passes over them.
3. **Icons that bounce** when you launch an app from the panel and when an app asks for attention.

### Installation

```bash
git clone https://github.com/ugeen65/cinnamon-transparent-panel.git
cd cinnamon-transparent-panel
./install.sh
```

The script copies the extension to `~/.local/share/cinnamon/extensions/`, installs
its translations and enables it. No sudo needed. If you see no change, restart
Cinnamon with **Ctrl+Alt+Esc**.

If **Cinnamon-zoom (panel)** or **Transparent panels** were enabled, the script
disables them, because they do the same things and the effects would add up.

### Settings

**System Settings → Extensions → Cinnamon Transparent Panel → gear icon**

| Section          | What you can adjust                                                        |
|------------------|----------------------------------------------------------------------------|
| Transparency     | on/off, opacity from 0% (transparent) to 100% (as in the theme), line and shadow on the edge |
| Icons affected   | all panel icons, or apps only                                               |
| Magnification    | on/off, how much icons grow, how many nearby icons are affected, spreading nearby icons, speed |
| Bounce           | on app launch, when an app asks for attention, bounce height               |

Changes are applied immediately, also when you switch theme.

### How it works

- **Transparency**: the extension reads the panel background colour from the
  current theme and adds a style to the panel with the same colour and the chosen
  opacity. When you switch theme it reads the colour again. When you disable the
  extension the style is removed and the panel is exactly as before.
- **Magnification and bounce**: while the mouse is on the panel, each icon is
  hidden (still clickable in its place) and a copy is drawn in its place, which can
  be magnified and bounced without being clipped by the panel edges.

### Uninstall

```bash
./install.sh --remove
```

### Requirements

Cinnamon 5.8 or later (Linux Mint 21.2 or later, LMDE 6 or later),
`python3` (already installed on Linux Mint).

### Translations

The extension is in English, with an Italian translation in
`cinnamon-transparent-panel@ugeen65/po/it.po`. To add a language, copy that
file as `po/<language code>.po` and translate the `msgstr` lines.

### License

GPL-3.0 or later, see [LICENSE](LICENSE).

---

## Italiano

Un'estensione per Cinnamon (Linux Mint, LMDE) che fa tre cose sul pannello:

1. **Pannello trasparente**, con **qualunque tema**: lo sfondo mantiene il colore
   del tema in uso e diventa trasparente quanto vuoi. I file del tema non vengono toccati.
2. **Icone che si ingrandiscono** quando ci passi sopra con il mouse.
3. **Rimbalzo delle icone** quando avvii un'app dal pannello e quando un'app chiede attenzione.

### Installazione

```bash
git clone https://github.com/ugeen65/cinnamon-transparent-panel.git
cd cinnamon-transparent-panel
./install.sh
```

Lo script copia l'estensione in `~/.local/share/cinnamon/extensions/`, installa
la traduzione italiana e la attiva. Non serve sudo. Se non vedi subito i
cambiamenti, riavvia Cinnamon con **Ctrl+Alt+Esc**.

Se avevi attive **Cinnamon-zoom (pannello)** o **Transparent panels**, lo script le
disattiva, perché fanno le stesse cose e gli effetti si sommerebbero.

### Regolazioni

**Impostazioni di sistema → Estensioni → Cinnamon Transparent Panel → ingranaggio**

| Sezione         | Cosa puoi regolare                                                        |
|-----------------|---------------------------------------------------------------------------|
| Trasparenza     | attiva/disattiva, opacità da 0% (trasparente) a 100% (come il tema), linea e ombra sul bordo |
| Icone coinvolte | tutte le icone del pannello, oppure solo le app                           |
| Ingrandimento   | attiva/disattiva, quanto si ingrandiscono, quante icone vicine coinvolge, se allargare le vicine, velocità |
| Rimbalzo        | all'avvio di un'app, quando un'app chiede attenzione, altezza del salto   |

Le modifiche si vedono subito, anche quando cambi tema.

### Come funziona

- **Trasparenza**: l'estensione legge il colore di sfondo del pannello dal tema in uso
  e aggiunge al pannello uno stile con lo stesso colore e l'opacità scelta. Quando
  cambi tema rilegge il colore. Quando disattivi l'estensione lo stile viene tolto
  e il pannello torna esattamente come prima.
- **Ingrandimento e rimbalzo**: quando il mouse è sul pannello, ogni icona viene
  nascosta (resta cliccabile al suo posto) e al suo posto viene disegnata una copia
  che può essere ingrandita e fatta rimbalzare senza essere tagliata dai bordi del pannello.

### Disinstallazione

```bash
./install.sh --remove
```

(funziona anche `./install.sh --rimuovi`)

### Requisiti

Cinnamon 5.8 o successivo (Linux Mint 21.2 e successivi, LMDE 6 e successivi),
`python3` (già presente su Linux Mint).

### Traduzioni

L'estensione è in inglese, con la traduzione italiana in
`cinnamon-transparent-panel@ugeen65/po/it.po`. Per aggiungere una lingua, copia quel
file come `po/<codice lingua>.po` e traduci le righe `msgstr`.

### Licenza

GPL-3.0 o successiva, vedi [LICENSE](LICENSE).
