import { fetchJSON, renderProjects } from "../global.js";
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7.9.0/+esm";

const projects = await fetchJSON("../lib/projects.json");
const projectsTitle = document.querySelector(".projects-title");
projectsTitle.textContent = `${projects.length} Projects`;
const projectsContainer = document.querySelector(".projects");
const searchInput = document.querySelector(".searchBar");
const svg = d3.select("#projects-plot");
const legend = d3.select(".legend");

let query = "";
let selectedYear = null;

const years = [...new Set(projects.map((project) => project.year))].sort(
  (a, b) => b - a,
);
const colors = d3.scaleOrdinal().domain(years).range(d3.schemeTableau10);
const arcGenerator = d3.arc().innerRadius(0).outerRadius(50);
const sliceGenerator = d3
  .pie()
  .sort(null)
  .value((d) => d.value);

function selectYear(year) {
  selectedYear = selectedYear === year ? null : year;
  updateProjects();
}

function renderPieChart(matchingProjects) {
  const data = d3
    .rollups(
      matchingProjects,
      (group) => group.length,
      (project) => project.year,
    )
    .sort(([a], [b]) => b - a)
    .map(([year, count]) => ({ label: year, value: count }));

  svg
    .selectAll("path")
    .data(sliceGenerator(data), (d) => d.data.label)
    .join("path")
    .attr("d", arcGenerator)
    .attr("fill", (d) => colors(d.data.label))
    .classed("selected", (d) => d.data.label === selectedYear)
    .on("click", (event, d) => selectYear(d.data.label));

  const items = legend
    .selectAll("li")
    .data(data, (d) => d.label)
    .join((enter) => {
      const item = enter.append("li").attr("class", "legend-item");
      item.append("span").attr("class", "swatch");
      item.append("span").attr("class", "year");
      item.append("em");
      return item;
    })
    .style("--color", (d) => colors(d.label))
    .classed("selected", (d) => d.label === selectedYear)
    .on("click", (event, d) => selectYear(d.label));
  items.select(".year").text((d) => d.label);
  items.select("em").text((d) => `(${d.value})`);
}

function updateProjects() {
  const matchingProjects = projects.filter((project) =>
    Object.values(project).join("\n").toLowerCase().includes(query),
  );
  const visibleProjects = matchingProjects.filter(
    (project) => selectedYear === null || project.year === selectedYear,
  );

  renderProjects(visibleProjects, projectsContainer, "h2");
  renderPieChart(matchingProjects);
}

searchInput.addEventListener("input", (event) => {
  query = event.target.value.toLowerCase();
  updateProjects();
});

updateProjects();
