# Tracking Model Dashboard

**CPSC 4030 final project — Use Case 2: Choose a Model for a New Experiment**

[Open the interactive dashboard](https://samwhit36.github.io/) | [Project repository](https://github.com/samwhit36/samwhit36.github.io)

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

**Tool and model:**

**Prompt:**

**Response:**

**How the output was used or modified:**

### Entry 2

**Tool and model:**

**Prompt:**

**Response:**

**How the output was used or modified:**

### Entry 3

**Tool and model:**

**Prompt:**

**Response:**

**How the output was used or modified:**

### Entry 4

**Tool and model:**

**Prompt:**

**Response:**

**How the output was used or modified:**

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

**Tool and model:**

**Prompt:**

**Response:**

**How the output was used or modified:**

### Entry 9

**Tool and model:**

**Prompt:**

**Response:**

**How the output was used or modified:**

### Entry 10

**Tool and model:**

**Prompt:**

**Response:**

**How the output was used or modified:**
