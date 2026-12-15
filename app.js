const apiKey = "17ceb783";
const movies = [
  { title: "Zero A.D.: The Birth of Christ", basePrice: 80000 },
  { title: "The Man with the Bag", basePrice: 80000 },
  { title: "Violent Night 2", basePrice: 80000 },
  { title: "Above the Below", basePrice: 80000 },
  { title: "The Hunger Games: Sunrise on the Reaping", basePrice: 80000 }
];
const seatRows = "ABCDEFGH";
const seatsPerRow = 10;
const available = 0;
const booked = 1;
const selected = 2;
const storageKey = "cinePosData";
const legacyStorageKey = "movieBookings";

let seatMapState = createEmptySeatMap();
let selectedMovie = "";
let vipApproved = false;

function createEmptySeatMap() {
  return Array.from({ length: seatRows.length }, () => Array(seatsPerRow).fill(available));
}

function getErrorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

function reportError(context, error) {
  console.error(`${context}:`, error);
  const message = document.getElementById("app-error");
  message.textContent = `${context}: ${getErrorMessage(error)}`;
  message.hidden = false;
}

function clearError() {
  const message = document.getElementById("app-error");
  message.textContent = "";
  message.hidden = true;
}

async function fetchMovies(movieDefinitions) {
  return Promise.all(movieDefinitions.map(async (movie) => {
    const url = `https://omdbapi.com/?t=${encodeURIComponent(movie.title)}&apikey=${apiKey}`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`OMDb request failed with status ${response.status}.`);
    }

    const details = await response.json();
    if (details.Response !== "True") {
      return { movie, details: null, error: details.Error || "Movie not found." };
    }

    return { movie, details, error: null };
  }));
}

function renderMovies(movieEntries) {
  const list = document.getElementById("movie-list");
  const fragment = document.createDocumentFragment();

  movieEntries.forEach(({ movie, details }) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    const poster = document.createElement("img");
    const movieDetails = document.createElement("span");
    const title = document.createElement("span");
    const year = document.createElement("span");
    const plot = document.createElement("span");
    const basePrice = document.createElement("span");

    button.type = "button";
    button.className = "movie-card navigation-link";
    button.dataset.movieTitle = movie.title;

    poster.src = details.Poster;
    poster.alt = "";
    poster.width = 100;

    movieDetails.className = "movie-details";
    title.className = "movie-title";
    title.textContent = details.Title;
    year.textContent = details.Year;
    plot.textContent = details.Plot;
    basePrice.textContent = `Base price: VND ${movie.basePrice.toLocaleString("vi-VN")}`;
    movieDetails.append(title, year, plot, basePrice);
    button.append(poster, movieDetails);
    item.append(button);
    fragment.append(item);
  });

  list.replaceChildren(fragment);
}

function renderSeatMap(movieTitle) {
  const destination = document.getElementById("seat-selection");
  const title = document.getElementById("seat-selection-title");
  const seatMap = document.getElementById("seat-map");
  seatMap.replaceChildren();
  title.textContent = `Seat layout for ${movieTitle}`;

  seatRows.split("").forEach((row, rowIndex) => {
    const seatRow = document.createElement("div");
    const rowLabel = document.createElement("span");
    const isCoupleRow = row === "H";

    seatRow.className = "seat-row";
    rowLabel.className = "seat-row-label";
    rowLabel.textContent = row;
    seatRow.append(rowLabel);

    const groupSize = isCoupleRow ? 2 : 1;
    for (let start = 0; start < seatsPerRow; start += groupSize) {
      const seat = document.createElement("button");
      const seatNumbers = Array.from({ length: groupSize }, (_, offset) => start + offset + 1);
      const seatNames = seatNumbers.map((number) => `${row}${number}`);
      const states = seatNumbers.map((number) => seatMapState[rowIndex][number - 1]);
      const isOccupied = states.includes(booked);
      const isSelected = states.every((state) => state === selected);
      const isVip = "ABG".includes(row);

      seat.type = "button";
      seat.className = `seat ${isOccupied ? "seat-occupied" : "seat-available"}${isVip ? " seat-vip" : ""}${isCoupleRow ? " seat-couple" : ""}`;
      seat.textContent = seatNames.join("+");
      seat.dataset.seat = seatNames.join("+");
      seat.dataset.row = row;
      seat.dataset.start = String(start);
      seat.disabled = isOccupied;
      seat.setAttribute("aria-pressed", String(isSelected));
      seat.classList.toggle("seat-selected", isSelected);
      if (isCoupleRow) {
        seat.style.gridColumn = "span 2";
        seat.style.width = "100%";
      }
      seatRow.append(seat);
    }

    seatRow.append(rowLabel.cloneNode(true));
    seatMap.append(seatRow);
  });

  destination.hidden = false;
  updateCheckout();
}

