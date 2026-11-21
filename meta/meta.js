import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7.9.0/+esm";
import scrollama from "https://cdn.jsdelivr.net/npm/scrollama@3.2.0/+esm";

let xScale;
let yScale;

async function loadData() {
  return d3.csv("loc.csv", (row) => ({
    ...row,
    line: Number(row.line),
    depth: Number(row.depth),
    length: Number(row.length),
    date: new Date(row.date + "T00:00" + row.timezone),
    datetime: new Date(row.datetime),
  }));
}

function processCommits(data) {
  return d3
    .groups(data, (d) => d.commit)
    .map(([commit, lines]) => {
      const { author, date, time, timezone, datetime } = lines[0];
      const ret = {
        id: commit,
        url: "https://github.com/stefanboca/dsc106-portfolio/commit/" + commit,
        author,
        date,
        time,
        timezone,
        datetime,
        hourFrac: datetime.getHours() + datetime.getMinutes() / 60,
        totalLines: lines.length,
      };

      Object.defineProperty(ret, "lines", { value: lines, enumerable: false });
      return ret;
    })
    .sort((a, b) => a.datetime - b.datetime);
}

function renderCommitInfo(data, commits) {
  const dl = d3.select("#stats").append("dl").attr("class", "stats");

  dl.append("dt").text("Commits");
  dl.append("dd").text(commits.length);
  dl.append("dt").text("Files");
  dl.append("dd").text(d3.group(data, (d) => d.file).size);
  dl.append("dt").html('Total <abbr title="Lines of code">LOC</abbr>');
  dl.append("dd").text(data.length);
  dl.append("dt").text("Max depth");
  dl.append("dd").text(d3.max(data, (d) => d.depth));
  dl.append("dt").text("Longest line");
  dl.append("dd").text(d3.max(data, (d) => d.length));
  dl.append("dt").text("Max Lines");
  dl.append("dd").text(d3.max(data, (d) => d.line));
}

function renderTooltipContent(commit) {
  const link = document.getElementById("commit-link");
  link.href = commit.url;
  link.textContent = commit.id;
  document.getElementById("commit-date").textContent =
    commit.datetime.toLocaleString("en", { dateStyle: "full" });
  document.getElementById("commit-tooltip-time").textContent =
    commit.datetime.toLocaleString("en", { timeStyle: "short" });
  document.getElementById("commit-author").textContent = commit.author;
  document.getElementById("commit-lines").textContent = commit.totalLines;
}

function updateTooltipVisibility(isVisible) {
  document.getElementById("commit-tooltip").hidden = !isVisible;
}

function updateTooltipPosition(event) {
  const tooltip = document.getElementById("commit-tooltip");
  tooltip.style.left = `${event.clientX}px`;
  tooltip.style.top = `${event.clientY}px`;
}

function isCommitSelected(selection, commit) {
  if (!selection) return false;
  const [[x0, y0], [x1, y1]] = selection;
  const x = xScale(commit.datetime);
  const y = yScale(commit.hourFrac);
  return x >= x0 && x <= x1 && y >= y0 && y <= y1;
}

function renderSelectionCount(selectedCommits) {
  document.getElementById("selection-count").textContent =
    `${selectedCommits.length || "No"} commits selected`;
}

function renderLanguageBreakdown(selectedCommits) {
  const container = document.getElementById("language-breakdown");
  container.innerHTML = "";
  if (selectedCommits.length === 0) return;

  const lines = selectedCommits.flatMap((commit) => commit.lines);
  const breakdown = d3.rollup(lines, (group) => group.length, (d) => d.type);
  for (const [language, count] of breakdown) {
    const formatted = d3.format(".1~%")(count / lines.length);
    d3.select(container).append("dt").text(language);
    d3.select(container).append("dd").text(`${count} lines (${formatted})`);
  }
}

function updateBrushSelection(selection) {
  const selectedCommits = selection
    ? filteredCommits.filter((commit) => isCommitSelected(selection, commit))
    : [];
  d3.selectAll("#chart circle").classed("selected", (commit) =>
    isCommitSelected(selection, commit),
  );
  renderSelectionCount(selectedCommits);
  renderLanguageBreakdown(selectedCommits);
}

function createBrushSelector(svg) {
  svg.call(d3.brush().on("start brush end", (event) => {
    updateBrushSelection(event.selection);
  }));
  svg.selectAll(".overlay ~ *").raise();
  svg.select(".dots").raise();
}

function renderScatterPlot() {
  const width = 1000;
  const height = 600;
  const margin = { top: 10, right: 10, bottom: 30, left: 20 };
  const usableArea = {
    top: margin.top,
    right: width - margin.right,
    bottom: height - margin.bottom,
    left: margin.left,
    width: width - margin.left - margin.right,
  };

  const svg = d3
    .select("#chart")
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .style("overflow", "visible");

  xScale = d3
    .scaleTime()
    .range([usableArea.left, usableArea.right]);
  yScale = d3
    .scaleLinear()
    .domain([0, 24])
    .range([usableArea.bottom, usableArea.top]);

  svg
    .append("g")
    .attr("class", "gridlines")
    .attr("transform", `translate(${usableArea.left}, 0)`)
    .call(d3.axisLeft(yScale).tickFormat("").tickSize(-usableArea.width));

  svg
    .append("g")
    .attr("class", "x-axis")
    .attr("transform", `translate(0, ${usableArea.bottom})`);
  svg
    .append("g")
    .attr("class", "y-axis")
    .attr("transform", `translate(${usableArea.left}, 0)`)
    .call(
      d3.axisLeft(yScale).tickFormat((d) => String(d % 24).padStart(2, "0") + ":00"),
    );

  svg.append("g").attr("class", "dots");
  createBrushSelector(svg);
}

