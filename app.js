const apiKey = "17ceb783"
const movieTitles = [
  "Zero A.D.: The Birth of Christ",
  "The Man with the Bag",
  "Violent Night 2",
  "Above the Below",
  "The Hunger Games: Sunrise on the Reaping"
];
const occupiedSeats = new Set();
const selectedSeats = new Set();
let selectedMovie = "";
let vipApproved = false;

// MARK: - Functions

// Fetch Movies
async function fetchMovie(titles) {
  const requests = titles.map(async (title) => {
    const url = `https://omdbapi.com/?t=${encodeURIComponent(title)}&apikey=${apiKey}`;
    const response = await fetch(url);
    return response.json();
  });

  const results = await Promise.all(requests);

  return results.filter((movies) => movies.Response === "True");
}

// Render Movies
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

// Actions
fetchMovie(movieTitles).then((movies) => renderMovie(movies));

// Render Seat Map
function renderSeatMap(movieTitle) {
  const destination = document.getElementById("seat-selection");
  const title = document.getElementById("seat-selection-title");
  const seatMap = document.getElementById("seat-map");
  const rows = "ABCDEFGH";

  title.textContent = `Seat layout for ${movieTitle}`;
  seatMap.replaceChildren();

  for (const row of rows) {
    const seatRow = document.createElement("div");
    const rowLabel = document.createElement("span");

    seatRow.className = "seat-row";
    rowLabel.className = "seat-row-label";
    rowLabel.textContent = row;
    seatRow.append(rowLabel);

    const isCoupleRow = row === "H";
    const rowSeatCount = isCoupleRow ? 5 : 10;

    for (let index = 0; index < rowSeatCount; index += 1) {
      const seat = document.createElement("button");
      const firstNumber = isCoupleRow ? index * 2 + 1 : index + 1;
      const seatNumbers = isCoupleRow ? [firstNumber, firstNumber + 1] : [firstNumber];
      const seatName = seatNumbers.map((number) => `${row}${number}`).join("+");
      const isOccupied = seatNumbers.some((number) => occupiedSeats.has(`${row}${number}`));
      const isVip = "ABG".includes(row);

      seat.type = "button";
      seat.className = `seat ${isOccupied ? "seat-occupied" : "seat-available"}${isVip ? " seat-vip" : ""}${isCoupleRow ? " seat-couple" : ""}`;
      seat.textContent = seatName;
      seat.dataset.seat = seatName;
      seat.disabled = isOccupied;
      if (isCoupleRow) {
        seat.style.gridColumn = "span 2";
        seat.style.width = "100%";
      }
      seat.classList.toggle("seat-selected", selectedSeats.has(seatName));
      seatRow.append(seat);
    }

    seatRow.append(rowLabel.cloneNode(true));
    seatMap.append(seatRow);
  }

  destination.hidden = false;
  updateCheckout();
}

// Load Seats From Storage
function loadSeats(movie) {
  occupiedSeats.clear();
  const allBookings = JSON.parse(localStorage.getItem("movieBookings")) || {};
  const savedSeats = allBookings[movie] || [];

  savedSeats.forEach((seat) => occupiedSeats.add(seat));
}

// Update Checkout
function updateCheckout() {
  const guestDetails = document.getElementById("guest-details");
  const checkoutEmpty = document.getElementById("checkout-empty");
  const checkoutSummary = document.getElementById("checkout-summary");
  const clearCheckout = document.getElementById("clear-checkout");
  const hasSeats = selectedSeats.size > 0;

  const vipApproval = document.getElementById("vip-approval");
  const vipPinEntry = document.getElementById("vip-pin-entry");
  const hasVipSeats = Array.from(selectedSeats).some((seat) => "ABG".includes(seat[0]));

  const sortedSeats = Array.from(selectedSeats).sort((first, second) => {
    return first[0].localeCompare(second[0]) || Number(first.slice(1)) - Number(second.slice(1));
  });
  const vipSeats = sortedSeats.filter((seat) => "ABG".includes(seat[0]));
  const coupleSeats = sortedSeats.filter((seat) => seat[0] === "H");
  const normalSeats = sortedSeats.filter((seat) => !"ABGH".includes(seat[0]));
  const tiers = document.getElementById("tiers");
  const normal = document.getElementById("normal-seats");
  const vip = document.getElementById("vip-seats");
  const couple = document.getElementById("couple-seats");

  const totalPrice = document.getElementById("total-price");
  const checkout = document.getElementById("checkout");

  updateSeatDisplay(normal, "Normal Seats", normalSeats);
  updateSeatDisplay(vip, "VIP Seats", vipSeats);
  updateSeatDisplay(couple, "Couple Seats", coupleSeats);

  tiers.hidden = !hasSeats;
  guestDetails.hidden = !hasSeats;
  checkoutEmpty.hidden = hasSeats;
  checkoutSummary.hidden = !hasSeats;
  clearCheckout.disabled = !hasSeats;

  document.querySelectorAll("#seat-map [data-seat]").forEach((seat) => {
    seat.classList.toggle("seat-selected", selectedSeats.has(seat.dataset.seat));
  });

  if (!hasSeats) return;

  document.getElementById("checkout-movie").textContent = selectedMovie;
  vipApproval.hidden = !hasVipSeats || vipApproved;
  vipPinEntry.hidden = vipApproved;
  checkout.disabled = hasVipSeats && !vipApproved;

  totalPrice.textContent = `VND ${calculateCheckout().toLocaleString()}`
}