function readStoredData() {
  try {
    const savedData = localStorage.getItem(storageKey);
    if (savedData !== null) {
      const parsed = JSON.parse(savedData);
      if (
        !parsed ||
        typeof parsed !== "object" ||
        !parsed.bookings ||
        typeof parsed.bookings !== "object" ||
        !Array.isArray(parsed.revenue) ||
        Object.values(parsed.bookings).some((seats) => !Array.isArray(seats)) ||
        parsed.revenue.some((entry) =>
          !entry ||
          typeof entry.movieTitle !== "string" ||
          !Number.isFinite(entry.amount)
        )
      ) {
        throw new Error("Saved booking data has an invalid format.");
      }
      return parsed;
    }

    const legacyData = localStorage.getItem(legacyStorageKey);
    if (legacyData === null) {
      return { bookings: {}, revenue: [] };
    }

    const legacyBookings = JSON.parse(legacyData);
    if (
      !legacyBookings ||
      typeof legacyBookings !== "object" ||
      Object.values(legacyBookings).some((seats) => !Array.isArray(seats))
    ) {
      throw new Error("Saved seat data has an invalid format.");
    }
    return { bookings: legacyBookings, revenue: [] };
  } catch (error) {
    throw new Error(`Could not read local booking data: ${getErrorMessage(error)}`);
  }
}

function writeStoredData(data) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(data));
  } catch (error) {
    throw new Error(`Could not save booking data: ${getErrorMessage(error)}`);
  }
}

function loadSeats(movieTitle) {
  try {
    const data = readStoredData();
    seatMapState = createEmptySeatMap();
    (data.bookings[movieTitle] || []).forEach((seatName) => {
      const match = /^([A-H])(\d{1,2})$/.exec(seatName);
      if (!match) return;
      const rowIndex = seatRows.indexOf(match[1]);
      const seatNumber = Number(match[2]);
      if (rowIndex >= 0 && seatNumber >= 1 && seatNumber <= seatsPerRow) {
        seatMapState[rowIndex][seatNumber - 1] = booked;
      }
    });
    clearError();
    return true;
  } catch (error) {
    reportError("Could not load booked seats", error);
    return false;
  }
}

function getSelectedSeatGroups() {
  const groups = [];
  seatRows.split("").forEach((row, rowIndex) => {
    const groupSize = row === "H" ? 2 : 1;
    for (let start = 0; start < seatsPerRow; start += groupSize) {
      const states = seatMapState[rowIndex].slice(start, start + groupSize);
      if (!states.every((state) => state === selected)) continue;
      const names = states.map((_, offset) => `${row}${start + offset + 1}`);
      groups.push({ row, label: names.join("+"), seatNames: names });
    }
  });
  return groups;
}

function updateSeatDisplay(element, label, seats) {
  element.hidden = seats.length === 0;
  if (seats.length > 0) {
    element.textContent = `${label}: ${seats.join(", ")}`;
  }
}

