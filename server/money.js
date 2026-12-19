const decimals = new Intl.NumberFormat("en-US", {
  useGrouping: false,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function toCents(amount) {
  if (!Number.isFinite(amount)) return NaN;
  const cents = Number(decimals.format(amount).replace(".", ""));
  return Number.isSafeInteger(cents) ? cents : NaN;
}
