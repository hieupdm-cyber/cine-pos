# CinéPOS

A small, browser-based cinema seat booking demo. Open `index.html` in a browser to try it. Movie details are loaded from OMDb; booking data is stored in browser `localStorage`.

## What to try

- Choose a movie and switch between its three independent screening rooms.
- Select seats, enter a customer ID, and check out. VIP seats need manager approval.
- Search saved tickets by customer ID; sort movies by name or recorded revenue.
- Review daily revenue, customers who bought VIP seats, and currently empty seats.
- Enter an existing customer ID as the referrer. That customer and up to four referrers above them each earn 10% of the purchase amount as points.

Existing seat data is kept when the app is updated: old movie-to-seat-list data is treated as Room 1. Old revenue records continue to count toward revenue reports, but have no customer ID, room, or seat details to search.

The reusable helpers are grouped under `window.CinePos`; for example, `CinePos.getDailyRevenue(...)` and `CinePos.calculateReferralRewards(...)` can be called from the browser console.

## Learning notes: array methods and 1,000 transactions

The app uses `map` to derive values, `filter` to select matching transactions, `reduce` to total revenue, and `find` to locate a movie. These methods make the intent clear, but they are not automatically faster than a loop. A `filter(...).reduce(...)` pipeline visits the data twice and allocates an intermediate array; a single loop can do both checks and additions in one pass. For around 1,000 records, that difference is usually tiny compared with browser rendering or network work. Prefer the clearer version first, then benchmark realistic data before optimizing.

To compare both approaches in the browser developer console, paste this example:

```js
const mockTransactions = Array.from({ length: 1000 }, (_, index) => ({
  amount: 80000 + (index % 4) * 10000,
  customerId: `C${index % 100}`,
}));

function totalWithLoop(transactions, customerId) {
  let total = 0;
  for (const transaction of transactions) {
    if (transaction.customerId === customerId) total += transaction.amount;
  }
  return total;
}

function totalWithArrayMethods(transactions, customerId) {
  return transactions
    .filter((transaction) => transaction.customerId === customerId)
    .reduce((total, transaction) => total + transaction.amount, 0);
}

console.time("loop");
totalWithLoop(mockTransactions, "C12");
console.timeEnd("loop");
console.time("filter + reduce");
totalWithArrayMethods(mockTransactions, "C12");
console.timeEnd("filter + reduce");
```

Run each measurement several times and compare the results; single-run timings are noisy and vary by browser and machine. Both versions return the same total, while the array-method version states the selection and aggregation steps separately.