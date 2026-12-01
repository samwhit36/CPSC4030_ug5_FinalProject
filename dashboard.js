// dashboard.js
// Linked dashboard: bar chart + heat map + scatterplot + field-of-view selector.
// Replaces barchart.js, heatmap.js and scatter.js. Requires D3 v6+.

// ---------- CSV files (CHANGE `detail` to your real file name) ----------
var FILES = {
    summary: "tracking_model_accuracy_summary.csv",   // Model, Precision_Percent
    detail: "tracking_model_field_accuracy.csv",            // Model, Cell_Line, Field, Precision_Percent, ...
    displacement: "displacement_comparison.csv"       // Model, Cell_Line, GT_Displacement, Predicted_Displacement (+ Field, optional)
};

// ---------- Shared selection state ----------
var state = { model: null, cell: null, field: null };
var updaters = [];            // each chart registers a function that restyles it
var models, cellLines, color; // filled in once the data loads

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
    d3.select("#selection-label").text(
        parts.length
            ? "Selected \u2192 " + parts.join("  \u00b7  ")
            : "Nothing selected. Click a bar, a heat map cell, a legend item, or a field of view."
    );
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
    var W = 500, H = 280, m = { top: 55, right: 15, bottom: 40, left: 70 };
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
        .attr("text-anchor", "middle").attr("font-size", 12)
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
    var W = 500, H = 300, m = { top: 85, right: 15, bottom: 50, left: 105 };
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
    var W = 600, H = 580, m = { top: 80, right: 20, bottom: 75, left: 65 };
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
        .attr("text-anchor", "middle").attr("font-size", 12)
        .text("Ground Truth Displacement (pixels)");
    svg.append("text")
        .attr("transform", "rotate(-90)")
        .attr("x", -(m.top + ih / 2)).attr("y", 16)
        .attr("text-anchor", "middle").attr("font-size", 12)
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
    groups.forEach(function (gr) { gr.main = gr.all; });
    var anySel = false;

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
        .attr("text-anchor", "end").attr("font-size", 12)
        .attr("fill", "#2a6fb0").style("text-decoration", "underline")
        .text("Reset zoom")
        .on("click", resetZoom);
    svg.append("text")
        .attr("x", W - 10).attr("y", 72)
        .attr("text-anchor", "end").attr("font-size", 10).attr("fill", "#777")
        .attr("pointer-events", "none")
        .text("Scroll to zoom \u00b7 drag to pan \u00b7 double-click to reset");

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

    d3.select(canvas)
        .on("mousemove.tip", function (event) {
            if (!qt || event.buttons) { tip.style("display", "none"); return; }
            var p = d3.pointer(event, canvas);
            var t = d3.zoomTransform(canvas);
            var dx = xB.invert(t.invertX(p[0])) / maxDom;
            var dy = yB.invert(t.invertY(p[1])) / maxDom;
            var r = 8 / (Math.min(cssW, cssH) * t.k);
            var hit = qt.find(dx, dy, r);
            if (hit === undefined || !rowOk(disp[hit])) { tip.style("display", "none"); return; }
            var d = disp[hit];
            tip.style("display", "block")
                .style("left", (event.pageX + 12) + "px")
                .style("top", (event.pageY + 12) + "px")
                .text(d.Model + " / " + d.Cell_Line +
                    "\nGT: " + d.GT_Displacement.toFixed(2) +
                    "\nPredicted: " + d.Predicted_Displacement.toFixed(2));
        })
        .on("mouseleave.tip", function () { tip.style("display", "none"); });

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
    updaters.push(function () {
        anySel = !!(state.model || state.cell || state.field);
        groups.forEach(function (gr) {
            if (!anySel) { gr.main = gr.all; gr.dim = []; return; }
            if (!modelOk(gr.model) || !cellOk(gr.cell)) { gr.main = []; gr.dim = gr.all; return; }
            var hit = [], miss = [];
            for (var j = 0; j < gr.all.length; j++) {
                var p = gr.all[j];
                (rowOk(disp[p]) ? hit : miss).push(p);
            }
            gr.main = hit; gr.dim = miss;
        });
        modelItems.attr("opacity", function (mo) { return modelOk(mo) ? 1 : 0.35; });
        cellItems.attr("opacity", function (c) { return cellOk(c) ? 1 : 0.35; });
        scheduleDraw();
    });
}

