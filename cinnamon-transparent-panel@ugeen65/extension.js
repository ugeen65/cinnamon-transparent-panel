// Cinnamon Transparent Panel
// Copyright (C) 2026 ugeen65 - License: GNU GPL v3 or later
//
// 1. Transparency: the panel background keeps the colour of the current theme
//    with the chosen opacity. It works with any theme because it does not touch
//    the theme files: it adds a style to the panel and removes it when the
//    extension is disabled.
// 2. Icons magnify when the mouse passes over them.
// 3. Icons bounce when you launch an app or when an app asks for attention.
//
// How magnification and bounce work: while the mouse is on the panel, each icon
// is hidden (opacity 0, but still clickable in its place) and a copy
// (Clutter.Clone) is drawn on a layer above the panel. The copy can be magnified
// and bounced without being clipped by the edges of the panel or the applet.
// When the mouse leaves, the copies disappear and the original icons are shown again.

const Main = imports.ui.main;
const Settings = imports.ui.settings;
const { Clutter, Cinnamon, GLib, St } = imports.gi;

const GWL = 'grouped-window-list@cinnamon.org';
const LAUNCHERS = 'panel-launchers@cinnamon.org';
// Applets to leave alone: the cinnamon-zoom dock has its own zoom; separators and spacers are not icons.
const SKIP = ['cinnamon-zoom@ugeen65', 'separator@cinnamon.org', 'spacer@cinnamon.org'];

// Panel positions (as imports.ui.panel.PanelLoc).
const LOC_TOP = 0, LOC_BOTTOM = 1, LOC_LEFT = 2, LOC_RIGHT = 3;

const FRAME_MS = 16;
const BOUNCE_PERIOD = 500;

let cfg = null;          // settings values
let settings = null;
let controllers = [];
let globalSignals = [];
let rebuildId = 0;
let tracker = null;
let themeChangedId = 0;
let themeIdleId = 0;

function bell(t) {
    t = Math.abs(t);
    if (t >= 1) return 0;
    return (Math.cos(Math.PI * t) + 1) / 2;
}

function easeOutQuad(t) {
    return t * (2 - t);
}

function now() {
    return GLib.get_monotonic_time() / 1000;
}

function editMode() {
    return global.settings.get_boolean('panel-edit-mode');
}

function taskbarWindows(app) {
    return app.get_windows().filter(w => !w.is_skip_taskbar());
}

function findNamed(actor, name, out) {
    for (const child of actor.get_children()) {
        if (child.name === name) {
            if (child.visible) out.push(child);
        } else {
            findNamed(child, name, out);
        }
    }
}

// Colour used if the theme gives the panel no background colour
// (for example if it uses an image): black.
const FALLBACK_RGB = [0, 0, 0];

class PanelLook {
    constructor(actor) {
        this.pa = actor;
        // Style already on the panel (set by Cinnamon or by others):
        // we keep it and add ours.
        this.original = actor.get_style();
        this.apply();
    }

    apply() {
        // First remove our style, so we read the real theme colour.
        this.pa.set_style(this.original);
        if (!cfg.transparencyEnabled) return;

        let rgb = FALLBACK_RGB;
        try {
            const bg = this.pa.get_theme_node().get_background_color();
            if (bg && bg.alpha > 0) rgb = [bg.red, bg.green, bg.blue];
        } catch (e) { /* theme not loaded yet: use the fallback colour */ }

        const alpha = Math.max(0, Math.min(100, cfg.panelOpacity)) / 100;
        let style = `background-color: rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha.toFixed(2)});` +
            ' background-image: none; background-gradient-direction: none; border-image: none;';
        if (cfg.removeBorder) style += ' box-shadow: none; border: none;';
        this.pa.set_style((this.original ? this.original + ' ' : '') + style);
    }

    destroy() {
        try { this.pa.set_style(this.original); } catch (e) { /* panel already destroyed */ }
    }
}

class PanelZoom {
    constructor(panel) {
        this.panel = panel;
        // In recent versions the panel is itself an actor, before it was panel.actor.
        this.pa = panel.actor || panel;
        this.loc = panel.panelPosition;
        this.vertical = this.loc === LOC_LEFT || this.loc === LOC_RIGHT;
        this.fx = new Map();     // original actor -> effect state
        this.items = [];
        this.progress = 0;       // 0 = no zoom, 1 = full zoom
        this.target = 0;
        this.lastTick = 0;
        this.timerId = 0;

        this.overlay = new Clutter.Actor({ reactive: false });
        this._raiseOverlay();

        this.capturedId = this.pa.connect('captured-event', (a, e) => this._onEvent(e));
        this.look = new PanelLook(this.pa);
    }

