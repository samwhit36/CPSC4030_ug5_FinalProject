// dashboard.js
// Linked dashboard: bar chart + heat map + scatterplot + field-of-view selector.
// Replaces barchart.js, heatmap.js and scatter.js. Requires D3 v6+.

// ---------- CSV files (CHANGE `detail` to your real file name) ----------
var FILES = {
    summary: "data/tracking_model_accuracy_summary.csv",   // Model, Precision_Percent
    detail: "data/tracking_model_field_accuracy.csv",            // Model, Cell_Line, Field, Precision_Percent, ...
    displacement: "data/displacement_comparison.csv"       // Model, Cell_Line, GT_Displacement, Predicted_Displacement (+ Field, optional)
};

// ---------- Shared selection state ----------
var state = { model: null, cell: null, field: null };
var updaters = [];            // each chart registers a function that restyles it
var models, cellLines, color; // filled in once the data loads
var focusCell = null;   // the cell clicked in the scatterplot

function sameCell(d, c) {
    return d.Cell_Line === c.Cell_Line && d.Field === c.Field &&
        d.Frame === c.Frame && d.Cell_ID === c.Cell_ID;
}
function cellOf(d) {
    return { Cell_Line: d.Cell_Line, Field: d.Field, Frame: d.Frame,
        Cell_ID: d.Cell_ID, GT_Displacement: d.GT_Displacement };
}
function selectCell(c) {
    if (c && focusCell && sameCell(c, focusCell)) c = null;   // clicking it again deselects
    if (c === focusCell) return;
    focusCell = c;
    render();
}

function render() {
    updaters.forEach(function (fn) { fn(); });
    updateSelectionLabel();
}

function modelOk(m) { return !state.model || state.model === m; }
function cellOk(c) { return !state.cell || state.cell === c; }

// A data row (with Model, Cell_Line and maybe Field) matches the current selection
function rowOk(d) {
    return modelOk(d.Model) &&
           cellOk(d.Cell_Line) &&
           (!state.field || d.Field === null || d.Field === state.field);
}

// ---------- Selection actions ----------
function toggleModel(m) {
    state.model = state.model === m ? null : m;
    render();
}

function toggleCell(c) {
    state.field = null;
    state.cell = state.cell === c ? null : c;
    render();
}

function toggleModelCell(m, c) {
    if (state.model === m && state.cell === c && !state.field) {
        state.model = null;
        state.cell = null;
    } else {
        state.model = m;
        state.cell = c;
    }
    state.field = null;
    render();
}

// Selecting a field of view also selects its cell line (field IDs repeat across cell lines)
function toggleField(c, f) {
    if (state.cell === c && state.field === f) {
        state.cell = null;
        state.field = null;
    } else {
        state.cell = c;
        state.field = f;
    }
    render();
}

function clearSelection() {
    focusCell = null;
    state.model = null;
    state.cell = null;
    state.field = null;
    render();
}

function updateSelectionLabel() {
    var parts = [];
    if (state.model) parts.push("Model: " + state.model);
    if (state.cell) parts.push("Cell line: " + state.cell);
    if (state.field) parts.push("Field: " + state.field);
    if (focusCell) parts.push("Cell: " + focusCell.Cell_ID + " (frame " + focusCell.Frame + ")");
    d3.select("#selection-label").text(
        parts.length
            ? "Selected \u2192 " + parts.join("  \u00b7  ")
            : "Nothing selected. Click a bar, a heat map cell, a legend item, or a scatterplot point.");
}

// ---------- Helpers ----------
function makeSvg(selector, w, h) {
    var svg = d3.select(selector);
    if (svg.empty() || svg.node().tagName.toLowerCase() !== "svg") {
        console.error("Expected an <svg> element matching " + selector);
        return null;
    }
    svg.selectAll("*").remove();
    svg.attr("viewBox", "0 0 " + w + " " + h).attr("preserveAspectRatio", "xMidYMid meet");
    return svg;
}

function addTitle(svg, x, y, text, anchor) {
    svg.append("text")
        .attr("x", x).attr("y", y)
        .attr("text-anchor", anchor || "start")
        .attr("font-size", 17)
        .text(text);
}

function fieldNumber(s) { return +String(s).replace(/\D/g, "") || 0; }

var HIGHLIGHT = "#f2c142";

