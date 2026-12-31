// Charts of the project page, drawn as SVG from js/chart_data.js (MEMOWRIST_DATA).
// A chart is a <div data-chart="..."> in index.html:
//   data-chart="robustness"                 the eight line panels (camera rotation and floor height per group)
//   data-chart="glyph"                      four bar panels (backbone x Easy / Hard)
//   data-chart="real"                       success on the real robot per layout category;
//                                           data-cats="4,5" limits it to these categories, data-all="0" hides "All"
//   data-chart="transfer"                   the policies trained in simulation: tested in simulation and on the real robot
//   data-chart="layouts"                    object positions in LIBERO-Object and LIBERO-RAND
// Charts are drawn at the pixel width of their container and drawn again when it changes, so text keeps its size.
(function () {
    const DATA = window.MEMOWRIST_DATA;
    if (!DATA) return;
    const NS = 'http://www.w3.org/2000/svg';
    const INK = '#1e293b', SOFT = '#475569', AXIS = '#94a3b8', GRID = '#e2e8f0', SURFACE = '#ffffff';
    const ORANGE = '#eb6834', GREEN = '#1baf7a', SLATE = '#64748b';
    // Bars follow the colors of the page: NVIDIA green for ours (a deep green for the second of our policies, a light green
    // for the same policy in simulation) and grays for the other policies.
    const NV_GREEN = '#76b900', NV_GREEN_DEEP = '#2f5c00', NV_GREEN_LIGHT = '#cfe6a0', GRAY_LIGHT = '#a3a8ae', GRAY_DARK = '#3f4348';

    // Line series: one hue per group; inside a group the methods differ by shade, marker and dash.
    const LINES = {
        flexpi: { name: 'Flex-π', color: '#4a3bb5', marker: 'diamond' },
        imagewam: { name: 'ImageWAM', color: '#a89cf0', marker: 'square' },
        molmoact2: { name: 'MolmoAct2', color: '#104281', marker: 'square' },
        internvla: { name: 'InternVLA-A1.5', color: '#2a78d6', marker: 'triangle' },
        abotm0: { name: 'ABot-M0', color: '#86b6ef', marker: 'diamond' },
        pi05_ours: { name: 'Ours', color: ORANGE, marker: 'circle', ours: true },
        pi05_ext: { name: 'Wrist + Ext.', color: ORANGE, marker: 'circle' },
        pi05_wrist: { name: 'Wrist', color: SLATE, marker: 'square', dotted: true },
        pm_ours: { name: 'Ours', color: GREEN, marker: 'triangle', ours: true },
        pm_ext: { name: 'Wrist + Ext.', sub: '(w/ GT pointmaps)', color: GREEN, marker: 'triangle' },
        pm_wrist: { name: 'Wrist', sub: '(w/ GT pointmaps)', color: SLATE, marker: 'square', dotted: true },
    };
    // Where the legend sits inside each line panel (it covers no curve there): b = bottom, t = top; l, c, r.
    const LEGEND_AT = { 'WAM camera': 'tr', 'WAM height': 'bc', 'VLA camera': 'tr', 'VLA height': 'bc' };
    const BARS = {
        wrist: { name: 'Wrist', color: GRAY_LIGHT },
        ext: { name: 'Wrist + Ext.', color: GRAY_DARK },
        ours: { name: 'Ours', color: NV_GREEN },
        pi05_wrist: { name: 'π0.5 (wrist)', color: GRAY_LIGHT },
        pi05_ours: { name: 'Ours (π0.5)', color: NV_GREEN },
        pm_ours: { name: 'Ours (PointmapVLA)', color: NV_GREEN_DEEP },
    };
    const ROLES = {
        target: { name: 'Target', color: '#287b50' },
        basket: { name: 'Basket', color: '#c34343' },
        distractor: { name: 'Distractor', color: '#89939b' },
    };

    function svg(tag, attrs, parent) {
        const node = document.createElementNS(NS, tag);
        for (const key in attrs) node.setAttribute(key, attrs[key]);
        if (parent) parent.appendChild(node);
        return node;
    }
    function html(tag, cls, parent, text) {
        const node = document.createElement(tag);
        if (cls) node.className = cls;
        if (text !== undefined) node.textContent = text;
        if (parent) parent.appendChild(node);
        return node;
    }
    function label(parent, x, y, text, opts) {
        const o = Object.assign({ size: 11, anchor: 'middle', fill: SOFT, weight: 400 }, opts || {});
        const node = svg('text', { x: x, y: y, 'font-size': o.size, 'text-anchor': o.anchor, fill: o.fill, 'font-weight': o.weight }, parent);
        node.textContent = text;
        return node;
    }
    function marker(parent, kind, x, y, r, color, filled) {
        const a = { fill: filled ? color : SURFACE, stroke: filled ? SURFACE : color, 'stroke-width': filled ? 1.5 : 1.8 };
        if (kind === 'circle') return svg('circle', Object.assign({ cx: x, cy: y, r: r }, a), parent);
        if (kind === 'square') return svg('rect', Object.assign({ x: x - r * 0.9, y: y - r * 0.9, width: r * 1.8, height: r * 1.8 }, a), parent);
        const pts = kind === 'diamond'
            ? [[x, y - r * 1.25], [x + r * 1.1, y], [x, y + r * 1.25], [x - r * 1.1, y]]
            : [[x, y - r * 1.2], [x + r * 1.15, y + r * 0.9], [x - r * 1.15, y + r * 0.9]];
        return svg('polygon', Object.assign({ points: pts.map((p) => p.join(',')).join(' ') }, a), parent);
    }
    function dash(style) {
        return style.ours ? null : (style.dotted ? '1.5 4' : '6 4');
    }
    function tooltip(host) {
        const tip = html('div', 'chart-tip', host);
        tip.hidden = true;
        return {
            show(x, y, build) {
                tip.textContent = '';
                build(tip);
                tip.hidden = false;
                const w = tip.offsetWidth, h = tip.offsetHeight, W = host.clientWidth;
                tip.style.left = Math.max(0, Math.min(W - w, x + 12 > W - w ? x - w - 12 : x + 12)) + 'px';
                tip.style.top = Math.max(0, y - h - 8) + 'px';
            },
            hide() { tip.hidden = true; },
        };
    }
    function tipRow(tip, color, name, value, bold) {
        const row = html('div', 'chart-tip-row', tip);
        const sw = html('span', 'chart-swatch', row);
        sw.style.background = color;
        html('span', bold ? 'font-semibold' : '', row, name);
        html('span', 'chart-tip-value', row, value);
    }
    function legendRow(host, entries) {
        const row = html('div', 'chart-legend', host);
        entries.forEach((e) => {
            const item = html('span', 'chart-legend-item', row);
            (e.colors || [e.color]).forEach((color) => {
                const sw = html('span', 'chart-swatch' + (e.shape === 'diamond' ? ' diamond' : (e.shape === 'dot' ? ' dot' : '')), item);
                sw.style.background = color;
            });
            html('span', e.bold ? 'font-semibold' : '', item, e.name);
        });
        return row;
    }
    function redrawOnResize(host, draw) {
        let width = 0;
        const run = () => {
            const w = host.clientWidth;
            if (w && Math.abs(w - width) > 1) { width = w; draw(w); }
        };
        run();
        if (window.ResizeObserver) new ResizeObserver(run).observe(host); else window.addEventListener('resize', run);
    }

    // ---------------------------------------------------------------- line panels
    function linePanel(host, panel, xs) {
        host.classList.add('chart-panel');
        redrawOnResize(host, (W) => {
            host.textContent = '';
            const H = Math.round(Math.min(250, Math.max(200, W * 0.8)));
            const m = { l: 34, r: 12, t: 26, b: 42 };
            const pw = W - m.l - m.r, ph = H - m.t - m.b;
            const pad = (xs[xs.length - 1] - xs[0]) * 0.05;
            const X = (v) => m.l + (v - xs[0] + pad) / (xs[xs.length - 1] - xs[0] + 2 * pad) * pw;
            const Y = (v) => m.t + (1 - v / 100) * ph;
            const root = svg('svg', { width: W, height: H, role: 'img', 'aria-label': panel.title + ': success rate (%) against ' + (panel.x === 'camera' ? 'external-camera rotation' : 'floor-height change') }, host);
            label(root, m.l + pw / 2, 15, panel.title, { size: 13, fill: INK, weight: 700 });
            [0, 25, 50, 75, 100].forEach((v) => {
                svg('line', { x1: m.l, x2: m.l + pw, y1: Y(v), y2: Y(v), stroke: GRID, 'stroke-width': 1 }, root);
                label(root, m.l - 6, Y(v) + 4, String(v), { anchor: 'end' });
            });
            if (panel.x === 'height') svg('line', { x1: X(0), x2: X(0), y1: m.t, y2: m.t + ph, stroke: AXIS, 'stroke-width': 1, 'stroke-dasharray': '2 3' }, root);
            svg('line', { x1: m.l, x2: m.l + pw, y1: Y(0), y2: Y(0), stroke: AXIS, 'stroke-width': 1 }, root);
            xs.forEach((v) => label(root, X(v), Y(0) + 15, panel.x === 'height' && v > 0 ? '+' + v : String(v).replace('-', '−')));
            label(root, m.l + pw / 2, H - 6, panel.x === 'camera' ? 'External camera rotation (°)' : 'Floor height change (cm)', { fill: INK });

            const order = panel.series.slice().sort((a, b) => (LINES[a.key].ours ? 1 : 0) - (LINES[b.key].ours ? 1 : 0));
            order.forEach((s) => {
                const st = LINES[s.key], g = svg('g', {}, root);
                const shown = s.flat ? [0] : xs.map((_, i) => i);
                shown.forEach((i) => {
                    const x = X(xs[i]), lo = Y(Math.max(0, s.mean[i] - s.sd[i])), hi = Y(Math.min(100, s.mean[i] + s.sd[i]));
                    svg('path', { d: `M${x},${lo}V${hi}M${x - 3},${lo}h6M${x - 3},${hi}h6`, stroke: st.color, 'stroke-width': 1, opacity: 0.7, fill: 'none' }, g);
                });
                const a = { d: 'M' + xs.map((v, i) => X(v) + ',' + Y(s.mean[i])).join('L'), fill: 'none', stroke: st.color, 'stroke-width': st.ours ? 2.5 : 2, 'stroke-linejoin': 'round' };
                if (dash(st)) a['stroke-dasharray'] = dash(st);
                svg('path', a, g);
                shown.forEach((i) => marker(g, st.marker, X(xs[i]), Y(s.mean[i]), 4, st.color, !!st.ours));
            });

            // legend inside the panel
            const at = LEGEND_AT[panel.title + ' ' + panel.x] || 'bl';
            const lh = 15, sh = 12;
            const heights = panel.series.map((s) => lh + (LINES[s.key].sub ? sh : 0));
            const total = heights.reduce((a, b) => a + b, 0);
            const lw = Math.max.apply(null, panel.series.map((s) => 34 + Math.max(LINES[s.key].name.length * 5.9, (LINES[s.key].sub || '').length * 5.2)));
            const lx = at[1] === 'l' ? m.l + 6 : (at[1] === 'r' ? m.l + pw - lw - 2 : m.l + (pw - lw) / 2);
            const ly = at[0] === 't' ? m.t + 6 : m.t + ph - total - 5;
            const lg = svg('g', {}, root);
            svg('rect', { x: lx - 4, y: ly - 3, width: lw + 6, height: total + 4, fill: SURFACE, opacity: 0.8, rx: 3 }, lg);
            let top = ly;
            panel.series.forEach((s, i) => {
                const st = LINES[s.key], y = top + 7;
                const a = { x1: lx, x2: lx + 24, y1: y, y2: y, stroke: st.color, 'stroke-width': st.ours ? 2.5 : 2 };
                if (dash(st)) a['stroke-dasharray'] = dash(st);
                svg('line', a, lg);
                marker(lg, st.marker, lx + 12, y, 3.5, st.color, !!st.ours);
                label(lg, lx + 30, y + 4, st.name, { anchor: 'start', fill: INK, weight: st.ours ? 700 : 400 });
                if (st.sub) label(lg, lx + 30, y + 4 + sh, st.sub, { anchor: 'start', size: 10 });
                top += heights[i];
            });

            // hover: crosshair at the nearest x and the values of all series
            const cross = svg('line', { y1: m.t, y2: m.t + ph, stroke: SOFT, 'stroke-width': 1, visibility: 'hidden' }, root);
            const dots = svg('g', { visibility: 'hidden' }, root);
            const tip = tooltip(host);
            const hit = svg('rect', { x: m.l, y: m.t, width: pw, height: ph, fill: 'transparent' }, root);
            const move = (ev) => {
                const box = root.getBoundingClientRect(), px = ev.clientX - box.left;
                let k = 0;
                xs.forEach((v, i) => { if (Math.abs(X(v) - px) < Math.abs(X(xs[k]) - px)) k = i; });
                cross.setAttribute('x1', X(xs[k])); cross.setAttribute('x2', X(xs[k])); cross.setAttribute('visibility', 'visible');
                dots.textContent = ''; dots.setAttribute('visibility', 'visible');
                panel.series.forEach((s) => svg('circle', { cx: X(xs[k]), cy: Y(s.mean[k]), r: 5, fill: LINES[s.key].color, stroke: SURFACE, 'stroke-width': 2 }, dots));
                tip.show(X(xs[k]), ev.clientY - box.top, (t) => {
                    html('div', 'chart-tip-title', t, panel.x === 'camera' ? 'Camera rotated by ' + xs[k] + '°' : 'Floor ' + (xs[k] > 0 ? '+' : '') + String(xs[k]).replace('-', '−') + ' cm');
                    panel.series.slice().sort((a, b) => b.mean[k] - a.mean[k]).forEach((s) => {
                        const st = LINES[s.key];
                        tipRow(t, st.color, st.name + (st.sub ? ' ' + st.sub : ''), s.mean[k].toFixed(1) + ' ± ' + s.sd[k].toFixed(1), st.ours);
                    });
                });
            };
            const leave = () => { cross.setAttribute('visibility', 'hidden'); dots.setAttribute('visibility', 'hidden'); tip.hide(); };
            hit.addEventListener('pointermove', move);
            hit.addEventListener('pointerleave', leave);
        });
    }
    function robustness(host) {
        const d = DATA.robustness;
        const grid = html('div', 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-2 gap-y-6', host);
        d.panels.forEach((p) => linePanel(html('div', '', grid), p, p.x === 'camera' ? d.angles : d.heights));
    }

    // ---------------------------------------------------------------- grouped bars
    // spec: { title, groups: [[line, line]], series: [{ name, color (or colors per group), values, labels, tips }], divider: index or -1, maxBar }
    function barPanel(host, spec) {
        host.classList.add('chart-panel');
        redrawOnResize(host, (W) => {
            host.textContent = '';
            const lines = Math.max.apply(null, spec.groups.map((g) => g.length));
            const m = { l: 34, r: 8, t: spec.title ? 42 : 24, b: 12 + lines * 15 };
            const H = 170 + m.t + m.b, pw = W - m.l - m.r, ph = H - m.t - m.b;
            const n = spec.groups.length, k = spec.series.length;
            const slot = pw / n, gap = 2;
            const bw = Math.min(spec.maxBar || 34, (slot * 0.78 - gap * (k - 1)) / k);
            const Y = (v) => m.t + (1 - v / 100) * ph;
            const root = svg('svg', { width: W, height: H, role: 'img', 'aria-label': (spec.title || 'Success rate') + ' (%)' }, host);
            if (spec.title) label(root, m.l + pw / 2, 15, spec.title, { size: 13, fill: INK, weight: 700 });
            [0, 25, 50, 75, 100].forEach((v) => {
                svg('line', { x1: m.l, x2: m.l + pw, y1: Y(v), y2: Y(v), stroke: GRID, 'stroke-width': 1 }, root);
                label(root, m.l - 6, Y(v) + 4, String(v), { anchor: 'end' });
            });
            if (spec.divider > 0) svg('line', { x1: m.l + slot * spec.divider, x2: m.l + slot * spec.divider, y1: m.t - 4, y2: H - 4, stroke: AXIS, 'stroke-width': 1, 'stroke-dasharray': '2 3' }, root);
            const tip = tooltip(host);
            spec.groups.forEach((group, gi) => {
                const cx = m.l + slot * (gi + 0.5), x0 = cx - (k * bw + (k - 1) * gap) / 2;
                group.forEach((text, li) => label(root, cx, m.t + ph + 17 + li * 15, text, { size: 12, fill: INK }));
                spec.series.forEach((s, si) => {
                    const v = s.values[gi], x = x0 + si * (bw + gap), y = Y(v), h = Math.max(0, Y(0) - y), r = Math.min(4, h, bw / 2);
                    const color = s.colors ? s.colors[gi] : s.color;
                    const bar = svg('path', { d: `M${x},${Y(0)}V${y + r}Q${x},${y} ${x + r},${y}H${x + bw - r}Q${x + bw},${y} ${x + bw},${y + r}V${Y(0)}Z`, fill: color }, root);
                    if (h < 1.5) svg('rect', { x: x, y: Y(0) - 1.5, width: bw, height: 1.5, fill: color }, root);
                    if (bw >= 15) label(root, x + bw / 2, y - 5, s.labels[gi], { size: bw >= 26 ? 12 : (bw >= 20 ? 10 : 9), fill: INK, weight: s.bold ? 700 : 400 });
                    const hit = svg('rect', { x: x - gap / 2, y: m.t, width: bw + gap, height: ph, fill: 'transparent' }, root);
                    hit.addEventListener('pointermove', (ev) => {
                        const box = root.getBoundingClientRect();
                        bar.setAttribute('opacity', 0.8);
                        tip.show(ev.clientX - box.left, ev.clientY - box.top, (t) => {
                            html('div', 'chart-tip-title', t, group.join(' '));
                            tipRow(t, color, s.name, s.tips[gi], s.bold);
                        });
                    });
                    hit.addEventListener('pointerleave', () => { bar.setAttribute('opacity', 1); tip.hide(); });
                });
            });
            svg('line', { x1: m.l, x2: m.l + pw, y1: Y(0), y2: Y(0), stroke: AXIS, 'stroke-width': 1 }, root);
        });
    }
    function glyph(host) {
        legendRow(host, [{ name: BARS.wrist.name, color: BARS.wrist.color }, { name: BARS.ext.name, color: BARS.ext.color },
            { name: BARS.ours.name, color: BARS.ours.color, bold: true }]);
        const grid = html('div', 'grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-6', host);
        DATA.glyph.forEach((p) => {
            barPanel(html('div', '', grid), {
                title: p.title, divider: -1, groups: p.groups.map((g) => [g]),
                series: p.series.map((s) => ({
                    name: BARS[s.key].name, color: BARS[s.key].color, bold: s.key === 'ours', values: s.values,
                    labels: s.values.map((v) => (v === 100 ? '100' : v.toFixed(1))), tips: s.values.map((v) => v.toFixed(1) + '%'),
                })),
            });
        });
    }
    const CATEGORY = { 'Move by colors': ['Move by', 'colors'], 'Random place': ['Random', 'place'], 'Far place': ['Far', 'place'], 'Unseen sets': ['Unseen', 'sets'],
        'Move by colors (2 steps)': ['Move by colors', '2 steps'], 'Unseen sets (2 steps)': ['Unseen sets', '2 steps'] };
    function real(host) {
        const d = DATA.real, set = d.real;
        const cats = host.dataset.cats ? host.dataset.cats.split(',').map(Number) : d.categories.map((_, i) => i);
        const all = host.dataset.all !== '0';
        legendRow(host, set.map((s) => ({ name: BARS[s.key].name, color: BARS[s.key].color, bold: s.key !== 'pi05_wrist' })));
        barPanel(html('div', '', host), {
            title: '', divider: all ? cats.length : -1,
            groups: cats.map((c) => CATEGORY[d.categories[c]]).concat(all ? [['All 30', 'layouts']] : []),
            series: set.map((s) => ({
                name: BARS[s.key].name, color: BARS[s.key].color, bold: s.key !== 'pi05_wrist',
                values: cats.map((c) => s.counts[c] / d.trials * 100).concat(all ? [s.all] : []),
                labels: cats.map((c) => s.counts[c] + '/' + d.trials).concat(all ? [s.all.toFixed(1)] : []),
                tips: cats.map((c) => s.counts[c] + ' of ' + d.trials + ' trials').concat(all ? [s.all.toFixed(1) + '% of 30 layouts'] : []),
            })),
        });
    }
    // The policies trained in simulation: overall success rate in simulation (light green) and on the real robot (NVIDIA green).
    // The author asked for the overall rates only ("just show final SR w/o breakdown"); the counts per category stay in the data.
    function transfer(host) {
        const by = {};
        DATA.real.transfer.forEach((s) => { by[s.key] = s; });
        const sim = [by.pi05_sim, by.pm_sim], robot = [by.pi05_real, by.pm_real];
        legendRow(host, [{ name: 'Tested in simulation', color: NV_GREEN_LIGHT }, { name: 'Tested on the real robot', color: NV_GREEN, bold: true }]);
        barPanel(html('div', '', host), {
            title: '', divider: -1, maxBar: 60, groups: [['Ours (π0.5)'], ['Ours (PointmapVLA)']],
            series: [
                { name: 'Tested in simulation', color: NV_GREEN_LIGHT, values: sim.map((s) => s.all), labels: sim.map((s) => s.all.toFixed(1)), tips: sim.map((s) => s.all.toFixed(1) + '% of 30 layouts with 5 seeds') },
                { name: 'Tested on the real robot', color: NV_GREEN, bold: true, values: robot.map((s) => s.all), labels: robot.map((s) => s.all.toFixed(1)), tips: robot.map((s) => s.all.toFixed(1) + '% of 30 layouts') },
            ],
        });
    }

    // ---------------------------------------------------------------- object positions
    function layouts(host) {
        legendRow(host, [{ name: ROLES.target.name, color: ROLES.target.color, shape: 'dot' }, { name: ROLES.basket.name, color: ROLES.basket.color, shape: 'diamond' },
            { name: ROLES.distractor.name, color: ROLES.distractor.color, shape: 'dot' }]);
        const grid = html('div', 'grid grid-cols-1 sm:grid-cols-2 gap-6 max-w-3xl mx-auto', host);
        DATA.layouts.forEach((p) => {
            const cell = html('div', 'chart-panel', grid);
            redrawOnResize(cell, (W) => {
                cell.textContent = '';
                const m = { l: 44, r: 10, t: 26, b: 40 }, size = W - m.l - m.r, H = size + m.t + m.b;
                const X = (v) => m.l + (v - 0.2) / 0.8 * size, Y = (v) => m.t + (0.4 - v) / 0.8 * size;
                const root = svg('svg', { width: W, height: H, role: 'img', 'aria-label': p.title + ': initial object positions' }, cell);
                label(root, m.l + size / 2, 15, p.title, { size: 13, fill: INK, weight: 700 });
                [0.2, 0.4, 0.6, 0.8, 1.0].forEach((v) => {
                    svg('line', { x1: X(v), x2: X(v), y1: m.t, y2: m.t + size, stroke: GRID }, root);
                    label(root, X(v), m.t + size + 15, v.toFixed(1));
                });
                [-0.4, -0.2, 0, 0.2, 0.4].forEach((v) => {
                    svg('line', { x1: m.l, x2: m.l + size, y1: Y(v), y2: Y(v), stroke: GRID }, root);
                    label(root, m.l - 6, Y(v) + 4, v === 0 ? '0' : v.toFixed(1).replace('-', '−'), { anchor: 'end' });
                });
                svg('rect', { x: m.l, y: m.t, width: size, height: size, fill: 'none', stroke: AXIS }, root);
                label(root, m.l + size / 2, H - 6, 'Robot-base x (m)', { fill: INK });
                const yl = label(root, 12, m.t + size / 2, 'Robot-base y (m)', { fill: INK });
                yl.setAttribute('transform', `rotate(-90 12 ${m.t + size / 2})`);
                const all = [];
                [['distractor', 0.5, 1.8], ['target', 0.85, 2.3], ['basket', 0.8, 2.3]].forEach(([role, alpha, r]) => {
                    const g = svg('g', { fill: ROLES[role].color, opacity: alpha }, root);
                    p.points[role].forEach(([x, y]) => {
                        const cx = X(x), cy = Y(y);
                        if (role === 'basket') svg('path', { d: `M${cx},${cy - r * 1.3}L${cx + r * 1.3},${cy}L${cx},${cy + r * 1.3}L${cx - r * 1.3},${cy}Z` }, g);
                        else svg('circle', { cx: cx, cy: cy, r: r }, g);
                        all.push([cx, cy, role, x, y]);
                    });
                });
                const ring = svg('circle', { r: 6, fill: 'none', stroke: INK, 'stroke-width': 1.5, visibility: 'hidden' }, root);
                const tip = tooltip(cell);
                const hit = svg('rect', { x: m.l, y: m.t, width: size, height: size, fill: 'transparent' }, root);
                hit.addEventListener('pointermove', (ev) => {
                    const box = root.getBoundingClientRect(), px = ev.clientX - box.left, py = ev.clientY - box.top;
                    let best = null, bd = 144;
                    all.forEach((q) => { const dd = (q[0] - px) * (q[0] - px) + (q[1] - py) * (q[1] - py); if (dd < bd) { bd = dd; best = q; } });
                    if (!best) { ring.setAttribute('visibility', 'hidden'); tip.hide(); return; }
                    ring.setAttribute('cx', best[0]); ring.setAttribute('cy', best[1]); ring.setAttribute('visibility', 'visible');
                    tip.show(best[0], best[1], (t) => tipRow(t, ROLES[best[2]].color, ROLES[best[2]].name, 'x ' + best[3].toFixed(2) + ' m, y ' + best[4].toFixed(2).replace('-', '−') + ' m'));
                });
                hit.addEventListener('pointerleave', () => { ring.setAttribute('visibility', 'hidden'); tip.hide(); });
            });
        });
    }

    const DRAW = { robustness: robustness, glyph: glyph, real: real, transfer: transfer, layouts: layouts };
    document.querySelectorAll('[data-chart]').forEach((host) => {
        // a chart in a hidden tab has no width yet: it is drawn when its container gets one (ResizeObserver)
        DRAW[host.dataset.chart](host);
    });
})();
