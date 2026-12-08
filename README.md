# Tracking Model Dashboard

**CPSC 4030 final project — Use Case 2: Choose a Model for a New Experiment**

[Open the interactive dashboard](https://samwhit36.github.io/CPSC4030_ug5_FinalProject/) | [Project repository](https://github.com/samwhit36/CPSC4030_ug5_FinalProject)

## Project overview

Cell tracking links observations of cells across microscopy frames so researchers can study movement and other behaviors over time. This dashboard helps biologists compare automated tracking predictions with expert-annotated ground truth when choosing a model for a new experiment.

The dashboard compares LAP, LineageMapper, and Trackastra across the available cell lines and fields of view. It connects an overview of model performance with displacement comparisons and individual cell details, helping users examine where predictions agree with or differ from the annotations.

## Data and measures

The project uses the supplied ground-truth annotations and predicted cell links. The source data include the HEK293T, MCF10A, MDA-MB-231, and U87 cell lines. Ground-truth observations record cell positions and links between frames; model outputs predict links between cell observations.

- **Link precision** is the percentage of predicted links that match ground truth: correct predicted links divided by predicted links. The overview bar chart displays this value, even though its title refers to tracks.
- **Displacement** is the distance between linked cell positions, measured in pixels. Comparing predicted and ground-truth displacement reveals differences in movement magnitude. Equal displacement magnitudes do not necessarily mean the links or movement directions match.
- The heat map displays the **mean of field-level precision percentages** for each model and cell line; it is not necessarily a link-weighted overall percentage. The summary CSV also contains recall, but the dashboard's overview uses precision.

The source data and dashboard inputs are in the repository:

- `CPSC4030_6030_data/`: project data, including ground-truth positions used for cell details.
- `tracking_model_accuracy_summary.csv`: overall counts and model precision and recall.
- `tracking_model_field_accuracy.csv`: model performance by cell line and field of view.
- `displacement_comparison.csv`: ground-truth and predicted displacement for cell observations.

## Visualizations

1. **Correctly Predicted Tracks (%) by Model — bar chart.** Bar height shows each model's overall link precision. It provides a starting point for comparing the share of predicted links that match ground truth.
2. **Tracking Model Performance Across Cell Types — heat map.** Rows represent models and columns represent cell lines; color and labels show mean field-level precision. This helps reveal whether performance varies by cell line.
3. **Predicted vs Actual Cell Displacement — scatterplot.** Each point compares ground-truth displacement on the horizontal axis with predicted displacement on the vertical axis. Color identifies the model and shape identifies the cell line. Points near the equal-value diagonal have similar displacement magnitudes; points farther away highlight differences worth inspecting.
4. **Displacement Error by Model — cell detail chart.** After a scatterplot point is selected, bars show predicted minus ground-truth displacement for that cell observation across available models. Positive and negative values show overestimates and underestimates, respectively.
5. **Direction of Displacement — vector view.** For the selected cell observation, lines show the ground-truth and predicted movement vectors when the necessary positions are available. This helps distinguish predictions with similar distances but different directions. The plot uses image coordinates, with y increasing downward.

## Using the dashboard

- Click a model bar, a heat-map row or cell, or a scatterplot legend item to select a model or cell line. Linked views highlight matching data.
- Hover over marks for available details. In the scatterplot, scroll or pinch to zoom, drag to pan, and use **Reset zoom** or double-click to reset the view.
- Click a scatterplot point to inspect that cell observation in the displacement error and direction views. Click the selected point again to deselect it.
- Use **Clear selection** or press **Esc** to clear selections.

For example, start with the overall precision bars, select a model and cell line in the heat map, then zoom into the scatterplot and select a point with a noticeable displacement difference. Compare its error and direction across models in the detail views.

## Running locally

The dashboard uses HTML, JavaScript, and D3.js. From the repository directory, start a local web server so the browser can load the CSV files:

```bash
python3 -m http.server 8000
```

Then open [http://localhost:8000](http://localhost:8000). An internet connection is needed to load D3 from its CDN.

## AI prompts and responses

Record project-related AI interactions here. Include the tool and model when known, the prompt, the response, and how the output was used or modified.

### Entry 1

**Tool and model:** Claude Sonnet 5.5

**Prompt:** here is my js code, however it doesn't display the barchart:

**Response:** Your D3 logic looks correct, so the problem is most likely one of the following. Here they are in order of likelihood.

1. The CSV isn't loading (most common)
2. Column names don't match
3. The SVG element or its size

**How the output was used or modified:** I used this output in order to debug and fix the html file, which ultimately was giving me errors in running the bar chart code.

### Entry 2

**Tool and model:** Claude Sonnet 5.5

**Prompt:** is the Model the x-axis?

**Response:** Yes. Model is on the x-axis (one bar per model), and Precision_Percent is on the y-axis, giving each bar its height.

If you want it flipped, with models listed down the side and horizontal bars, I can rewrite it that way.

**How the output was used or modified:** The output was used to correctly display the barchart, getting clarification on what variables belonged on which axis.

### Entry 3

**Tool and model:** Claude Sonnet 5.5

**Prompt:** Now show me how to get a different color for each bar

**Response:** Add a color scale after your scales (next to xScale and yScale):

javascript
var colorScale = d3.scaleOrdinal()
    .domain(data.map(function (d) { return d.Model; }))
    .range(d3.schemeTableau10);

Then change the bar's fill. Find:

javascript
.attr("fill", "steelblue")

and replace it with:

javascript
.attr("fill", function (d) { return colorScale(d.Model); })

**How the output was used or modified:** The output was used to change the barchart code in the JS file in order to add different colors to each bar chart for readability and visualization.

### Entry 4

**Tool and model:** Claude Sonnet 5.5

**Prompt:** I need to add a scatterplot chart pulling from the csv file displacement_comparison.csv. The x-axis variable is GT_Displacement, the y-axis is Predicted_Displacement. Different colored points represent the different Model variable, and then the Cell_Line will be different shapes.

**Response:** I wrote scatter.js. It reads displacement_comparison.csv and plots GT_Displacement on the x-axis against Predicted_Displacement on the y-axis. Point color is the Model, and the shape is the Cell_Line, matching your image: circle for HEK293T, square for MCF10A, plus for MDA-MB-231, and X for U87.

To add it to your combined page, add one <svg> and one script tag:

html
<!--
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>Model Accuracy</title>
    <style>
        svg { display: block; margin: 20px auto; }
    </style>
</head>
<body>

    <svg id="barchart"></svg>
    <svg id="heatmap"></svg>
    <svg id="scatter"></svg>

    <script src="https://d3js.org/d3.v7.min.js"></script>
    <script src="barchart.js"></script>
    <script src="heatmap.js"></script>
    <script src="scatter.js"></script>

</body>
</html>-->

A few details:

X shape: D3 has no built-in X symbol, so the U87 points are D3's plus shape rotated 45°.
Legends: there are two on the right, one for model colors and one for cell line shapes. Both are built from the data, so extra models or cell lines appear automatically. Any cell line not in your four gets a fallback shape.
Reference line: I added a dashed y = x line, since points on it are perfect predictions. Both axes use the same range so it's a true diagonal. To remove it, delete the block under // ---------- y = x reference line.
Hover: hovering a point highlights it and shows a tooltip with the model, cell line, and both displacement values.
Overlap: the points are slightly transparent, so overlapping points stay visible. Change fill-opacity (0.75) if you want them more or less solid.

In your image, the circle and square look like hollow outlines, while the plus and X are solid. I made all four filled so the model colors are easy to read. If you want hollow circles and squares, I can adjust that.

**How the output was used or modified:** I used the code to create the baseline scatter plot, as I was having trouble writing the JS for it. I also used the updated html file in order to load them all appropriately.

### Entry 5

**Tool and model:** Claude Sonnet 5.5 Medium

**Prompt:** I have this scatterplot in D3.js and I want to add a zoom interaction to allow the points to be viewed better. (The prompt also contained the code for the scatterplot)

**Response:** The best way to implement a zoom is to make a clipped plot area (so zoomed points don't spill over the axes), keep references to the axes, and replace the points block and add the zoom behavior.

**How the output was used or modified:** The given output initially only allowed for zooming in. I edited the output to allow for zooming out as well for better use.

### Entry 6

**Tool and model:** Claude Sonnet 5.5 Medium

**Prompt:** The zoom function works now, but it is very slow and laggy, how can I fix that?

**Response:** The fix is to draw the points on a canvas and keep the axes, titles and legends in SVG. Canvas handles this many points fine, especially because zooming in skips every off-screen point.

**How the output was used or modified:** I edited and used the output to change the scatterplot to a canvas to make the entire website load quicker and make the functionality of the zoom smoother. Since the csv file being used for the scatterplot was so large, and the initial way it was created reloaded the entire dataset everytime it was interacted with, it was extremely slow. This new solution made it faster.

### Entry 7

**Tool and model:** Claude Sonnet 5.5 Medium

**Prompt:** I want to make a new plot that connects to the scatterplot. When an individual point is clicked in the scatterplot, the 4th chart shows that cells displacement difference across all three models.

**Response:** A scatter point is one row, but you can identify the same cell across models by Cell_Line + Field + Frame + Cell_ID. The ground-truth displacement is identical across models for the same cell, and about 91k cells have a row in all three models. That means: Clicking a point selects that cell at that frame. The scatterplot marks the cell's point from each model, and they line up vertically because they share the same ground truth. The new chart shows one bar per model for predicted − ground truth (signed, so you can see over- vs. under-estimates). If a model has no row for that cell, the chart says "no prediction". If a model has the cell more than once (about 2,500 rows do), it shows extra bars side by side.

**How the output was used or modified:** I edited the colors, spacing, and sizing of the output to make it match the rest of our dashboard. I had to work with both index.html and dashboard.js to make each visualization fit on the same page without scrolling.

### Entry 8

**Tool and model:** ChatGPT Codex (through ChatGPT Edu)

**Prompt:** Formulate a README template in accordance to the attached documents. Create a section for the AI prompts and responses, but do not fill it in. The template should include an outline that includes a short description of each visualization and how they help the overall goal be achieved.

**Response:** I have created a README template according to the attached documents. Included is a section for AI prompts and responses, as stated in one of the documents.

**How the output was used or modified:** The output was modified by filling in the README where necessary, and all information within the README that was formulated by AI was checked over for accuracy and relevance.

### Entry 9

**Tool and model:** ChatGPT Codex (through ChatGPT Edu)

**Prompt:** I would like to add a fifth visualization in D3. Using the CSV files, I would like to add a "direction of displacement" visualization for a cell when it is clicked on the scatterplot.

**Response:** Added a fifth D3 visualization that updates when you click a scatterplot point. It shows ground-truth and model displacement vectors from the selected cell, along with their horizontal and vertical displacement in pixels.

The visualization loads positions from the corresponding ground-truth CSV and displays a message if positions are unavailable. I also updated the layout for narrow screens.

**How the output was used or modified:** The output was the fifth visualization that occurs in the bottom right of our project's screen. After running the project locally, we realized that the spacing needed changed, as the scatterplot was too large to the point where you couldn't really gain any information from the fifth graph. From this, the output was modified to make the scatterplot slightly smaller to increase the size of the displacement vector visual.

### Entry 10

**Tool and model:**

**Prompt:**

**Response:**

**How the output was used or modified:**
