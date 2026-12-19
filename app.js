const apiKey = "17ceb783";
const movies = [
  { title: "Insidious: Chapter 2", basePrice: 80000 },
  { title: "The Man with the Bag", basePrice: 80000 },
  { title: "Violent Night 2", basePrice: 80000 },
  { title: "How to Train Your Dragon: The Hidden World", basePrice: 80000 },
];
const seatRows = "ABCDEFGH";
const seatsPerRow = 10;
const roomNames = ["Room 1", "Room 2", "Room 3"];
const available = 0;
const booked = 1;
const selected = 2;
const storageKey = "cinePosData";
const legacyStorageKey = "movieBookings";

let seatMapState = createEmptyRoomMaps();
let selectedRoomIndex = 0;
let selectedMovie = "";
let loadedMovies = [];
let movieSortMode = "title";
let vipApproved = false;

// MARK: - Init Empty Objects
// Create empty seat map by returning an array of seats (this method using ArrayConstructor to take seatRows length and return an array of seats with 10 seats per rows and 5 rows)
function createEmptySeatMap() {
  return Array.from({ length: seatRows.length }, () => Array(seatsPerRow).fill(available));
}

// Create empty rooom map by mapping each created seat map to declaired roomNames
function createEmptyRoomMaps() {
  return roomNames.map(() => createEmptySeatMap());
}

// Create empty data for later
function createEmptyData() {
  return { bookings: {}, transactions: [], customers: {} };
}

// MARK: - Normalization/Validation
// Bookings
function normalizeBookings(bookings) {
  if (!bookings || typeof bookings !== "object" || Array.isArray(bookings)) {
    throw new Error("Saved seat data has an invalid format.");
  }
  const normalized = {};
  Object.entries(bookings).forEach(([title, savedRooms]) => {
    if (Array.isArray(savedRooms)) {
      normalized[title] = { "Room 1": savedRooms };
    } else if (savedRooms && typeof savedRooms === "object") {
      normalized[title] = savedRooms;
    } else {
      throw new Error("Saved seat data has an invalid format.");
    }
    Object.values(normalized[title]).forEach((seats) => {
      if (!Array.isArray(seats)) throw new Error("Saved seat data has an invalid format.");
    });
  });
  return normalized;
}

// Transactions
function normalizeTransactions(parsed) {
  const source = parsed.transactions || parsed.revenue || [];
  if (!Array.isArray(source)) throw new Error("Saved transaction data has an invalid format.");
  return source.map((entry) => {
    if (!entry || typeof entry.movieTitle !== "string" || !Number.isFinite(entry.amount)) {
      throw new Error("Saved transaction data has an invalid format.");
    }
    return {
      movieTitle: entry.movieTitle,
      amount: entry.amount,
      bookedAt: entry.bookedAt || new Date(0).toISOString(),
      customerId: typeof entry.customerId === "string" ? entry.customerId : "",
      customerName: entry.customerName || "",
      referrerId: entry.referrerId || "",
      roomId: entry.roomId || "Room 1",
      seatNames: Array.isArray(entry.seatNames) ? [...entry.seatNames] : [],
      vip: Boolean(entry.vip),
    };
  });
}

// Stored data
function normalizeStoredData(parsed) {
  if (!parsed || typeof parsed !== "object") {
    throw new Error("Saved booking data has an invalid format.");
  }
  return {
    bookings: normalizeBookings(parsed.bookings),
    transactions: normalizeTransactions(parsed),
    customers: normalizeCustomers(parsed.customers || {}),
  };
}

// Customers
function normalizeCustomers(customers) {
  if (!customers || typeof customers !== "object" || Array.isArray(customers)) {
    throw new Error("Saved customer data has an invalid format.");
  }
  return Object.fromEntries(Object.entries(customers).map(([id, customer]) => {
    if (!customer || typeof customer !== "object" || !Number.isFinite(customer.points)) {
      throw new Error("Saved customer data has an invalid format.");
    }
    return [id, { ...customer, customerId: id, referrerId: customer.referrerId || "" }];
  }));
}

// MARK: - Data Handling
// Read
function readStoredData() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved !== null) return normalizeStoredData(JSON.parse(saved));
    const legacy = localStorage.getItem(legacyStorageKey);
    return legacy === null ? createEmptyData() : {
      bookings: normalizeBookings(JSON.parse(legacy)),
      transactions: [],
      customers: {},
    };
  } catch (error) {
    throw new Error(`Could not read local booking data: ${getErrorMessage(error)}`);
  }
}

