// Looks for rows that do not fit a smooth refrigerant curve.
// Log of absolute pressure is nearly a straight line against 1 / absolute temperature,
// so each row is compared with the line through its neighbors.

export function findSuspiciousRows(rows, column, maxErrorPct = 1) {
  const problems = [];
  const x = rows.map((r) => 1 / (r.t + 459.67));
  const y = rows.map((r) => Math.log(r[column] + 14.696));
  rows.forEach((r, i) => {
    if (i === 0) return;
    if (r.t <= rows[i - 1].t || r[column] <= rows[i - 1][column]) {
      problems.push(`${r.t}F does not rise from the row before`);
    }
    if (i === rows.length - 1) return;
    const line = y[i - 1] + ((y[i + 1] - y[i - 1]) * (x[i] - x[i - 1])) / (x[i + 1] - x[i - 1]);
    const errorPct = (Math.exp(y[i] - line) - 1) * 100;
    if (Math.abs(errorPct) > maxErrorPct) {
      problems.push(`${r.t}F is ${errorPct.toFixed(1)}% off its neighbors`);
    }
  });
  return problems;
}
