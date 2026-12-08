/**
 * Generates unique sequential/timestamped document numbers for purchases, sales, returns, wastage, and products.
 */
function dateTag(now = new Date()) {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

function randomDigits(length = 4) {
  const min = 10 ** (length - 1);
  const max = 10 ** length - 1;
  return String(Math.floor(min + Math.random() * (max - min + 1)));
}

function generateDocumentNumber(prefix, now = new Date()) {
  return `${prefix}-${dateTag(now)}-${randomDigits(4)}`;
}

/**
 * Generates an EAN-13 compatible 13-digit barcode starting with '890'.
 */
function generateEan13Barcode() {
  const base12 = `890${String(Date.now()).slice(-7)}${randomDigits(2)}`;
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    const digit = Number(base12[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  const checkDigit = (10 - (sum % 10)) % 10;
  return `${base12}${checkDigit}`;
}

module.exports = {
  generateDocumentNumber,
  generateEan13Barcode
};
