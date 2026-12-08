const AppError = require('./AppError');

const VALID_PRESETS = new Set([
  'today',
  'yesterday',
  'last7days',
  'last30days',
  'thisMonth',
  'lastMonth',
  'custom'
]);

function startOfDay(date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0, 0));
}

function endOfDay(date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 23, 59, 59, 999));
}

function addDays(date, days) {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function parseIsoDate(value, fieldName) {
  if (!value) {
    throw new AppError(`${fieldName} is required for custom date range.`, 400, 'INVALID_DATE_RANGE');
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError(`Invalid ${fieldName}: '${value}'. Use YYYY-MM-DD format.`, 400, 'INVALID_DATE');
  }
  return parsed;
}

/**
 * Resolves standard dashboard presets or custom start/end dates into UTC bounds.
 */
function resolveDateRange({ preset = 'thisMonth', startDate, endDate, now = new Date() } = {}) {
  const normalizedPreset = VALID_PRESETS.has(preset) ? preset : 'thisMonth';
  const todayStart = startOfDay(now);
  const todayEnd = endOfDay(now);

  let from;
  let to;

  switch (normalizedPreset) {
    case 'today':
      from = todayStart;
      to = todayEnd;
      break;
    case 'yesterday': {
      const y = addDays(todayStart, -1);
      from = startOfDay(y);
      to = endOfDay(y);
      break;
    }
    case 'last7days':
      from = startOfDay(addDays(todayStart, -6));
      to = todayEnd;
      break;
    case 'last30days':
      from = startOfDay(addDays(todayStart, -29));
      to = todayEnd;
      break;
    case 'thisMonth':
      from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
      to = todayEnd;
      break;
    case 'lastMonth': {
      const firstOfThisMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
      const lastOfPrevMonth = addDays(firstOfThisMonth, -1);
      from = new Date(Date.UTC(lastOfPrevMonth.getUTCFullYear(), lastOfPrevMonth.getUTCMonth(), 1, 0, 0, 0, 0));
      to = endOfDay(lastOfPrevMonth);
      break;
    }
    case 'custom':
      from = startOfDay(parseIsoDate(startDate, 'startDate'));
      to = endOfDay(parseIsoDate(endDate, 'endDate'));
      if (from > to) {
        throw new AppError('startDate cannot be after endDate.', 400, 'INVALID_DATE_RANGE');
      }
      break;
    default:
      from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
      to = todayEnd;
  }

  return {
    preset: normalizedPreset,
    startDate: from,
    endDate: to,
    startIso: from.toISOString().slice(0, 10),
    endIso: to.toISOString().slice(0, 10)
  };
}

module.exports = {
  resolveDateRange,
  startOfDay,
  endOfDay,
  addDays
};