/*
// =====================================================================
// 4. FIELD-OF-VIEW SELECTOR (precision of every field of view, by model)
// =====================================================================
function drawFieldSelector(detail) {
    var W = 1100, H = 320, m = { top: 80, right: 20, bottom: 80, left: 65 };
    var svg = makeSvg("#fov", W, H);
    if (!svg) return;

    var iw = W - m.left - m.right, ih = H - m.top - m.bottom;
    var g = svg.append("g").attr("transform", `translate(${m.left}, ${m.top})`);

    // Unique (cell line, field) pairs, grouped by cell line, fields in numeric order
    var fields = Array.from(new Set(detail.map(function (d) { return d.Cell_Line + "|" + d.Field; })))
        .map(function (k) {
            var p = k.split("|");
            return { key: k, cell: p[0], field: p.slice(1).join("|") };
        })
        .sort(function (a, b) {
            return d3.ascending(cellLines.indexOf(a.cell), cellLines.indexOf(b.cell)) ||
                   d3.ascending(fieldNumber(a.field), fieldNumber(b.field));
        });

    var x = d3.scaleBand()
        .domain(fields.map(function (f) { return f.key; }))
        .range([0, iw]).padding(0.15);

    var pExt = d3.extent(detail, function (d) { return d.Precision; });
    var y = d3.scaleLinear().domain([Math.floor(pExt[0]) - 1, 100]).range([ih, 0]);

    g.append("g").call(d3.axisLeft(y).ticks(5).tickFormat(function (d) { return d + "%"; }));
    g.append("g").attr("transform", `translate(0, ${ih})`)
        .call(d3.axisBottom(x).tickSize(0).tickFormat(function (k) { return k.split("|").slice(1).join("|"); }));

    addTitle(svg, 10, 28, "Precision by Field of View (click a field to select it)");
    var readout = svg.append("text").attr("x", 10).attr("y", 52).attr("font-size", 12).attr("fill", "#555");

    // Cell line group brackets under the field labels
    cellLines.forEach(function (c) {
        var ks = fields.filter(function (f) { return f.cell === c; });
        if (!ks.length) return;
        var x0 = x(ks[0].key), x1 = x(ks[ks.length - 1].key) + x.bandwidth();
        g.append("line")
            .attr("x1", x0).attr("x2", x1).attr("y1", ih + 30).attr("y2", ih + 30)
            .attr("stroke", "#888");
        g.append("text")
            .attr("x", (x0 + x1) / 2).attr("y", ih + 48)
            .attr("text-anchor", "middle").attr("font-size", 12)
            .text(c);
    });

    // Clickable column backgrounds
    var cols = g.selectAll(".fovcol").data(fields).enter().append("rect")
        .attr("class", "clickable")
        .attr("x", function (f) { return x(f.key); }).attr("y", 0)
        .attr("width", x.bandwidth()).attr("height", ih)
        .attr("fill", HIGHLIGHT).attr("fill-opacity", 0)
        .attr("pointer-events", "all")
        .on("click", function (event, f) { toggleField(f.cell, f.field); });

    // Dots, dodged side by side within each column
    var n = models.length;
    var dots = g.selectAll(".fovdot").data(detail).enter().append("circle")
        .attr("class", "clickable")
        .attr("cx", function (d) {
            var off = (models.indexOf(d.Model) - (n - 1) / 2) * 12;
            return x(d.Cell_Line + "|" + d.Field) + x.bandwidth() / 2 + off;
        })
        .attr("cy", function (d) { return y(d.Precision); })
        .attr("r", 5)
        .attr("fill", function (d) { return color(d.Model); })
        .attr("stroke", "white")
        .on("click", function (event, d) { toggleField(d.Cell_Line, d.Field); });

    dots.append("title").text(function (d) {
        return d.Model + " / " + d.Cell_Line + " / " + d.Field + ": " + d.Precision.toFixed(2) + "%";
    });

    updaters.push(function () {
        cols.attr("fill-opacity", function (f) {
            return state.cell === f.cell && state.field === f.field ? 0.3 : 0;
        });
        dots.attr("opacity", function (d) { return rowOk(d) ? 1 : 0.15; });

        if (state.field) {
            var rows = detail.filter(function (d) {
                return d.Cell_Line === state.cell && d.Field === state.field;
            }).sort(function (a, b) { return d3.ascending(a.Model, b.Model); });
            readout.text(state.cell + " \u00b7 " + state.field + ":   " +
                rows.map(function (r) { return r.Model + " " + r.Precision.toFixed(2) + "%"; }).join("     |     "));
        } else {
            readout.text("Showing all fields of view. Select one to filter the other charts.");
        }
    });
}
*/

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
    drawFieldSelector(detail);

    d3.select("#clear-selection").on("click", clearSelection);
    d3.select(window).on("keydown.dashboard", function (event) {
        if (event.key === "Escape") clearSelection();
    });

    render();

}).catch(function (err) {
    console.error("Failed to load or draw the dashboard:", err);
});
