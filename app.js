const apiKey = "17ceb783"
const movieTitles = [
  "Zero A.D.: The Birth of Christ",
  "The Man with the Bag",
  "Violent Night 2",
  "Above the Below",
  "The Hunger Games: Sunrise on the Reaping"
];

async function fetchMovie(titles) {
  const requests = titles.map(async (title) => {
    const url = `https://omdbapi.com/?t=${encodeURIComponent(title)}&apikey=${apiKey}`;
    const response = await fetch(url);
    return response.json();
  });

  const results = await Promise.all(requests);

  return results.filter((movies) => movies.Response === "True");
}

function renderMovie(movies) {
  const list = document.getElementById("movie-list");
  const fragment = document.createDocumentFragment();

  movies.forEach((movie) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    const poster = document.createElement("img");
    const details = document.createElement("span");
    const title = document.createElement("span");
    const year = document.createElement("span");
    const plot = document.createElement("span");

    button.type = "button";
    button.className = "movie-card navigation-link";
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-controls", "seat-selection");

    poster.src = movie.Poster;
    poster.alt = "";
    poster.width = 100;

    details.className = "movie-details";
    title.className = "movie-title";
    title.textContent = movie.Title;
    year.textContent = movie.Year;
    plot.textContent = movie.Plot;
    details.append(title, year, plot);
    button.append(poster, details);
    item.append(button);
    fragment.append(item);
  });

  list.replaceChildren(fragment);
}

function renderSeatMap(movieTitle) {
  const destination = document.getElementById("seat-selection");
  const title = document.getElementById("seat-selection-title");
  const seatMap = document.getElementById("seat-map");
  const rows = "ABCDEFGH";
  const occupiedSeats = new Set(["A4", "A5", "B4", "C7", "D2", "D8", "E3", "F6", "G5", "H9"]);

  title.textContent = `Seat layout for ${movieTitle}`;
  seatMap.setAttribute("aria-label", `Seat layout for ${movieTitle}. Gray seats are occupied; blue seats are available.`);
  seatMap.replaceChildren();

  for (const row of rows) {
    const seatRow = document.createElement("div");
    const rowLabel = document.createElement("span");

    seatRow.className = "seat-row";
    rowLabel.className = "seat-row-label";
    rowLabel.textContent = row;
    seatRow.append(rowLabel);

    for (let number = 1; number <= 10; number += 1) {
      const seat = document.createElement("span");
      const isOccupied = occupiedSeats.has(`${row}${number}`);

      seat.className = `seat ${isOccupied ? "seat-occupied" : "seat-available"}`;
      seat.setAttribute("aria-hidden", "true");
      seatRow.append(seat);
    }

    seatRow.append(rowLabel.cloneNode(true));
    seatMap.append(seatRow);
  }

  destination.hidden = false;
}

document.getElementById("movie-list").addEventListener("click", (event) => {
  const button = event.target.closest(".movie-card");
  if (!button) return;

  document.querySelectorAll(".movie-card").forEach((movieCard) => {
    const isSelected = movieCard === button;
    movieCard.classList.toggle("active", isSelected);
    movieCard.setAttribute("aria-expanded", String(isSelected));
  });

  renderSeatMap(button.querySelector(".movie-title").textContent);
});

fetchMovie(movieTitles).then((movies) => renderMovie(movies));