// =====================================================================
// 1. BAR CHART
// =====================================================================
function drawBarChart(summary) {
    var W = 900, H = 360, m = { top: 55, right: 25, bottom: 40, left: 70 };
    var svg = makeSvg("#barchart", W, H);
    if (!svg) return;

    var iw = W - m.left - m.right, ih = H - m.top - m.bottom;
    var g = svg.append("g").attr("transform", `translate(${m.left}, ${m.top})`);

    var x = d3.scaleBand().domain(models).range([0, iw]).padding(0.4);
    var y = d3.scaleLinear().domain([0, 100]).range([ih, 0]);

    g.append("g").attr("transform", `translate(0, ${ih})`).call(d3.axisBottom(x).tickSize(0));
    g.append("g").call(
        d3.axisLeft(y).tickValues([0, 50, 100]).tickFormat(function (d) { return d.toFixed(2) + "%"; })
    );

    addTitle(svg, 10, 28, "Correctly Predicted Tracks (%) by Model");
    svg.append("text")
        .attr("transform", "rotate(-90)")
        .attr("x", -(m.top + ih / 2)).attr("y", 14)
        .attr("text-anchor", "middle").attr("font-size", 18)
        .text("Correct Prediction Rate");

    var bars = g.selectAll(".bar").data(summary).enter().append("rect")
        .attr("class", "bar clickable")
        .attr("x", function (d) { return x(d.Model); })
        .attr("width", x.bandwidth())
        .attr("y", function (d) { return y(d.Precision); })
        .attr("height", function (d) { return ih - y(d.Precision); })
        .attr("fill", function (d) { return color(d.Model); })
        .on("click", function (event, d) { toggleModel(d.Model); });

    bars.append("title").text(function (d) { return d.Model + ": " + d.Precision.toFixed(2) + "%"; });

    var labels = g.selectAll(".barlabel").data(summary).enter().append("text")
        .attr("x", function (d) { return x(d.Model) + x.bandwidth() / 2; })
        .attr("y", function (d) { return y(d.Precision) - 6; })
        .attr("text-anchor", "middle")
        .attr("font-size", 12)
        .attr("pointer-events", "none")
        .text(function (d) { return d.Precision.toFixed(2) + "%"; });

    updaters.push(function () {
        bars.attr("fill-opacity", function (d) { return modelOk(d.Model) ? 1 : 0.25; })
            .attr("stroke", function (d) { return state.model === d.Model ? "black" : null; })
            .attr("stroke-width", 2);
        labels.attr("opacity", function (d) { return modelOk(d.Model) ? 1 : 0.25; });
    });
}

// =====================================================================
// 2. HEAT MAP (mean precision per Model x Cell_Line)
// =====================================================================
function drawHeatmap(detail) {
    var W = 900, H = 380, m = { top: 85, right: 25, bottom: 50, left: 105 };
    var svg = makeSvg("#heatmap", W, H);
    if (!svg) return;

    var avg = Array.from(
        d3.rollup(
            detail,
            function (rows) { return d3.mean(rows, function (r) { return r.Precision; }); },
            function (d) { return d.Model; },
            function (d) { return d.Cell_Line; }
        ),
        function ([model, cellMap]) {
            return Array.from(cellMap, function ([cell, p]) {
                return { Model: model, Cell_Line: cell, Precision: p };
            });
        }
    ).flat();

    var iw = W - m.left - m.right, ih = H - m.top - m.bottom;
    var g = svg.append("g").attr("transform", `translate(${m.left}, ${m.top})`);

    var x = d3.scaleBand().domain(cellLines).range([0, iw]).padding(0.04);
    var y = d3.scaleBand().domain(models).range([0, ih]).padding(0.04);

    var ext = d3.extent(avg, function (d) { return d.Precision; });
    var cs = d3.scaleSequential(d3.interpolateYlGnBu).domain(ext);

    addTitle(svg, 10, 28, "Tracking Model Performance Across Cell Types");

    // Column labels (click = select cell line)
    var colGroups = g.selectAll(".collabel").data(cellLines).enter().append("g")
        .attr("class", "clickable")
        .on("click", function (event, c) { toggleCell(c); });
    var colRects = colGroups.append("rect")
        .attr("x", function (c) { return x(c); }).attr("y", -26)
        .attr("width", x.bandwidth()).attr("height", 22).attr("fill", "none");
    colGroups.append("text")
        .attr("x", function (c) { return x(c) + x.bandwidth() / 2; }).attr("y", -10)
        .attr("text-anchor", "middle").attr("font-size", 12)
        .text(function (c) { return c; });

    // Row labels (click = select model)
    var rowGroups = g.selectAll(".rowlabel").data(models).enter().append("g")
        .attr("class", "clickable")
        .on("click", function (event, mo) { toggleModel(mo); });
    var rowRects = rowGroups.append("rect")
        .attr("x", -m.left + 4).attr("y", function (mo) { return y(mo); })
        .attr("width", m.left - 8).attr("height", y.bandwidth()).attr("fill", "none");
    rowGroups.append("text")
        .attr("x", -m.left + 12)
        .attr("y", function (mo) { return y(mo) + y.bandwidth() / 2; })
        .attr("dominant-baseline", "middle").attr("font-size", 12)
        .text(function (mo) { return mo; });

    // Cells (click = select model + cell line)
    var cellRects = g.selectAll(".cell").data(avg).enter().append("rect")
        .attr("class", "cell clickable")
        .attr("x", function (d) { return x(d.Cell_Line); })
        .attr("y", function (d) { return y(d.Model); })
        .attr("width", x.bandwidth()).attr("height", y.bandwidth())
        .attr("fill", function (d) { return cs(d.Precision); })
        .on("click", function (event, d) { toggleModelCell(d.Model, d.Cell_Line); });

    cellRects.append("title").text(function (d) {
        return d.Model + " / " + d.Cell_Line + ": " + d.Precision.toFixed(2) + "%";
    });

    var cellTexts = g.selectAll(".celltext").data(avg).enter().append("text")
        .attr("x", function (d) { return x(d.Cell_Line) + x.bandwidth() / 2; })
        .attr("y", function (d) { return y(d.Model) + y.bandwidth() / 2; })
        .attr("text-anchor", "middle").attr("dominant-baseline", "middle")
        .attr("font-size", 13).attr("pointer-events", "none")
        .attr("fill", function (d) { return d3.lab(cs(d.Precision)).l < 60 ? "white" : "black"; })
        .text(function (d) { return d.Precision.toFixed(2) + "%"; });

    // Color legend
    var grad = svg.append("defs").append("linearGradient")
        .attr("id", "heat-gradient").attr("x1", "0%").attr("x2", "100%");
    d3.range(0, 1.01, 0.1).forEach(function (t) {
        grad.append("stop")
            .attr("offset", (t * 100) + "%")
            .attr("stop-color", cs(ext[0] + t * (ext[1] - ext[0])));
    });
    var lg = svg.append("g").attr("transform", `translate(${m.left}, ${H - 28})`);
    lg.append("text").attr("y", -5).attr("font-size", 11).text("Mean precision (%)");
    lg.append("rect").attr("width", 180).attr("height", 12).attr("fill", "url(#heat-gradient)");
    lg.append("text").attr("x", -6).attr("y", 10).attr("text-anchor", "end").attr("font-size", 11)
        .text(ext[0].toFixed(1));
    lg.append("text").attr("x", 186).attr("y", 10).attr("font-size", 11).text(ext[1].toFixed(1));

    updaters.push(function () {
        var any = state.model || state.cell;
        function ok(d) { return modelOk(d.Model) && cellOk(d.Cell_Line); }
        cellRects
            .attr("opacity", function (d) { return ok(d) ? 1 : 0.2; })
            .attr("stroke", function (d) { return any && ok(d) ? "black" : null; })
            .attr("stroke-width", 2);
        cellTexts.attr("opacity", function (d) { return ok(d) ? 1 : 0.2; });
        rowRects.attr("fill", function (mo) { return state.model === mo ? HIGHLIGHT : "none"; });
        colRects.attr("fill", function (c) { return state.cell === c ? HIGHLIGHT : "none"; });
    });
}

