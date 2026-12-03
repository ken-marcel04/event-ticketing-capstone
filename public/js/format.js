import { AppError } from './errors.js';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// 250000 kobo is ₦2,500. Money stays a whole number of kobo until this function.
export function formatMoney(cents) {
  if (!Number.isInteger(cents)) {
    throw new AppError('VALIDATION', 'Amount must be a whole number of kobo');
  }
  const sign = cents < 0 ? '-' : '';
  const absolute = Math.abs(cents);
  const whole = Math.floor(absolute / 100);
  const fraction = absolute % 100;
  const grouped = whole.toLocaleString('en-US');
  if (fraction === 0) return `${sign}₦${grouped}`;
  return `${sign}₦${grouped}.${String(fraction).padStart(2, '0')}`;
}

export function formatWhen(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    throw new AppError('VALIDATION', 'startsAt must be a valid date');
  }
  const day = DAYS[date.getUTCDay()];
  const month = MONTHS[date.getUTCMonth()];
  const hours = String(date.getUTCHours()).padStart(2, '0');
  const minutes = String(date.getUTCMinutes()).padStart(2, '0');
  return `${day}, ${date.getUTCDate()} ${month} ${date.getUTCFullYear()}, ${hours}:${minutes} UTC`;
}

// Blank means "no maximum". "2500" and "2,500.50" become whole kobo.
export function nairaToCents(raw) {
  if (typeof raw !== 'string') {
    throw new AppError('VALIDATION', 'Maximum price must be a number of naira');
  }
  const text = raw.trim().replaceAll(',', '').replaceAll('₦', '').replace(/^NGN\s*/i, '');
  if (text === '') return undefined;
  if (!/^\d+(\.\d{1,2})?$/.test(text)) {
    throw new AppError('VALIDATION', 'Maximum price must be a number of naira with up to 2 decimal places');
  }
  const [whole, fraction = ''] = text.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

export function placeLabel(event) {
  return [event.city, event.venue]
    .filter((part) => typeof part === 'string' && part.trim() !== '')
    .join(' · ');
}

export function statusLabel(status) {
  if (status === 'paid') return 'Paid';
  if (status === 'pending') return 'Pending payment';
  if (status === 'cancelled') return 'Cancelled';
  return status;
}
