// Money helpers.
//
// Amounts are stored as rupee values (Number) for backward compatibility with
// existing data. To avoid floating-point drift (0.1 + 0.2 !== 0.3), every sum,
// average and difference is computed in integer paise and converted back once.

// toFixed(4) first removes binary noise: 10.005 * 100 is 1000.4999999999999 in JS,
// which would otherwise round down to 1000 instead of 1001.
export const toPaise = (rupees) => Math.round(Number((Number(rupees || 0) * 100).toFixed(4)));
export const fromPaise = (paise) => paise / 100;

// Round a user-supplied amount to 2 decimal places (whole paise).
export const roundRupees = (rupees) => fromPaise(toPaise(rupees));

export const sumRupees = (items, pick = (x) => x.amount) =>
    fromPaise(items.reduce((acc, item) => acc + toPaise(pick(item)), 0));

export const averageRupees = (items, pick = (x) => x.amount) =>
    items.length === 0
        ? 0
        : fromPaise(Math.round(items.reduce((acc, item) => acc + toPaise(pick(item)), 0) / items.length));

// Percentage of part in whole, rounded to an integer; 0 when whole is 0.
export const percentOf = (part, whole) =>
    toPaise(whole) === 0 ? 0 : Math.round((toPaise(part) / toPaise(whole)) * 100);