// =====================================================================
// 3. SCATTERPLOT (color = model, shape = cell line)
// =====================================================================
function drawScatter(disp) {
    var W = 1200, H = 850, m = { top: 80, right: 30, bottom: 75, left: 65 };
    var svg = makeSvg("#scatter", W, H);
    if (!svg) return;

    var iw = W - m.left - m.right, ih = H - m.top - m.bottom;
    var g = svg.append("g").attr("transform", `translate(${m.left}, ${m.top})`);

    var hasField = disp.some(function (d) { return d.Field !== null; });
    if (!hasField) {
        console.warn("displacement_comparison.csv has no Field column, so the field-of-view " +
            "selection only filters the scatterplot by cell line.");
    }

    var maxVal = d3.max(disp, function (d) { return Math.max(d.GT_Displacement, d.Predicted_Displacement); });
    var x = d3.scaleLinear().domain([0, maxVal]).nice().range([0, iw]);
    var y = d3.scaleLinear().domain(x.domain()).range([ih, 0]);
    var maxDom = x.domain()[1];

    // Axes stay in SVG; they are redrawn on every zoom
    var gX = g.append("g").attr("transform", `translate(0, ${ih})`).call(d3.axisBottom(x));
    var gY = g.append("g").call(d3.axisLeft(y));

    addTitle(svg, 10, 56, "Predicted vs Actual Cell Displacement");
    svg.append("text")
        .attr("x", m.left + iw / 2).attr("y", H - 38)
        .attr("text-anchor", "middle").attr("font-size", 18)
        .text("Ground Truth Displacement (pixels)");
    svg.append("text")
        .attr("transform", "rotate(-90)")
        .attr("x", -(m.top + ih / 2)).attr("y", 16)
        .attr("text-anchor", "middle").attr("font-size", 18)
        .text("Predicted Displacement (pixels)");

    // Shapes: circle, square, plus, X (plus rotated 45 degrees)
    var shapeTypes = {
        "HEK293T": { symbol: d3.symbolCircle, rotate: 0 },
        "MCF10A": { symbol: d3.symbolSquare, rotate: 0 },
        "MDA-MB-231": { symbol: d3.symbolCross, rotate: 0 },
        "U87": { symbol: d3.symbolCross, rotate: 45 }
    };
    var fallback = [d3.symbolTriangle, d3.symbolDiamond, d3.symbolStar, d3.symbolWye];
    function shapeFor(c) {
        return shapeTypes[c] || { symbol: fallback[Math.max(0, cellLines.indexOf(c)) % fallback.length], rotate: 0 };
    }
    var SYMBOL_SIZE = 55;
    var pathFor = {};
    cellLines.forEach(function (c) {
        pathFor[c] = d3.symbol().type(shapeFor(c).symbol).size(SYMBOL_SIZE)();
    });
    function pathOf(c) {
        return pathFor[c] || d3.symbol().type(shapeFor(c).symbol).size(SYMBOL_SIZE)();
    }

    // ---------- Point data: normalized coordinates + one group per (model, cell line) ----------
    var N = disp.length;
    var nx = new Float32Array(N), ny = new Float32Array(N);
    var groupMap = new Map();
    for (var i = 0; i < N; i++) {
        var d = disp[i];
        nx[i] = d.GT_Displacement / maxDom;
        ny[i] = d.Predicted_Displacement / maxDom;
        var key = d.Model + "|" + d.Cell_Line;
        var gr = groupMap.get(key);
        if (!gr) {
            gr = { model: d.Model, cell: d.Cell_Line, all: [], main: null, dim: [], sprites: null };
            groupMap.set(key, gr);
        }
        gr.all.push(i);
    }
    var groups = Array.from(groupMap.values());
    var drawOrder = ["Trackastra", "LineageMapper", "LAP"];
    groups.sort(function (a, b) {
        return drawOrder.indexOf(a.model) - drawOrder.indexOf(b.model);
    });
    groups.forEach(function (gr) {
        gr.main = gr.all;
    });
    var anySel = false;
    var focusRows = [];   // indices of the clicked cell's points (one per model)

    // ---------- Canvas laid exactly over the plot area ----------
    var host = svg.node().parentNode;
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    d3.select(host).selectAll("canvas.scatter-canvas").remove();
    var canvas = document.createElement("canvas");
    canvas.className = "scatter-canvas";
    canvas.style.position = "absolute";
    canvas.style.cursor = "grab";
    host.appendChild(canvas);
    var ctx = canvas.getContext("2d");
    var dpr = window.devicePixelRatio || 1;

    var cssW = iw, cssH = ih, S = 1, BOX = 16;   // S = on-screen scale of the SVG
    var xB = d3.scaleLinear().domain(x.domain()).range([0, cssW]);   // unzoomed scales in CSS pixels
    var yB = d3.scaleLinear().domain(x.domain()).range([cssH, 0]);

    // Pre-rendered point images: drawing a small image is much faster than drawing a path
    function makeSprite(path, rotate, fill, alpha) {
        var px = Math.max(2, Math.ceil(BOX * S * dpr));
        var c = document.createElement("canvas");
        c.width = c.height = px;
        var sc = c.getContext("2d");
        sc.scale(px / BOX, px / BOX);
        sc.translate(BOX / 2, BOX / 2);
        sc.rotate(rotate * Math.PI / 180);
        sc.globalAlpha = alpha;
        sc.fillStyle = fill;
        sc.fill(new Path2D(path));
        return c;
    }
    function buildSprites() {
        groups.forEach(function (gr) {
            var path = pathOf(gr.cell), rot = shapeFor(gr.cell).rotate, col = color(gr.model);
            gr.sprites = {
                normal: makeSprite(path, rot, col, 0.7),
                hi: makeSprite(path, rot, col, 0.9),
                dim: makeSprite(path, rot, "#bdbdbd", 0.15)
            };
        });
    }

    // ---------- Drawing ----------
    var drawQueued = false;
    function scheduleDraw() {
        if (drawQueued) return;
        drawQueued = true;
        requestAnimationFrame(draw);
    }

    function draw() {
        drawQueued = false;
        if (!groups[0].sprites) return;
        var t = d3.zoomTransform(canvas), k = t.k, tx = t.x, ty = t.y;
        var zx = t.rescaleX(xB), zy = t.rescaleY(yB);

        gX.call(d3.axisBottom(zx.copy().range([0, iw])));
        gY.call(d3.axisLeft(zy.copy().range([ih, 0])));

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, cssW, cssH);

        // y = x reference line
        ctx.strokeStyle = "#999";
        ctx.lineWidth = 1;
        ctx.setLineDash([5 * S, 4 * S]);
        ctx.beginPath();
        ctx.moveTo(zx(0), zy(0));
        ctx.lineTo(zx(maxDom), zy(maxDom));
        ctx.stroke();
        ctx.setLineDash([]);

        var box = BOX * S, half = box / 2;
        var ax = cssW * k, ay = cssH * k;

        function pass(listName, spriteName) {
            for (var gi = 0; gi < groups.length; gi++) {
                var grp = groups[gi], idx = grp[listName], sp = grp.sprites[spriteName];
                for (var j = 0; j < idx.length; j++) {
                    var p = idx[j];
                    var px = nx[p] * ax + tx;
                    if (px < -half || px > cssW + half) continue;   // skip off-screen points
                    var py = (1 - ny[p]) * ay + ty;
                    if (py < -half || py > cssH + half) continue;
                    ctx.drawImage(sp, px - half, py - half, box, box);
                }
            }
        }
        pass("dim", "dim");                          // unselected points underneath
        pass("main", anySel ? "hi" : "normal");      // selected points on top
        // Highlight the clicked cell: one marker per model, joined by a line (they share one x)
        if (focusRows.length) {
            var fp = focusRows.map(function (p) { return [nx[p] * ax + tx, (1 - ny[p]) * ay + ty, p]; });
            ctx.save();
            ctx.strokeStyle = "#222";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            fp.forEach(function (q, j) { if (j) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); });
            ctx.stroke();
            ctx.lineWidth = 2;
            fp.forEach(function (q) {
                ctx.beginPath();
                ctx.arc(q[0], q[1], 6 * S, 0, 2 * Math.PI);
                ctx.fillStyle = color(disp[q[2]].Model);
                ctx.fill();
                ctx.stroke();
            });
            ctx.restore();
        }
    }

    // ---------- Zoom & pan ----------
    var tip = null;
    var zoom = d3.zoom()
        .scaleExtent([1, 200])
        .on("zoom", function () {
            if (tip) tip.style("display", "none");
            scheduleDraw();
        });

    function resetZoom() {
        d3.select(canvas).transition().duration(400).call(zoom.transform, d3.zoomIdentity);
    }
    d3.select(canvas).call(zoom).on("dblclick.zoom", null).on("dblclick", resetZoom);

    // Match the canvas to wherever the SVG is currently drawn on screen
    function layout() {
        var sr = svg.node().getBoundingClientRect(), hr = host.getBoundingClientRect();
        var ns = Math.min(sr.width / W, sr.height / H);
        if (!(ns > 0)) return;
        var offX = (sr.width - W * ns) / 2, offY = (sr.height - H * ns) / 2;
        canvas.style.left = (sr.left - hr.left - host.clientLeft + offX + m.left * ns) + "px";
        canvas.style.top = (sr.top - hr.top - host.clientTop + offY + m.top * ns) + "px";

        var ratio = ns / S;
        S = ns; cssW = iw * ns; cssH = ih * ns;
        canvas.style.width = cssW + "px";
        canvas.style.height = cssH + "px";
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);

        xB.range([0, cssW]);
        yB.range([cssH, 0]);
        zoom.extent([[0, 0], [cssW, cssH]]).translateExtent([[0, 0], [cssW, cssH]]);
        buildSprites();

        var t = d3.zoomTransform(canvas);   // keep the current zoom through a resize
        d3.select(canvas).call(zoom.transform,
            d3.zoomIdentity.translate(t.x * ratio, t.y * ratio).scale(t.k));
    }
    layout();
    if (window.ResizeObserver) new ResizeObserver(layout).observe(svg.node());
    else window.addEventListener("resize", layout);

    svg.append("text")
        .attr("class", "clickable")
        .attr("x", W - 10).attr("y", 56)
        .attr("text-anchor", "end").attr("font-size", 18)
        .attr("fill", "#2a6fb0").style("text-decoration", "underline")
        .text("Reset zoom")
        .on("click", resetZoom);
    svg.append("text")
        .attr("x", W - 10).attr("y", 72)
        .attr("text-anchor", "end").attr("font-size", 15).attr("fill", "#777")
        .attr("pointer-events", "none")
        .text("Scroll or pinch to zoom \u00b7 drag to pan \u00b7 double-click to reset");

    // ---------- Hover tooltip (quadtree lookup instead of per-point <title>) ----------
    d3.selectAll(".scatter-tip").remove();
    tip = d3.select("body").append("div").attr("class", "scatter-tip")
        .style("position", "absolute").style("display", "none")
        .style("pointer-events", "none")
        .style("background", "white").style("border", "1px solid #999")
        .style("padding", "4px 8px").style("font-size", "12px")
        .style("white-space", "pre");

    var qt = null;
    setTimeout(function () {   // built after first paint so it doesn't delay the page
        qt = d3.quadtree()
            .x(function (p) { return nx[p]; })
            .y(function (p) { return ny[p]; })
            .addAll(d3.range(N));
    }, 0);

    function hitTest(event) {
        if (!qt) return undefined;
        var p = d3.pointer(event, canvas);
        var t = d3.zoomTransform(canvas);
        var dx = xB.invert(t.invertX(p[0])) / maxDom;
        var dy = yB.invert(t.invertY(p[1])) / maxDom;
        var r = 8 / (Math.min(cssW, cssH) * t.k);
        var hit = qt.find(dx, dy, r);
        return (hit !== undefined && rowOk(disp[hit])) ? hit : undefined;
    }

    d3.select(canvas)
        .on("mousemove.tip", function (event) {
            if (event.buttons) { tip.style("display", "none"); return; }
            var hit = hitTest(event);
            canvas.style.cursor = hit === undefined ? "grab" : "pointer";
            if (hit === undefined) { tip.style("display", "none"); return; }
            var d = disp[hit];
            tip.style("display", "block")
                .style("left", (event.pageX + 12) + "px")
                .style("top", (event.pageY + 12) + "px")
                .text(d.Model + " / " + d.Cell_Line +
                    (d.Cell_ID !== null ? "\nCell " + d.Cell_ID + " \u00b7 frame " + d.Frame : "") +
                    "\nGT: " + d.GT_Displacement.toFixed(2) +
                    "\nPredicted: " + d.Predicted_Displacement.toFixed(2) +
                    (d.Cell_ID !== null ? "\nClick to compare models" : ""));
        })
        .on("mouseleave.tip", function () { tip.style("display", "none"); })
        .on("click.pick", function (event) {
            var hit = hitTest(event);
            if (hit === undefined) { selectCell(null); return; }   // click empty space to deselect
            var d = disp[hit];
            if (d.Cell_ID === null) return;
            selectCell(cellOf(d));
        });

    // Legends (clickable): models along the top, cell lines along the bottom
    var modelX = 60;
    var modelLegend = svg.append("g").attr("transform", "translate(10, 18)");
    modelLegend.append("text").attr("font-size", 12).attr("font-weight", "bold").text("Model");
    var modelItems = modelLegend.selectAll(".mitem").data(models).enter().append("g")
        .attr("class", "clickable")
        .attr("transform", function (mo) {
            var tx = modelX;
            modelX += 34 + mo.length * 7.5;
            return `translate(${tx}, 0)`;
        })
        .on("click", function (event, mo) { toggleModel(mo); });
    modelItems.append("rect").attr("y", -10).attr("width", 12).attr("height", 12)
        .attr("fill", function (mo) { return color(mo); });
    modelItems.append("text").attr("x", 18).attr("font-size", 12).text(function (mo) { return mo; });

    var cellX = 70;
    var cellLegend = svg.append("g").attr("transform", `translate(10, ${H - 10})`);
    cellLegend.append("text").attr("font-size", 12).attr("font-weight", "bold").text("Cell Line");
    var cellItems = cellLegend.selectAll(".citem").data(cellLines).enter().append("g")
        .attr("class", "clickable")
        .attr("transform", function (c) {
            var tx = cellX;
            cellX += 34 + c.length * 7.5;
            return `translate(${tx}, 0)`;
        })
        .on("click", function (event, c) { toggleCell(c); });
    cellItems.append("path")
        .attr("d", function (c) { return pathFor[c]; })
        .attr("transform", function (c) { return `translate(6, -4) rotate(${shapeFor(c).rotate})`; })
        .attr("fill", "#444");
    cellItems.append("text").attr("x", 18).attr("font-size", 12).text(function (c) { return c; });

    // Linked selection: split each group into "matches" and "dimmed", then redraw
    // Linked selection: highlight only the exact matching cell observations
    updaters.push(function () {
        anySel = !!(state.model || state.cell || state.field || focusCell);

        focusRows = [];

        if (focusCell) {
            for (var q = 0; q < N; q++) {
                if (sameCell(disp[q], focusCell)) {
                    focusRows.push(q);
                }
            }
        }

        groups.forEach(function (gr) {
            var hit = [];
            var miss = [];

            for (var j = 0; j < gr.all.length; j++) {
                var p = gr.all[j];

                if (focusCell) {
                    // Keep only points belonging to the exact selected cell
                    (sameCell(disp[p], focusCell) ? hit : miss).push(p);
                } else if (!anySel || rowOk(disp[p])) {
                    hit.push(p);
                } else {
                    miss.push(p);
                }
            }

            gr.main = hit;
            gr.dim = miss;
        });

        modelItems.attr("opacity", function (mo) {
            return modelOk(mo) ? 1 : 0.35;
        });

        cellItems.attr("opacity", function (c) {
            return cellOk(c) ? 1 : 0.35;
        });

        scheduleDraw();
    });
}