function updateCheckout() {
  const selectedGroups = getSelectedSeatGroups();
  const hasSeats = selectedGroups.length > 0;
  const hasVipSeats = selectedGroups.some((group) => "ABG".includes(group.row));
  const guestDetails = document.getElementById("guest-details");
  const checkoutEmpty = document.getElementById("checkout-empty");
  const checkoutSummary = document.getElementById("checkout-summary");
  const clearCheckout = document.getElementById("clear-checkout");
  const checkout = document.getElementById("checkout");

  updateSeatDisplay(
    document.getElementById("normal-seats"),
    "Normal Seats",
    selectedGroups.filter((group) => !"ABGH".includes(group.row)).map((group) => group.label)
  );
  updateSeatDisplay(
    document.getElementById("vip-seats"),
    "VIP Seats",
    selectedGroups.filter((group) => "ABG".includes(group.row)).map((group) => group.label)
  );
  updateSeatDisplay(
    document.getElementById("couple-seats"),
    "Couple Seats",
    selectedGroups.filter((group) => group.row === "H").map((group) => group.label)
  );

  document.getElementById("tiers").hidden = !hasSeats;
  guestDetails.hidden = !hasSeats;
  checkoutEmpty.hidden = hasSeats;
  checkoutSummary.hidden = !hasSeats;
  clearCheckout.disabled = !hasSeats;
  checkout.disabled = !hasSeats || (hasVipSeats && !vipApproved);
  document.getElementById("vip-approval").hidden = !hasVipSeats || vipApproved;
  document.getElementById("vip-pin-entry").hidden = !hasVipSeats || vipApproved;

  document.querySelectorAll("#seat-map [data-seat]").forEach((seat) => {
    const rowIndex = seatRows.indexOf(seat.dataset.row);
    const start = Number(seat.dataset.start);
    const groupSize = seat.dataset.row === "H" ? 2 : 1;
    const isSelected = seatMapState[rowIndex]
      .slice(start, start + groupSize)
      .every((state) => state === selected);
    seat.classList.toggle("seat-selected", isSelected);
    seat.setAttribute("aria-pressed", String(isSelected));
  });

  if (!hasSeats) return;
  document.getElementById("checkout-movie").textContent = selectedMovie;
  document.getElementById("total-price").textContent =
    `VND ${calculateCheckout().toLocaleString("vi-VN")}`;
}

function calculateCheckout() {
  const movie = movies.find((entry) => entry.title === selectedMovie);
  if (!movie) return 0;

  return seatMapState.reduce((total, row, rowIndex) => {
    const seatPrice = movie.basePrice * ("ABG".includes(seatRows[rowIndex]) ? 1.5 : 1);
    return total + row.reduce(
      (rowTotal, state) => rowTotal + (state === selected ? seatPrice : 0),
      0
    );
  }, 0);
}

function clearBooking() {
  seatMapState = seatMapState.map((row) =>
    row.map((state) => state === selected ? available : state)
  );
  vipApproved = false;
  document.getElementById("manager-pin").value = "";
  document.getElementById("guest-name").value = "";
  document.getElementById("guest-email").value = "";
  document.getElementById("guest-phone").value = "";
  document.getElementById("promotion-code").value = "";
  updateCheckout();
}

function checkout() {
  try {
    const data = readStoredData();
    const seatNames = getSelectedSeatGroups().flatMap((group) => group.seatNames);
    if (!selectedMovie || seatNames.length === 0) {
      throw new Error("Select at least one seat before checking out.");
    }
    const amount = calculateCheckout();
    data.bookings[selectedMovie] = Array.from(new Set([
      ...(data.bookings[selectedMovie] || []),
      ...seatNames
    ]));
    data.revenue.push({
      movieTitle: selectedMovie,
      amount,
      bookedAt: new Date().toISOString()
    });
    writeStoredData(data);
    clearError();
  } catch (error) {
    reportError("Could not complete booking", error);
    return;
  }

  clearBooking();
  if (!loadSeats(selectedMovie)) return;
  renderSeatMap(selectedMovie);
  renderRevenueReport();
  alert("Booking confirmed!");
}

function pickRandomSeat() {
  const availableGroups = [];
  seatRows.split("").forEach((row, rowIndex) => {
    const groupSize = row === "H" ? 2 : 1;
    for (let start = 0; start < seatsPerRow; start += groupSize) {
      const states = seatMapState[rowIndex].slice(start, start + groupSize);
      if (states.every((state) => state === available)) {
        availableGroups.push({ rowIndex, start, groupSize });
      }
    }
  });

  if (availableGroups.length === 0) {
    reportError("Auto-pick could not find a free seat", new Error("All seats are booked or selected."));
    return;
  }

  const choice = availableGroups[Math.floor(Math.random() * availableGroups.length)];
  for (let offset = 0; offset < choice.groupSize; offset += 1) {
    seatMapState[choice.rowIndex][choice.start + offset] = selected;
  }
  clearError();
  updateCheckout();
}

function renderRevenueReport() {
  try {
    const { revenue } = readStoredData();
    const revenueByMovie = revenue.reduce((totals, entry) => {
      totals[entry.movieTitle] = (totals[entry.movieTitle] || 0) + entry.amount;
      return totals;
    }, {});
    const entries = Object.entries(revenueByMovie);
    const total = entries.reduce((sum, [, amount]) => sum + amount, 0);
    document.getElementById("revenue-total").textContent =
      `VND ${total.toLocaleString("vi-VN")}`;
    document.getElementById("revenue-empty").hidden = entries.length > 0;
    drawRevenueChart(entries);
  } catch (error) {
    reportError("Could not load revenue report", error);
  }
}