// Write
function writeStoredData(data) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(data));
  } catch (error) {
    throw new Error(`Could not save booking data: ${getErrorMessage(error)}`);
  }
}

// MARK: - Error Handling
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

// MARK: - Movies Functions
async function fetchMovies(movieDefinitions) {
  return Promise.all(movieDefinitions.map(async (movie) => {
    const url = `https://omdbapi.com/?t=${encodeURIComponent(movie.title)}&apikey=${apiKey}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`OMDb request failed with status ${response.status}.`);
    const details = await response.json();
    return details.Response === "True"
      ? { movie, details, error: null }
      : { movie, details: null, error: details.Error || "Movie not found." };
  }));
}

function getRevenueTotals(transactions) {
  return transactions.reduce((totals, transaction) => {
    totals[transaction.movieTitle] = (totals[transaction.movieTitle] || 0) +
      transaction.amount;
    return totals;
  }, {});
}

function sortMovies(entries, mode, transactions) {
  const revenueTotals = mode === "revenue" ? getRevenueTotals(transactions) : {};
  return [...entries].sort((left, right) => {
    if (mode === "revenue") {
      return (revenueTotals[right.movie.title] || 0) -
        (revenueTotals[left.movie.title] || 0);
    }
    return left.movie.title.localeCompare(right.movie.title);
  });
}

function renderMovieCard({ movie, details }) {
  const item = document.createElement("li");
  const button = document.createElement("button");
  const poster = document.createElement("img");
  const info = document.createElement("span");
  const title = document.createElement("span");
  const year = document.createElement("span");
  const plot = document.createElement("span");
  const price = document.createElement("span");
  button.type = "button";
  button.className = "movie-card navigation-link";
  button.classList.toggle("active", movie.title === selectedMovie);
  button.dataset.movieTitle = movie.title;
  poster.src = details.Poster;
  poster.alt = "";
  poster.width = 100;
  info.className = "movie-details";
  title.className = "movie-title";
  title.textContent = details.Title;
  year.textContent = details.Year;
  plot.textContent = details.Plot;
  price.textContent = `Base price: VND ${movie.basePrice.toLocaleString("vi-VN")}`;
  info.append(title, year, plot, price);
  button.append(poster, info);
  item.append(button);
  return item;
}

function renderMovies(entries) {
  const list = document.getElementById("movie-list");
  const fragment = document.createDocumentFragment();
  entries.forEach((entry) => fragment.append(renderMovieCard(entry)));
  list.replaceChildren(fragment);
}

function refreshMovieList() {
  try {
    const data = readStoredData();
    renderMovies(sortMovies(loadedMovies, movieSortMode, data.transactions));
  } catch (error) {
    reportError("Could not sort movies", error);
  }
}

// MARK: - Seats Functions
function getSeatNames(row, start, groupSize) {
  return Array.from({ length: groupSize }, (_, offset) => `${row}${start + offset + 1}`);
}

function createSeatButton(row, rowIndex, start, groupSize) {
  const seat = document.createElement("button");
  const states = seatMapState[selectedRoomIndex][rowIndex].slice(start, start + groupSize);
  const names = getSeatNames(row, start, groupSize);
  const isCouple = groupSize === 2;
  const isOccupied = states.includes(booked);
  const isSelected = states.every((state) => state === selected);
  seat.type = "button";
  seat.className = `seat ${isOccupied ? "seat-occupied" : "seat-available"}`;
  if ("ABG".includes(row)) seat.classList.add("seat-vip");
  if (isCouple) seat.classList.add("seat-couple");
  if (isCouple) seat.style.width = "100%";
  seat.textContent = names.join("+");
  seat.dataset.seat = names.join("+");
  seat.dataset.row = row;
  seat.dataset.start = String(start);
  seat.disabled = isOccupied;
  seat.setAttribute("aria-pressed", String(isSelected));
  seat.classList.toggle("seat-selected", isSelected);
  if (isCouple) seat.style.gridColumn = "span 2";
  return seat;
}

function renderSeatRow(row, rowIndex) {
  const seatRow = document.createElement("div");
  const label = document.createElement("span");
  const groupSize = row === "H" ? 2 : 1;
  seatRow.className = "seat-row";
  label.className = "seat-row-label";
  label.textContent = row;
  seatRow.append(label);
  for (let start = 0; start < seatsPerRow; start += groupSize) {
    seatRow.append(createSeatButton(row, rowIndex, start, groupSize));
  }
  seatRow.append(label.cloneNode(true));
  return seatRow;
}

function renderSeatMap() {
  const seatMap = document.getElementById("seat-map");
  seatMap.replaceChildren();
  seatRows.split("").forEach((row, index) => seatMap.append(renderSeatRow(row, index)));
  document.getElementById("seat-selection-title").textContent =
    `${selectedMovie} - ${roomNames[selectedRoomIndex]}`;
  document.getElementById("seat-selection").hidden = false;
  updateCheckout();
}

function loadSeatMaps(movieTitle) {
  try {
    const data = readStoredData();
    seatMapState = createEmptyRoomMaps();
    roomNames.forEach((roomName, roomIndex) => {
      const savedSeats = (data.bookings[movieTitle] || {})[roomName] || [];
      savedSeats.forEach((seatName) => {
        const match = /^([A-H])(\d{1,2})$/.exec(seatName);
        if (!match) return;
        const rowIndex = seatRows.indexOf(match[1]);
        const seatIndex = Number(match[2]) - 1;
        if (rowIndex >= 0 && seatIndex >= 0 && seatIndex < seatsPerRow) {
          seatMapState[roomIndex][rowIndex][seatIndex] = booked;
        }
      });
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
      const states = seatMapState[selectedRoomIndex][rowIndex].slice(start, start + groupSize);
      if (!states.every((state) => state === selected)) continue;
      groups.push({ row, label: getSeatNames(row, start, groupSize).join("+") });
    }
  });
  return groups;
}

function updateSeatDisplay(id, label, seatLabels) {
  const element = document.getElementById(id);
  element.hidden = seatLabels.length === 0;
  if (seatLabels.length) element.textContent = `${label}: ${seatLabels.join(", ")}`;
}

function updateCheckoutControls(hasSeats, hasVipSeats) {
  document.getElementById("tiers").hidden = !hasSeats;
  document.getElementById("guest-details").hidden = !hasSeats;
  document.getElementById("checkout-empty").hidden = hasSeats;
  document.getElementById("checkout-summary").hidden = !hasSeats;
  document.getElementById("clear-checkout").disabled = !hasSeats;
  document.getElementById("checkout").disabled = !hasSeats || (hasVipSeats && !vipApproved);
  document.getElementById("vip-approval").hidden = !hasVipSeats || vipApproved;
  document.getElementById("vip-pin-entry").hidden = !hasVipSeats || vipApproved;
}

function updateSeatButtons() {
  document.querySelectorAll("#seat-map [data-seat]").forEach((seat) => {
    const rowIndex = seatRows.indexOf(seat.dataset.row);
    const start = Number(seat.dataset.start);
    const size = seat.dataset.row === "H" ? 2 : 1;
    const states = seatMapState[selectedRoomIndex][rowIndex].slice(start, start + size);
    const isSelected = states.every((state) => state === selected);
    seat.classList.toggle("seat-selected", isSelected);
    seat.setAttribute("aria-pressed", String(isSelected));
  });
}


// MARK: - Checkout Functions
function updateCheckout() {
  const groups = getSelectedSeatGroups();
  const hasVipSeats = groups.some((group) => "ABG".includes(group.row));
  updateSeatDisplay("normal-seats", "Normal Seats",
    groups.filter((group) => !"ABGH".includes(group.row)).map((group) => group.label));
  updateSeatDisplay("vip-seats", "VIP Seats",
    groups.filter((group) => "ABG".includes(group.row)).map((group) => group.label));
  updateSeatDisplay("couple-seats", "Couple Seats",
    groups.filter((group) => group.row === "H").map((group) => group.label));
  updateCheckoutControls(groups.length > 0, hasVipSeats);
  updateSeatButtons();
  if (groups.length) updateCheckoutSummary();
}

function calculateCheckout() {
  const movie = movies.find((entry) => entry.title === selectedMovie);
  if (!movie) return 0;
  return seatMapState[selectedRoomIndex].reduce((total, row, rowIndex) => {
    const price = movie.basePrice * ("ABG".includes(seatRows[rowIndex]) ? 1.5 : 1);
    return total + row.reduce((sum, state) => sum + (state === selected ? price : 0), 0);
  }, 0);
}

function updateCheckoutSummary() {
  document.getElementById("checkout-movie").textContent = selectedMovie;
  document.getElementById("total-price").textContent =
    `VND ${calculateCheckout().toLocaleString("vi-VN")}`;
}

function clearBooking() {
  seatMapState = seatMapState.map((room) =>
    room.map((row) => row.map((state) => state === selected ? available : state)));
  vipApproved = false;
  ["manager-pin", "guest-name", "guest-email", "guest-phone", "customer-id", "referrer-id", "promotion-code"]
    .forEach((id) => { document.getElementById(id).value = ""; });
  updateCheckout();
}

function getAvailableSeats(roomIndex) {
  return seatMapState[roomIndex].flatMap((row, rowIndex) =>
    row.map((state, seatIndex) => state === available
      ? `${seatRows[rowIndex]}${seatIndex + 1}` : null).filter(Boolean));
}

function pickRandomSeat() {
  const groups = [];
  seatRows.split("").forEach((row, rowIndex) => {
    const size = row === "H" ? 2 : 1;
    for (let start = 0; start < seatsPerRow; start += size) {
      const states = seatMapState[selectedRoomIndex][rowIndex].slice(start, start + size);
      if (states.every((state) => state === available)) groups.push({ rowIndex, start, size });
    }
  });
  if (!groups.length) {
    reportError("Auto-pick could not find a free seat", new Error("All seats are booked or selected."));
    return;
  }
  const choice = groups[Math.floor(Math.random() * groups.length)];
  seatMapState[selectedRoomIndex][choice.rowIndex]
    .fill(selected, choice.start, choice.start + choice.size);
  clearError();
  updateCheckout();
}

// MARK: - Customers Functions
function createCustomer(data) {
  const customerId = document.getElementById("customer-id").value.trim();
  const referrerId = document.getElementById("referrer-id").value.trim();
  const existing = data.customers[customerId];
  if (referrerId && (!data.customers[referrerId] || referrerId === customerId)) {
    throw new Error("Referral ID must belong to a different existing customer.");
  }
  if (referrerId && createsReferralCycle(customerId, referrerId, data.customers)) {
    throw new Error("Referral IDs cannot form a cycle.");
  }
  if (existing && existing.referrerId && referrerId !== existing.referrerId) {
    throw new Error("This customer already has a different referral ID.");
  }
  data.customers[customerId] = {
    customerId,
    name: document.getElementById("guest-name").value.trim(),
    email: document.getElementById("guest-email").value.trim(),
    phone: document.getElementById("guest-phone").value.trim(),
    referrerId: existing?.referrerId || referrerId,
    points: existing?.points || 0,
  };
  return data.customers[customerId];
}

function createsReferralCycle(customerId, referrerId, customers) {
  const visited = new Set();
  let currentId = referrerId;
  while (currentId) {
    if (currentId === customerId || visited.has(currentId)) return true;
    visited.add(currentId);
    currentId = customers[currentId]?.referrerId;
  }
  return false;
}

function calculateReferralRewards(amount, referrerId, customers, level = 1) {
  if (!referrerId || level > 5 || !customers[referrerId]) return [];
  const reward = { customerId: referrerId, points: Math.floor(amount * 0.1) };
  return [reward, ...calculateReferralRewards(
    amount, customers[referrerId].referrerId, customers, level + 1
  )];
}

function applyReferralRewards(data, referrerId, amount) {
  const rewards = calculateReferralRewards(amount, referrerId, data.customers);
  rewards.forEach(({ customerId, points }) => {
    data.customers[customerId].points += points;
  });
}

function createTransaction(customer, seatNames) {
  return {
    movieTitle: selectedMovie,
    roomId: roomNames[selectedRoomIndex],
    customerId: customer.customerId,
    customerName: customer.name,
    referrerId: customer.referrerId,
    seatNames: [...seatNames],
    vip: seatNames.some((name) => "ABG".includes(name[0])),
    amount: calculateCheckout(),
    bookedAt: new Date().toISOString(),
  };
}

function saveTransaction(data, transaction) {
  const savedRooms = data.bookings[selectedMovie] || {};
  const oldSeats = savedRooms[transaction.roomId] || [];
  data.bookings[selectedMovie] = {
    ...savedRooms,
    [transaction.roomId]: [...new Set([...oldSeats, ...transaction.seatNames])],
  };
  data.transactions.push({ ...transaction, seatNames: [...transaction.seatNames] });
  applyReferralRewards(data, transaction.referrerId, transaction.amount);
}

function checkout() {
  try {
    const data = readStoredData();
    const seatNames = getSelectedSeatGroups().flatMap((group) =>
      group.label.split("+"));
    if (!selectedMovie || !seatNames.length) throw new Error("Select at least one seat.");
    const customer = createCustomer(data);
    const transaction = createTransaction(customer, seatNames);
    saveTransaction(data, transaction);
    writeStoredData(data);
    clearError();
  } catch (error) {
    reportError("Could not complete booking", error);
    return;
  }
  clearBooking();
  if (!loadSeatMaps(selectedMovie)) return;
  renderSeatMap();
  renderAllReports();
  refreshMovieList();
  alert("Booking confirmed!");
}

// MARK: - Report Functions
function getLocalDateKey(value) {
  const date = new Date(value);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")].join("-");
}

function getDailyRevenue(transactions, date = new Date()) {
  const today = getLocalDateKey(date);
  return transactions
    .filter((entry) => getLocalDateKey(entry.bookedAt) === today)
    .reduce((total, entry) => total + entry.amount, 0);
}

function getVipCustomers(transactions) {
  return [...new Set(transactions.filter((entry) => entry.vip)
    .map((entry) => entry.customerId).filter(Boolean))];
}

function renderInsightReport(data) {
  const vipIds = getVipCustomers(data.transactions);
  document.getElementById("vip-customer-report").textContent =
    vipIds.length ? `VIP customers: ${vipIds.join(", ")}` : "No VIP customers yet.";
  document.getElementById("daily-revenue-report").textContent =
    `Today's revenue: VND ${getDailyRevenue(data.transactions).toLocaleString("vi-VN")}`;
  const emptySeats = selectedMovie ? getAvailableSeats(selectedRoomIndex) : null;
  document.getElementById("empty-seat-report").textContent = emptySeats
    ? `Empty seats in ${roomNames[selectedRoomIndex]}: ${emptySeats.join(", ") || "none"}`
    : "Select a movie to view empty seats.";
}

function getRevenueEntries(transactions) {
  return Object.entries(getRevenueTotals(transactions));
}

// MARK: - UI Functions
function renderRevenueReport() {
  try {
    const data = readStoredData();
    const entries = getRevenueEntries(data.transactions);
    const total = entries.reduce((sum, [, amount]) => sum + amount, 0);
    document.getElementById("revenue-total").textContent =
      `VND ${total.toLocaleString("vi-VN")}`;
    document.getElementById("revenue-empty").hidden = entries.length > 0;
    drawRevenueChart(entries);
    renderInsightReport(data);
  } catch (error) {
    reportError("Could not load revenue report", error);
  }
}

function renderAllReports() {
  renderRevenueReport();
  renderTicketSearch();
}

function drawRevenueChart(entries) {
  const canvas = document.getElementById("revenue-chart");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is not available in this browser.");
  context.clearRect(0, 0, canvas.width, canvas.height);
  if (!entries.length) return;
  drawChartAxes(context, canvas);
  drawChartBars(context, canvas, entries);
}

function drawChartAxes(context, canvas) {
  const bottom = canvas.height - 75;
  context.strokeStyle = "#d1d5db";
  context.beginPath();
  context.moveTo(32, 20);
  context.lineTo(32, bottom);
  context.lineTo(canvas.width - 16, bottom);
  context.stroke();
}

function drawChartBars(context, canvas, entries) {
  const max = Math.max(...entries.map(([, amount]) => amount), 1);
  const slot = (canvas.width - 48) / entries.length;
  entries.forEach(([title, amount], index) => {
    const height = amount / max * (canvas.height - 95);
    const x = 32 + slot * index + slot * 0.2;
    drawChartBar(context, title, amount, x, canvas.height - 75 - height, slot * 0.6, height);
  });
}

function drawChartBar(context, title, amount, x, y, width, height) {
  context.fillStyle = "#0019a6";
  context.fillRect(x, y, width, height);
  context.fillStyle = "#374151";
  context.textAlign = "center";
  context.font = "12px sans-serif";
  const shortTitle = title.length > 13 ? `${title.slice(0, 12)}…` : title;
  context.fillText(shortTitle, x + width / 2, y + height + 18);
  context.fillText(amount.toLocaleString("vi-VN"), x + width / 2, Math.max(28, y - 10));
}

function renderTicketSearch() {
  const customerId = document.getElementById("ticket-search-id").value.trim().toLowerCase();
  const results = document.getElementById("ticket-search-results");
  if (!customerId) {
    results.textContent = "Enter a customer ID to find tickets.";
    return;
  }
  try {
    const data = readStoredData();
    const customer = Object.values(data.customers).find(
      (entry) => entry.customerId.toLowerCase() === customerId);
    const matches = data.transactions
      .filter((entry) => entry.customerId.toLowerCase() === customerId);
    const tickets = matches.length
      ? matches.map(formatTicketResult).join(" | ")
      : "No tickets found for that customer ID.";
    results.textContent = `Reward points: ${customer?.points || 0}. ${tickets}`;
  } catch (error) {
    reportError("Could not search tickets", error);
  }
}

function formatTicketResult(entry) {
  return `${entry.movieTitle} — ${entry.roomId} — ${entry.seatNames.join(", ") || "legacy ticket"} — VND ${entry.amount.toLocaleString("vi-VN")}`;
}

// MARK: - Events Handling
function handleMovieSelection(event) {
  const button = event.target.closest(".movie-card");
  if (!button || button.dataset.movieTitle === selectedMovie) return;
  clearBooking();
  selectedMovie = button.dataset.movieTitle;
  document.querySelectorAll(".movie-card").forEach((card) =>
    card.classList.toggle("active", card === button));
  if (!loadSeatMaps(selectedMovie)) {
    document.getElementById("seat-selection").hidden = true;
    return;
  }
  renderSeatMap();
  renderInsightReport(readStoredData());
}

function handleRoomSelection(event) {
  clearBooking();
  selectedRoomIndex = Number(event.target.value);
  renderSeatMap();
  renderInsightReport(readStoredData());
}

function handleSeatSelection(event) {
  const seat = event.target.closest("[data-seat]");
  if (!seat || seat.disabled) return;
  const rowIndex = seatRows.indexOf(seat.dataset.row);
  const start = Number(seat.dataset.start);
  const size = seat.dataset.row === "H" ? 2 : 1;
  const next = seatMapState[selectedRoomIndex][rowIndex][start] === selected
    ? available : selected;
  seatMapState[selectedRoomIndex][rowIndex].fill(next, start, start + size);
  updateCheckout();
}

function handlePinVerification() {
  const pin = document.getElementById("manager-pin").value;
  vipApproved = pin === "123456";
  alert(vipApproved ? "Manager approved." : "Incorrect PIN. Try again.");
  updateCheckout();
}

function handleCheckoutSubmit(event) {
  event.preventDefault();
  if (confirm("Are you sure to proceed?")) checkout();
}

// MARK: - Init CinePOS
async function initializeMovies() {
  try {
    const entries = await fetchMovies(movies);
    loadedMovies = entries.filter((entry) => entry.details);
    refreshMovieList();
    const unavailableTitles = entries.filter((entry) => entry.error)
      .map((entry) => entry.movie.title);
    if (unavailableTitles.length) {
      reportError(`Could not load these movies: ${unavailableTitles.join(", ")}`,
        new Error("OMDb did not return movie details."));
    }
  } catch (error) {
    reportError("Could not load movies from OMDb", error);
  }
}

function setupEventListeners() {
  document.getElementById("movie-list").addEventListener("click", handleMovieSelection);
  document.getElementById("seat-map").addEventListener("click", handleSeatSelection);
  document.getElementById("room-select").addEventListener("change", handleRoomSelection);
  document.getElementById("auto-pick").addEventListener("click", pickRandomSeat);
  document.getElementById("verify-pin").addEventListener("click", handlePinVerification);
  document.getElementById("clear-checkout").addEventListener("click", clearBooking);
  document.getElementById("guest-form").addEventListener("submit", handleCheckoutSubmit);
  document.getElementById("movie-sort").addEventListener("change", (event) => {
    movieSortMode = event.target.value;
    refreshMovieList();
  });
  document.getElementById("ticket-search-id").addEventListener("input", renderTicketSearch);
  document.getElementById("manager-pin").addEventListener("input", (event) => {
    event.target.value = event.target.value.replace(/\D/g, "").slice(0, 6);
  });
}

function initializeApp() {
  setupEventListeners();
  document.getElementById("room-select").replaceChildren(
    ...roomNames.map((name, index) => new Option(name, String(index)))
  );
  renderAllReports();
  updateCheckout();
  initializeMovies();
}

// Make object immutable (read-only)
window.CinePos = Object.freeze({
  calculateReferralRewards,
  getAvailableSeats,
  getDailyRevenue,
  getRevenueEntries,
  getVipCustomers,
  sortMovies,
});

initializeApp();