// =====================================================================
// 4. CELL DETAIL: displacement error of the clicked cell, in every model
// =====================================================================
function drawCellChart(disp) {
    var W = 1200, H = 380, m = { top: 75, right: 25, bottom: 40, left: 70 };
    var svg = makeSvg("#cell-detail", W, H);
    if (!svg) return;

    var iw = W - m.left - m.right, ih = H - m.top - m.bottom;

    addTitle(svg, 10, 28, "Displacement Error by Model");
    var subtitle = svg.append("text").attr("x", 10).attr("y", 50)
        .attr("font-size", 12).attr("fill", "#555");
    svg.append("text")
        .attr("transform", "rotate(-90)")
        .attr("x", -(m.top + ih / 2)).attr("y", 14)
        .attr("text-anchor", "middle").attr("font-size", 18)
        .text("Predicted \u2212 Ground Truth (pixels)");

    var g = svg.append("g").attr("transform", `translate(${m.left}, ${m.top})`);
    var x = d3.scaleBand().domain(models).range([0, iw]).padding(0.4);

    function fmt(v) {
        if (Math.abs(v) < 0.005) v = 0;   // hide floating-point noise
        return (v > 0 ? "+" : "") + v.toFixed(2);
    }

    updaters.push(function () {
        g.selectAll("*").remove();

        if (!focusCell) {
            subtitle.text("Click a point in the scatterplot to compare that cell across models.");
            g.append("text").attr("x", iw / 2).attr("y", ih / 2)
                .attr("text-anchor", "middle").attr("font-size", 13).attr("fill", "#999")
                .text("No cell selected");
            return;
        }

        subtitle.text([focusCell.Cell_Line, focusCell.Field,
            "frame " + focusCell.Frame, "cell " + focusCell.Cell_ID,
            "ground truth " + focusCell.GT_Displacement.toFixed(2) + " px"]
            .filter(function (s) { return s !== null && s !== "frame null"; }).join(" \u00b7 "));

        var rows = disp.filter(function (d) { return sameCell(d, focusCell); });
        var byModel = d3.group(rows, function (d) { return d.Model; });
        var maxRows = d3.max(Array.from(byModel.values()), function (a) { return a.length; }) || 1;
        var inner = d3.scaleBand().domain(d3.range(maxRows)).range([0, x.bandwidth()]).padding(0.1);

        var vals = rows.map(function (d) { return d.Predicted_Displacement - d.GT_Displacement; });
        var lo = Math.min(0, d3.min(vals)), hi = Math.max(0, d3.max(vals));
        if (lo === hi) { lo = -1; hi = 1; }
        var span = hi - lo;
        var y = d3.scaleLinear()
            .domain([lo < 0 ? lo - 0.18 * span : lo, hi > 0 ? hi + 0.18 * span : hi])
            .nice().range([ih, 0]);

        g.append("g").call(d3.axisLeft(y).ticks(5));
        g.append("g").attr("transform", `translate(0, ${ih})`).call(d3.axisBottom(x).tickSize(0));
        g.append("line")                                   // zero line = perfect prediction
            .attr("x1", 0).attr("x2", iw).attr("y1", y(0)).attr("y2", y(0))
            .attr("stroke", "#555");

        models.forEach(function (mo) {
            var list = byModel.get(mo) || [];
            if (!list.length) {
                g.append("text").attr("x", x(mo) + x.bandwidth() / 2).attr("y", y(0) - 8)
                    .attr("text-anchor", "middle").attr("font-size", 11).attr("fill", "#999")
                    .text("no prediction");
                return;
            }
            list.forEach(function (d, j) {
                var v = d.Predicted_Displacement - d.GT_Displacement;
                var bx = x(mo) + inner(j), bw = inner.bandwidth();
                var h = Math.abs(y(v) - y(0)), top = v >= 0 ? y(v) : y(0);
                if (h < 2) { h = 2; top = y(0) - 1; }       // keep zero-error bars visible

                g.append("rect")
                    .attr("x", bx).attr("y", top).attr("width", bw).attr("height", h)
                    .attr("fill", color(mo))
                    .append("title").text(mo + ": predicted " + d.Predicted_Displacement.toFixed(2) +
                    " px vs ground truth " + d.GT_Displacement.toFixed(2) + " px (" + fmt(v) + ")");

                g.append("text")
                    .attr("x", bx + bw / 2).attr("y", v >= 0 ? top - 6 : top + h + 13)
                    .attr("text-anchor", "middle").attr("font-size", 12)
                    .attr("pointer-events", "none").text(fmt(v));
            });
        });
    });
}

