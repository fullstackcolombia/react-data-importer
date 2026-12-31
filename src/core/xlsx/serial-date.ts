/**
 * Spreadsheet serial numbers to ISO text without a time zone (RD-03), for the 1900 and 1904
 * date systems.
 */

const DAY_SECONDS = 86_400;
const DAY_MS = DAY_SECONDS * 1000;
/** 9999-12-31 in the 1900 system. */
const LAST_SERIAL = 2_958_465;
const EPOCH_1904 = Date.UTC(1904, 0, 1);
const EPOCH_1900 = Date.UTC(1899, 11, 30);

const pad = (value: number) => String(value).padStart(2, '0');

function isoDate(days: number, date1904: boolean): string {
  // Excel keeps Lotus 1-2-3's nonexistent 29 February 1900 as serial 60.
  if (!date1904 && days === 60) return '1900-02-29';
  const shift = !date1904 && days < 60 ? 1 : 0;
  const epoch = date1904 ? EPOCH_1904 : EPOCH_1900;
  return new Date(epoch + (days + shift) * DAY_MS).toISOString().slice(0, 10);
}

/**
 * @returns `YYYY-MM-DD`, `YYYY-MM-DDTHH:mm:ss` or `HH:mm:ss`; `null` when the serial is not a
 *   representable date, so the caller keeps the number.
 */
export function formatSerial(
  serial: number,
  type: 'date' | 'datetime' | 'time',
  date1904: boolean,
): string | null {
  if (serial < 0 || serial >= LAST_SERIAL + 1) return null;
  // Rounding the whole serial first keeps 13:00:00 from turning into 12:59:59.999.
  const total = Math.round(serial * DAY_SECONDS);
  const days = Math.floor(total / DAY_SECONDS);
  const seconds = total % DAY_SECONDS;
  const time = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(pad)
    .join(':');
  // Below one day there is no date to show, only a time of day.
  if (days === 0 && (type === 'time' || (!date1904 && seconds > 0))) return time;
  if (days === 0 && !date1904) return null;
  const date = isoDate(days, date1904);
  return type === 'date' ? date : `${date}T${time}`;
}

const ISO_DURATION = /^PT(\d+)H(\d+)M([\d.]+)S$/;
const ISO_VALUE = /^(?:(\d{4}-\d\d-\d\d)(?:T|$))?(?:(\d\d):(\d\d):(\d\d(?:\.\d+)?))?/;

/**
 * Value of a `t="d"` cell, as written by the Strict Open XML format.
 *
 * @returns The same text forms as {@link formatSerial}, or days for a duration.
 */
export function formatIso(value: string, format?: string): string | number | null {
  const duration = ISO_DURATION.exec(value);
  if (duration) {
    const [, hours, minutes, seconds] = duration;
    return (Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds)) / DAY_SECONDS;
  }
  const [, date, hours = '0', minutes = '0', seconds = '0'] = ISO_VALUE.exec(value) ?? [];
  if (!date && hours === '0') return null;
  if (date && (format === 'date' || (!value.includes('T') && format !== 'datetime'))) return date;
  const elapsed = Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
  // Rounding may carry into the next day, so the date is rebuilt from the total.
  const moment = new Date(Date.parse(date ?? '1970-01-01') + Math.round(elapsed) * 1000);
  const text = moment.toISOString().slice(0, 19);
  return date ? text : text.slice(11);
}
