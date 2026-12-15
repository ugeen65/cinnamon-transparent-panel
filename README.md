# cinnamon-transparent-panel

Un'estensione per Cinnamon (Linux Mint, LMDE) che fa tre cose sul pannello:

1. **Pannello trasparente**, con **qualunque tema**: lo sfondo mantiene il colore
   del tema in uso e diventa trasparente quanto vuoi. I file del tema non vengono toccati.
2. **Icone che si ingrandiscono** quando ci passi sopra con il mouse.
3. **Rimbalzo delle icone** quando avvii un'app dal pannello e quando un'app chiede attenzione.

![Desktop con il pannello trasparente](screenshots/desktop.jpg)

Il pannello da vicino, con un'icona ingrandita al passaggio del mouse:

![Pannello trasparente](screenshots/pannello.png)

## Installazione

```bash
git clone https://github.com/ugeen65/cinnamon-transparent-panel.git
cd cinnamon-transparent-panel
./install.sh
```

Lo script copia l'estensione in `~/.local/share/cinnamon/extensions/` e la attiva.
Non serve sudo. Se non vedi subito i cambiamenti, riavvia Cinnamon con **Ctrl+Alt+Esc**.

Se avevi attive **Cinnamon-zoom (pannello)** o **Transparent panels**, lo script le
disattiva, perché fanno le stesse cose e gli effetti si sommerebbero.

## Regolazioni

**Impostazioni di sistema → Estensioni → Cinnamon Transparent Panel → ingranaggio**

| Sezione         | Cosa puoi regolare                                                        |
|-----------------|---------------------------------------------------------------------------|
| Trasparenza     | attiva/disattiva, opacità da 0% (trasparente) a 100% (come il tema), linea e ombra sul bordo |
| Icone coinvolte | tutte le icone del pannello, oppure solo le app                           |
| Ingrandimento   | attiva/disattiva, quanto si ingrandiscono, quante icone vicine coinvolge, se allargare le vicine, velocità |
| Rimbalzo        | all'avvio di un'app, quando un'app chiede attenzione, altezza del salto   |

Le modifiche si vedono subito, anche quando cambi tema.

## Come funziona

- **Trasparenza**: l'estensione legge il colore di sfondo del pannello dal tema in uso
  e aggiunge al pannello uno stile con lo stesso colore e l'opacità scelta. Quando
  cambi tema rilegge il colore. Quando disattivi l'estensione lo stile viene tolto
  e il pannello torna esattamente come prima.
- **Ingrandimento e rimbalzo**: quando il mouse è sul pannello, ogni icona viene
  nascosta (resta cliccabile al suo posto) e al suo posto viene disegnata una copia
  che può essere ingrandita e fatta rimbalzare senza essere tagliata dai bordi del pannello.

## Disinstallazione

```bash
./install.sh --rimuovi
```

## Requisiti

Cinnamon 5.8 o successivo (Linux Mint 21.2 e successivi, LMDE 6 e successivi),
`python3` (già presente su Linux Mint).

## Licenza

GPL-3.0 o successiva, vedi [LICENSE](LICENSE).