function calculateCheckout() {
  let basePrice = 80000;
  let total = 0;
  selectedSeats.forEach ((seat) => {
    const row = seat.charAt(0);
    switch (true) {
      case row === "H":
        total += basePrice * 2;
        break;
      case ["A", "B", "G"].includes(row):
        total += basePrice * 1.5;
        break;
      default:
        total += basePrice;
    }
  })
  return total;
}

function checkout() {
    // 1. Load existing bookings so saving doesn't overwrite everything. Pulling everything about and save again.
    const allBookings = JSON.parse(localStorage.getItem("movieBookings")) || {};
    const existingSeats = allBookings[selectedMovie] || [];

    // 2. Flatten couple seats ("H1+H2" -> "H1", "H2") and merge with existing
    const newlyBooked = Array.from(selectedSeats).flatMap((seat) => seat.split("+"));
    const updatedSeats = new Set([...existingSeats, ...newlyBooked]);

    allBookings[selectedMovie] = [...updatedSeats];
    localStorage.setItem("movieBookings", JSON.stringify(allBookings));

    clearBooking();
    loadSeats(selectedMovie);
    renderSeatMap(selectedMovie);
    alert("Booking confirmed!");
  }

function clearBooking() {
  selectedSeats.clear();
  vipApproved = false;
  document.getElementById("manager-pin").value = "";
  document.getElementById("guest-name").value = "";
  document.getElementById("guest-email").value = "";
  document.getElementById("guest-phone").value = "";
  document.getElementById("promotion-code").value = "";
}

// MARK: - Helper Functions
function updateSeatDisplay(element, label, seats) {
  if (seats.length > 0) {
    element.textContent = `${label}: ${seats.join(", ")}`;
    element.hidden = false;
  } else {
    element.hidden = true;
  }
}

// MARK: - Button Actions
document.getElementById("movie-list").addEventListener("click", (event) => {
  const button = event.target.closest(".movie-card");
  if (!button) return;
  const movieTitle = button.querySelector(".movie-title").textContent;
  if (movieTitle === selectedMovie) return;

  document.querySelectorAll(".movie-card").forEach((movieCard) => {
    const isSelected = movieCard === button;
    movieCard.classList.toggle("active", isSelected);
  });

  clearBooking();
  selectedMovie = movieTitle;
  loadSeats(selectedMovie);
  renderSeatMap(selectedMovie);
});

document.getElementById("seat-map").addEventListener("click", (event) => {
  const seat = event.target.closest("[data-seat]");
  if (!seat || seat.disabled) return;

  const seatName = seat.dataset.seat;
  if (selectedSeats.has(seatName)) {
    selectedSeats.delete(seatName);
  } else {
    selectedSeats.add(seatName);
  }

  updateCheckout();
});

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

// Limit to 6 digits
document.getElementById("manager-pin").addEventListener("input", (event) => {
  event.target.value = event.target.value.replace(/\D/g, "").slice(0, 6);
});

document.getElementById("clear-checkout").addEventListener("click", () => {
  clearBooking();
  updateCheckout();
});


document.getElementById("guest-form").addEventListener("submit", (e) => {
  e.preventDefault();

  const confirmation = confirm("Are you sure to proceed?");

  if (confirmation) {
    checkout()
  }
})