// Displacement vectors use ground-truth positions for the source and target IDs.
function drawDirectional(disp) {
    var svg = makeSvg("#directional", 1200, 380);
    addTitle(svg, 10, 28, "Direction of Displacement");
    var note = svg.append("text").attr("x", 10).attr("y", 50).attr("font-size", 12).attr("fill", "#555");
    var plot = svg.append("g");
    var cache = new Map(), request = 0, lastKey = null;
    updaters.push(function () {
        var key = focusCell && [focusCell.Cell_Line, focusCell.Field, focusCell.Frame, focusCell.Cell_ID].join("|");
        if (key === lastKey) return;
        lastKey = key;
        var token = ++request;
        plot.selectAll("*").remove();
        if (!focusCell) { note.text("Click a scatterplot point to see displacement directions."); return; }
        var selected = focusCell;
        note.text("Loading positions for " + selected.Cell_Line + " · " + selected.Field + " · cell " + selected.Cell_ID);
        var path = "data/GT/" + encodeURIComponent(selected.Cell_Line) + "/GT_" + encodeURIComponent(selected.Field) + ".csv";
        if (!cache.has(path)) cache.set(path, d3.csv(path));
        cache.get(path).then(function (positions) {
            if (token !== request) return;
            var source = positions.find(function (p) { return p.cell_id === selected.Cell_ID && +p.frame_t === selected.Frame; });
            if (!source) { note.text("Source position unavailable for this cell."); return; }
            var sx = +source.position_x_t, sy = +source.position_y_t;
            var vectors = [];
            function add(label, id, stroke) {
                var target = positions.find(function (p) { return p.cell_id === id && +p.frame_t === selected.Frame + 1; });
                if (target && Number.isFinite(+target.position_x_t) && Number.isFinite(+target.position_y_t))
                    vectors.push({label: label, dx: +target.position_x_t - sx, dy: +target.position_y_t - sy, color: stroke});
            }
            var rows = disp.filter(function (d) { return sameCell(d, selected); });
            if (rows.length) add("Ground truth", rows[0].GT_Target, "#222");
            rows.forEach(function (d) { add(d.Model, d.Pred_Target, color(d.Model)); });
            if (!vectors.length) { note.text("Target positions unavailable for this cell."); return; }
            note.text(selected.Cell_Line + " · " + selected.Field + " · frame " + selected.Frame + " · cell " + selected.Cell_ID + " (image coordinates; y increases downward)");
            var max = d3.max(vectors, function (v) { return Math.max(Math.abs(v.dx), Math.abs(v.dy)); }) || 1;
            var graph = plot.append("g").attr("transform", "translate(200, 0)");
            var scale = 210 / max, cx = 330, cy = 215;
            graph.append("line").attr("x1", cx-225).attr("x2", cx+225).attr("y1", cy).attr("y2", cy).attr("stroke", "#ddd");
            graph.append("line").attr("x1", cx).attr("x2", cx).attr("y1", cy-175).attr("y2", cy+175).attr("stroke", "#ddd");
            vectors.forEach(function (v, i) {
                var x = cx + v.dx * scale, y = cy + v.dy * scale;
                graph.append("line").attr("x1", cx).attr("y1", cy).attr("x2", x).attr("y2", y).attr("stroke", v.color).attr("stroke-width", 2 + i).attr("opacity", 0.7);
                graph.append("circle").attr("cx", x).attr("cy", y).attr("r", 4).attr("fill", v.color);
                plot.append("text").attr("x", 775).attr("y", 110 + i * 30).attr("font-size", 12).attr("fill", v.color).text(v.label + ": Δx " + v.dx.toFixed(1) + ", Δy " + v.dy.toFixed(1) + " px");
            });
            graph.append("circle").attr("cx", cx).attr("cy", cy).attr("r", 4).attr("fill", "#222");
        }).catch(function () { if (token === request) note.text("Could not load cell positions for this field."); });
    });
}

