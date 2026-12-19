// Pressure and temperature lookups. All pressures are psig, all temperatures are F.
// column is "bubble" (liquid, used for subcooling) or "dew" (vapor, used for superheat).

function interpolate(rows, x, from, to) {
  if (!Number.isFinite(x)) return null;
  // Outside the printed chart we return null. We never extend the table.
  if (x < rows[0][from] || x > rows[rows.length - 1][from]) return null;
  for (let i = 0; i < rows.length - 1; i++) {
    const a = rows[i];
    const b = rows[i + 1];
    if (x <= b[from]) {
      return a[to] + ((b[to] - a[to]) * (x - a[from])) / (b[from] - a[from]);
    }
  }
  return null;
}

export function saturationTemp(table, psig, column) {
  return interpolate(table.rows, psig, column, 't');
}

export function saturationPressure(table, tempF, column) {
  return interpolate(table.rows, tempF, 't', column);
}