    _raiseOverlay() {
        const parent = this.pa.get_parent();
        if (!parent) return;
        if (this.overlay.get_parent() !== parent) {
            if (this.overlay.get_parent()) this.overlay.get_parent().remove_child(this.overlay);
            parent.insert_child_above(this.overlay, this.pa);
        } else {
            parent.set_child_above_sibling(this.overlay, this.pa);
        }
    }

    _onEvent(event) {
        if (editMode()) return Clutter.EVENT_PROPAGATE;
        const type = event.type();
        if (type === Clutter.EventType.MOTION || type === Clutter.EventType.ENTER) {
            if (cfg.zoomEnabled && this.target !== 1) {
                this.items = this._collectItems();
                this.target = 1;
                this._raiseOverlay();
                this._startLoop();
            }
        } else if (type === Clutter.EventType.BUTTON_PRESS && event.get_button() === 1) {
            // We use the press, not the release: panel icons "grab" the mouse
            // on press (for dragging) and the release does not pass through here.
            this._onClick(event);
        }
        return Clutter.EVENT_PROPAGATE;
    }

    // The panel icons, in order along the panel.
    _collectItems() {
        const out = [];
        const zones = [this.panel._leftBox, this.panel._centerBox, this.panel._rightBox];
        for (const zone of zones) {
            if (!zone) continue;
            for (const actor of zone.get_children()) {
                if (!actor.visible) continue;
                const applet = actor._applet || actor._delegate;
                const uuid = applet ? applet._uuid : null;
                if (SKIP.includes(uuid)) continue;
                if (uuid === GWL) {
                    findNamed(actor, 'appButton', out);
                } else if (uuid === LAUNCHERS && applet.myactor) {
                    applet.myactor.get_children().forEach(c => { if (c.visible) out.push(c); });
                } else if (cfg.target === 'all') {
                    out.push(actor);
                }
            }
        }
        const center = a => {
            const [x, y] = a.get_transformed_position();
            const [w, h] = a.get_transformed_size();
            return this.vertical ? y + h / 2 : x + w / 2;
        };
        return out
            .filter(a => a.mapped && a.width > 0 && a.height > 0)
            .map(a => [a, center(a)])
            .sort((p, q) => p[1] - q[1])
            .map(p => p[0]);
    }

    _getFx(actor) {
        let f = this.fx.get(actor);
        if (!f) {
            f = { scale: 1, shift: 0, bounce: null, clone: null, opacity: 255 };
            f.destroyId = actor.connect('destroy', () => {
                if (f.clone) f.clone.destroy();
                f.clone = null;
                this.fx.delete(actor);
            });
            this.fx.set(actor, f);
        }
        return f;
    }

    _release(actor, f) {
        if (f.clone) {
            f.clone.destroy();
            f.clone = null;
            actor.opacity = f.opacity;
        }
    }

    bounce(actor, count, stopWhen) {
        if (!cfg) return;
        const f = this._getFx(actor);
        if (f.bounce) return;
        f.bounce = { start: now(), count, stopWhen, period: 0 };
        this._raiseOverlay();
        this._startLoop();
    }

    _onClick(event) {
        if (!cfg.bounceLaunch) return;
        const [ex, ey] = event.get_coords();
        const a = this._collectItems().find(item => {
            const [x, y] = item.get_transformed_position();
            const [w, h] = item.get_transformed_size();
            return ex >= x && ex < x + w && ey >= y && ey < y + h;
        });
        if (!a || !a._delegate) return;
        const d = a._delegate;
        if (d.groupState && d.groupState.app) {
            // Grouped window list: bounce only if the app has no windows yet.
            const app = d.groupState.app;
            if (taskbarWindows(app).length === 0)
                this.bounce(a, 6, () => taskbarWindows(app).length > 0);
        } else if (d.appinfo) {
            // Launcher: we don't know when the window appears, two bounces are enough.
            this.bounce(a, 2, null);
        }
    }

    findAppItem(app) {
        const out = [];
        for (const zone of [this.panel._leftBox, this.panel._centerBox, this.panel._rightBox])
            if (zone) findNamed(zone, 'appButton', out);
        return out.find(a => a._delegate && a._delegate.groupState &&
            a._delegate.groupState.app === app) || null;
    }