function updateScatterPlot(commits) {
  const svg = d3.select("#chart svg");
  const [start, end] = d3.extent(commits, (d) => d.datetime);
  xScale.domain([start, end]);

  const xAxis = d3.axisBottom(xScale).ticks(5);
  if (+start === +end) {
    xAxis.tickValues([start]).tickFormat(d3.timeFormat("%b %d"));
  }
  const xAxisGroup = svg.select(".x-axis");
  xAxisGroup.selectAll("*").remove();
  xAxisGroup.call(xAxis);

  const [minLines, maxLines] = d3.extent(commits, (d) => d.totalLines);
  const rScale = d3
    .scaleSqrt()
    .domain([minLines, maxLines])
    .range([2, 30]);
  const sortedCommits = d3.sort(commits, (d) => -d.totalLines);
  svg.select(".dots")
    .selectAll("circle")
    .data(sortedCommits, (d) => d.id)
    .join("circle")
    .attr("cx", (d) => xScale(d.datetime))
    .attr("cy", (d) => yScale(d.hourFrac))
    .attr("r", (d) => rScale(d.totalLines))
    .attr("fill", "steelblue")
    .style("fill-opacity", 0.7)
    .on("mouseenter", (event, commit) => {
      d3.select(event.currentTarget).style("fill-opacity", 1);
      renderTooltipContent(commit);
      updateTooltipVisibility(true);
      updateTooltipPosition(event);
    })
    .on("mouseleave", (event) => {
      d3.select(event.currentTarget).style("fill-opacity", 0.7);
      updateTooltipVisibility(false);
    });

  updateTooltipVisibility(false);
  updateBrushSelection(d3.brushSelection(svg.node()));
}

function updateFileDisplay(filteredCommits) {
  const lines = filteredCommits.flatMap((commit) => commit.lines);
  const files = d3.groups(lines, (line) => line.file)
    .map(([name, lines]) => ({ name, lines }))
    .sort((a, b) => b.lines.length - a.lines.length);

  const rows = d3.select("#files")
    .selectAll(":scope > div")
    .data(files, (file) => file.name)
    .join((enter) => enter.append("div").call((row) => {
      const label = row.append("dt");
      label.append("code");
      label.append("small");
      row.append("dd");
    }));

  rows.select("code").text((file) => file.name);
  rows.select("small").text((file) =>
    `${file.lines.length} ${file.lines.length === 1 ? "line" : "lines"}`,
  );
  rows.select("dd")
    .selectAll("div")
    .data((file) => file.lines)
    .join("div")
    .attr("class", "loc")
    .style("--color", (line) => colors(line.type));
}

function updateScatterPlotUntil(maxTime) {
  filteredCommits = commits.filter((commit) => commit.datetime <= maxTime);
  updateScatterPlot(filteredCommits);
}

function onTimeSliderChange() {
  commitProgress = Number(commitSlider.value);
  commitMaxTime = timeScale.invert(commitProgress);
  commitTime.dateTime = commitMaxTime.toISOString();
  commitTime.textContent = commitMaxTime.toLocaleString("en", {
    dateStyle: "long",
    timeStyle: "short",
  });
  updateScatterPlotUntil(commitMaxTime);
  updateFileDisplay(filteredCommits);
}

function onStepEnter({ element }) {
  updateScatterPlotUntil(element.__data__.datetime);
}

const data = await loadData();
const commits = processCommits(data);
const timeScale = d3.scaleTime()
  .domain(d3.extent(commits, (commit) => commit.datetime))
  .range([0, 100]);
const colors = d3.scaleOrdinal(d3.schemeTableau10)
  .domain(d3.union(data.map((line) => line.type)));
const commitSlider = document.getElementById("commit-progress");
const commitTime = document.getElementById("commit-time");
let commitProgress = 100;
let commitMaxTime = timeScale.invert(commitProgress);
let filteredCommits = commits;

renderCommitInfo(data, commits);
renderScatterPlot();
commitSlider.addEventListener("input", onTimeSliderChange);
onTimeSliderChange();

d3.select("#scatter-story")
  .selectAll(".step")
  .data(commits, (commit) => commit.id)
  .join("div")
  .attr("class", "step")
  .html((commit, index) => {
    const date = commit.datetime.toLocaleString("en", {
      dateStyle: "full",
      timeStyle: "short",
    });
    const files = d3.group(commit.lines, (line) => line.file).size;
    return `<p>On ${date}, I made <a href="${commit.url}" target="_blank" rel="noopener">${index === 0 ? "my first commit" : `commit ${commit.id}`}</a>.
      I edited ${commit.totalLines} ${commit.totalLines === 1 ? "line" : "lines"} across ${files} ${files === 1 ? "file" : "files"}.</p>`;
  });

scrollama()
  .setup({
    container: "#scrolly-1",
    step: "#scrolly-1 .step",
  })
  .onStepEnter(onStepEnter);