function drawRevenueChart(entries) {
  const canvas = document.getElementById("revenue-chart");
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas is not available in this browser.");
  }

  const width = canvas.width;
  const height = canvas.height;
  const chartBottom = height - 75;
  const chartTop = 20;
  const chartHeight = chartBottom - chartTop;
  const chartLeft = 32;
  const chartWidth = width - chartLeft - 16;
  const maxRevenue = Math.max(...entries.map(([, amount]) => amount), 0);

  context.clearRect(0, 0, width, height);
  context.font = "12px sans-serif";
  context.textBaseline = "middle";
  context.strokeStyle = "#d1d5db";
  context.beginPath();
  context.moveTo(chartLeft, chartTop);
  context.lineTo(chartLeft, chartBottom);
  context.lineTo(width - 16, chartBottom);
  context.stroke();

  if (entries.length === 0) return;

  const slotWidth = chartWidth / entries.length;
  const barWidth = Math.min(48, slotWidth * 0.6);
  entries.forEach(([title, amount], index) => {
    const barHeight = maxRevenue > 0 ? (amount / maxRevenue) * chartHeight : 0;
    const x = chartLeft + slotWidth * index + (slotWidth - barWidth) / 2;
    const y = chartBottom - barHeight;
    context.fillStyle = "#0019a6";
    context.fillRect(x, y, barWidth, barHeight);
    context.fillStyle = "#374151";
    context.textAlign = "center";
    context.fillText(
      title.length > 13 ? `${title.slice(0, 12)}…` : title,
      x + barWidth / 2,
      chartBottom + 18
    );
    context.fillText(amount.toLocaleString("vi-VN"), x + barWidth / 2, Math.max(chartTop + 8, y - 10));
  });
}

document.getElementById("movie-list").addEventListener("click", (event) => {
  const button = event.target.closest(".movie-card");
  if (!button) return;

  const movieTitle = button.dataset.movieTitle;
  if (movieTitle === selectedMovie) return;

  clearBooking();
  document.querySelectorAll(".movie-card").forEach((movieCard) => {
    movieCard.classList.toggle("active", movieCard === button);
  });

  if (!loadSeats(movieTitle)) {
    document.getElementById("seat-selection").hidden = true;
    return;
  }
  selectedMovie = movieTitle;
  renderSeatMap(selectedMovie);
});

document.getElementById("seat-map").addEventListener("click", (event) => {
  const seat = event.target.closest("[data-seat]");
  if (!seat || seat.disabled) return;

  const rowIndex = seatRows.indexOf(seat.dataset.row);
  const start = Number(seat.dataset.start);
  const groupSize = seat.dataset.row === "H" ? 2 : 1;
  const nextState = seatMapState[rowIndex][start] === selected ? available : selected;
  for (let offset = 0; offset < groupSize; offset += 1) {
    seatMapState[rowIndex][start + offset] = nextState;
  }
  updateCheckout();
});

document.getElementById("auto-pick").addEventListener("click", pickRandomSeat);

document.getElementById("verify-pin").addEventListener("click", () => {
  const pin = document.getElementById("manager-pin").value;
  if (pin === "123456") {
    vipApproved = true;
    alert("Manager approved.");
  } else {
    alert("Incorrect PIN. Try again.");
  }
  updateCheckout();
});

document.getElementById("manager-pin").addEventListener("input", (event) => {
  event.target.value = event.target.value.replace(/\D/g, "").slice(0, 6);
});

document.getElementById("clear-checkout").addEventListener("click", () => {
  clearBooking();
});

document.getElementById("guest-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (confirm("Are you sure to proceed?")) {
    checkout();
  }
});

async function initializeMovies() {
  try {
    const entries = await fetchMovies(movies);
    const loadedMovies = entries.filter((entry) => entry.details);
    renderMovies(loadedMovies);
    const unavailableMovies = entries.filter((entry) => entry.error).map((entry) => entry.movie.title);
    if (unavailableMovies.length > 0) {
      reportError(`Could not load these movies: ${unavailableMovies.join(", ")}`, new Error("OMDb did not return movie details."));
    }
  } catch (error) {
    reportError("Could not load movies from OMDb", error);
  }
}

initializeMovies();
renderRevenueReport();
updateCheckout();