    _startLoop() {
        if (this.timerId) return;
        this.lastTick = now();
        this.timerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, FRAME_MS, () => this._tick());
    }

    _pointerInside() {
        const [px, py] = global.get_pointer();
        const [x, y] = this.pa.get_transformed_position();
        const [w, h] = this.pa.get_transformed_size();
        return px >= x && px < x + w && py >= y && py < y + h;
    }

    _tick() {
        const t = now();
        const dt = t - this.lastTick;
        this.lastTick = t;

        if (!cfg.zoomEnabled || editMode() || !this._pointerInside())
            this.target = 0;

        const duration = Math.max(1, cfg.zoomDuration);
        const step = cfg.zoomDuration > 0 ? dt / duration : 1;
        if (this.progress < this.target) this.progress = Math.min(this.target, this.progress + step);
        else if (this.progress > this.target) this.progress = Math.max(this.target, this.progress - step);

        this._computeZoom();
        const bouncing = this._computeBounces(t);
        this._render();

        if (this.progress === 0 && this.target === 0 && !bouncing) {
            this.timerId = 0;
            this.items = [];
            return GLib.SOURCE_REMOVE;
        }
        return GLib.SOURCE_CONTINUE;
    }

    _computeZoom() {
        const items = this.items.filter(a => a.mapped);
        const p = easeOutQuad(this.progress);
        if (!items.length) return;

        const [px, py] = global.get_pointer();
        const pointer = this.vertical ? py : px;
        const geo = items.map(a => {
            const [x, y] = a.get_transformed_position();
            const [w, h] = a.get_transformed_size();
            return this.vertical ? { center: y + h / 2, size: h } : { center: x + w / 2, size: w };
        });
        // Use the panel thickness as the size of an icon.
        const [pw, ph] = this.pa.get_transformed_size();
        const iconSize = this.vertical ? pw : ph;
        const range = Math.max(1, cfg.zoomRange) * iconSize;

        const scales = geo.map(g => 1 + (cfg.zoomFactor - 1) * p * bell((pointer - g.center) / range));
        const extras = scales.map((s, i) => cfg.zoomSpread ? (s - 1) * Math.min(geo[i].size, iconSize) : 0);
        const total = extras.reduce((a, b) => a + b, 0);
        let before = 0;
        items.forEach((actor, i) => {
            const f = this._getFx(actor);
            // Wide items (e.g. the clock) grow as much as an icon, not in proportion.
            const size = geo[i].size;
            f.scale = size > iconSize * 1.5 ? 1 + (scales[i] - 1) * iconSize / size : scales[i];
            // The shift stays local: distant icons (e.g. the other half of the panel) do not move.
            const local = bell((pointer - geo[i].center) / (range * 2));
            f.shift = (before + extras[i] / 2 - total / 2) * local;
            before += extras[i];
        });
        // Icons no longer in the zoom: back to normal.
        for (const [actor, f] of this.fx) {
            if (!items.includes(actor)) {
                f.scale = 1;
                f.shift = 0;
            }
        }
    }

    _computeBounces(t) {
        let any = false;
        for (const [actor, f] of this.fx) {
            const b = f.bounce;
            if (!b) continue;
            const elapsed = t - b.start;
            const period = Math.floor(elapsed / BOUNCE_PERIOD);
            if (period !== b.period) {
                b.period = period;
                if (period >= b.count || (b.stopWhen && b.stopWhen())) {
                    f.bounce = null;
                    f.offset = 0;
                    continue;
                }
            }
            const phase = (elapsed % BOUNCE_PERIOD) / BOUNCE_PERIOD;
            const [w, h] = actor.get_transformed_size();
            const size = this.vertical ? w : h;
            f.offset = size * cfg.bounceHeight * Math.sin(Math.PI * phase);
            any = true;
        }
        return any;
    }

    _render() {
        const sign = (this.loc === LOC_BOTTOM || this.loc === LOC_RIGHT) ? -1 : 1;
        let pivot;
        switch (this.loc) {
        case LOC_TOP: pivot = [0.5, 0]; break;
        case LOC_LEFT: pivot = [0, 0.5]; break;
        case LOC_RIGHT: pivot = [1, 0.5]; break;
        default: pivot = [0.5, 1]; break;
        }

        const shown = [];
        for (const [actor, f] of this.fx) {
            const offset = f.bounce ? (f.offset || 0) * sign : 0;
            const active = f.scale > 1.001 || Math.abs(f.shift) > 0.5 || f.bounce;
            if (!active || !actor.mapped) {
                this._release(actor, f);
                if (!actor.mapped) f.bounce = null;
                continue;
            }
            if (!f.clone) {
                f.clone = new Clutter.Clone({ source: actor, reactive: false });
                this.overlay.add_child(f.clone);
                f.opacity = actor.opacity;
                actor.opacity = 0;   // still clickable, but we only see it in the copy
            }
            const [x, y] = actor.get_transformed_position();
            const [w, h] = actor.get_transformed_size();
            f.clone.set_size(w, h);
            f.clone.set_pivot_point(pivot[0], pivot[1]);
            f.clone.set_scale(f.scale, f.scale);
            if (this.vertical) f.clone.set_position(x + offset, y + f.shift);
            else f.clone.set_position(x + f.shift, y + offset);
            shown.push(f);
        }
        // The biggest icon goes on top of the others.
        shown.sort((a, b) => a.scale - b.scale)
            .forEach(f => this.overlay.set_child_above_sibling(f.clone, null));
    }

    destroy() {
        if (this.timerId) GLib.source_remove(this.timerId);
        this.timerId = 0;
        try { this.pa.disconnect(this.capturedId); } catch (e) { /* panel already destroyed */ }
        for (const [actor, f] of this.fx) {
            this._release(actor, f);
            try { actor.disconnect(f.destroyId); } catch (e) { /* already destroyed */ }
        }
        this.fx.clear();
        this.overlay.destroy();
        this.look.destroy();
    }
}