// =====================================================================
// LOAD DATA AND BUILD THE DASHBOARD
// =====================================================================
Promise.all([
    d3.csv(FILES.summary, function (d) {
        return { Model: (d.Model || "").trim(), Precision: +d.Precision_Percent };
    }),
    d3.csv(FILES.detail, function (d) {
        return {
            Model: (d.Model || "").trim(),
            Cell_Line: (d.Cell_Line || "").trim(),
            Field: (d.Field || "").trim(),
            Precision: +d.Precision_Percent
        };
    }),
    d3.csv(FILES.displacement, function (d) {
        return {
            Model: (d.Model || "").trim(),
            Cell_Line: (d.Cell_Line || "").trim(),
            Field: d.Field === undefined ? null : d.Field.trim(),
            Frame: d.Frame === undefined ? null : +d.Frame,
            Cell_ID: d.Cell_ID === undefined ? null : d.Cell_ID.trim(),
            GT_Target: (d.GT_Target || "").trim(),
            Pred_Target: (d.Pred_Target || "").trim(),
            GT_Displacement: +d.GT_Displacement,
            Predicted_Displacement: +d.Predicted_Displacement
        };
    })
]).then(function (results) {

    var summary = results[0].filter(function (d) { return d.Model !== "" && !isNaN(d.Precision); });
    var detail = results[1].filter(function (d) {
        return d.Model !== "" && d.Cell_Line !== "" && d.Field !== "" && !isNaN(d.Precision);
    });
    var disp = results[2].filter(function (d) {
        return d.Model !== "" && d.Cell_Line !== "" &&
               !isNaN(d.GT_Displacement) && !isNaN(d.Predicted_Displacement);
    });

    if (!summary.length || !detail.length || !disp.length) {
        console.error("A CSV came back empty or with unexpected column names.",
            { summary: summary.length, detail: detail.length, displacement: disp.length });
        return;
    }

    // Shared model list, cell line list and model colors for every chart
    models = Array.from(new Set(
        summary.map(function (d) { return d.Model; }).concat(detail.map(function (d) { return d.Model; }))
    )).sort(d3.ascending);
    cellLines = Array.from(new Set(detail.map(function (d) { return d.Cell_Line; }))).sort(d3.ascending);

    var palette = { "LAP": "#5778a4", "LineageMapper": "#a87c9f", "Trackastra": "#85b6b2" };
    color = d3.scaleOrdinal()
        .domain(models)
        .range(models.map(function (mo, i) { return palette[mo] || d3.schemeTableau10[(i + 3) % 10]; }));

    drawBarChart(summary);
    drawHeatmap(detail);
    drawScatter(disp);
    drawCellChart(disp);
    drawDirectional(disp);

    d3.select("#clear-selection").on("click", clearSelection);
    d3.select(window).on("keydown.dashboard", function (event) {
        if (event.key === "Escape") clearSelection();
    });

    render();

}).catch(function (err) {
    console.error("Failed to load or draw the dashboard:", err);
});