function buildControllers() {
    controllers.forEach(c => c.destroy());
    controllers = Main.getPanels().filter(p => p).map(p => new PanelZoom(p));
}

function queueRebuild() {
    if (rebuildId) GLib.source_remove(rebuildId);
    // Give Cinnamon time to recreate the panels.
    rebuildId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1000, () => {
        rebuildId = 0;
        buildControllers();
        return GLib.SOURCE_REMOVE;
    });
}

function applyLook() {
    controllers.forEach(c => c.look.apply());
}

// When the theme changes, the new panel colour is ready only after a moment.
function onThemeChanged() {
    if (themeIdleId) GLib.source_remove(themeIdleId);
    themeIdleId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 300, () => {
        themeIdleId = 0;
        applyLook();
        return GLib.SOURCE_REMOVE;
    });
}

function onAttention(display, win) {
    if (!cfg.bounceUrgent || !win || win.has_focus()) return;
    const app = tracker.get_window_app(win);
    if (!app) return;
    for (const c of controllers) {
        const item = c.findAppItem(app);
        if (item) c.bounce(item, 3, () => win.has_focus());
    }
}

function connectGlobal(obj, name, cb) {
    globalSignals.push([obj, obj.connect(name, cb)]);
}

function init(metadata) {
    cfg = {};
    settings = new Settings.ExtensionSettings(cfg, metadata.uuid);
    settings.bind('transparency-enabled', 'transparencyEnabled', applyLook);
    settings.bind('panel-opacity', 'panelOpacity', applyLook);
    settings.bind('remove-border', 'removeBorder', applyLook);
    settings.bind('target', 'target');
    settings.bind('zoom-enabled', 'zoomEnabled');
    settings.bind('zoom-factor', 'zoomFactor');
    settings.bind('zoom-range', 'zoomRange');
    settings.bind('zoom-spread', 'zoomSpread');
    settings.bind('zoom-duration', 'zoomDuration');
    settings.bind('bounce-launch', 'bounceLaunch');
    settings.bind('bounce-urgent', 'bounceUrgent');
    settings.bind('bounce-height', 'bounceHeight');
}

function enable() {
    tracker = Cinnamon.WindowTracker.get_default();
    buildControllers();
    connectGlobal(global.settings, 'changed::panels-enabled', queueRebuild);
    connectGlobal(global.settings, 'changed::panels-height', queueRebuild);
    connectGlobal(global.display, 'window-demands-attention', onAttention);
    connectGlobal(global.display, 'window-marked-urgent', onAttention);
    const ctx = St.ThemeContext.get_for_stage(global.stage);
    themeChangedId = ctx.connect('changed', onThemeChanged);
}

function disable() {
    if (rebuildId) GLib.source_remove(rebuildId);
    rebuildId = 0;
    if (themeIdleId) GLib.source_remove(themeIdleId);
    themeIdleId = 0;
    if (themeChangedId) St.ThemeContext.get_for_stage(global.stage).disconnect(themeChangedId);
    themeChangedId = 0;
    globalSignals.forEach(([obj, id]) => obj.disconnect(id));
    globalSignals = [];
    controllers.forEach(c => c.destroy());
    controllers = [];
}
