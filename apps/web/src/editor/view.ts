import { boundsOf, type Point } from '@spgs/yard';
import type { Locale } from '../i18n/locale';

export function address(id?: string) {
  history.replaceState(null, '', (id ? '/yards/' + encodeURIComponent(id) + '/edit' : '/yards/new') + location.search);
}
export type View = Point & { scale: number };
export interface Size {
  width: number;
  height: number;
}
export const delta = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const middle = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export const screen = (v: View, p: Point) => ({ x: v.x + p.x * v.scale, y: v.y + p.y * v.scale });
export const world = (v: View, p: Point) => ({ x: (p.x - v.x) / v.scale, y: (p.y - v.y) / v.scale });
export const center = ({ width, height }: Size) => ({ x: width / 2, y: height / 2 });
function at(point: Point, anchor: Point, scale: number): View {
  return { x: anchor.x - point.x * scale, y: anchor.y - point.y * scale, scale };
}
export function zoom(v: View, anchor: Point, factor: number, to = anchor): View {
  return at(world(v, anchor), to, Math.max(0.00001, Math.min(1e6, v.scale * factor)));
}
export function fit(points: Point[], size: Size): View {
  const { width, height } = size;
  const b = boundsOf(points);
  const scale = points.length
    ? Math.min(
        Math.max(60, width - (width < 500 ? 116 : 220)) / (b.width || 0.01),
        Math.max(60, height - (height < 450 ? 180 : 226)) / (b.depth || 0.01),
        1e6,
      )
    : Math.max(3, Math.min(width / 45, height / 33));
  return at(
    points.length ? { x: b.minX + b.width / 2, y: b.minY + b.depth / 2 } : { x: 18, y: 12 },
    center(size),
    scale,
  );
}
// Pick the next 1, 2 or 5 multiple above a minimum screen distance.
export function step(scale: number, pixels = 18) {
  const raw = pixels / scale;
  const power = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].find((n) => n * power >= raw)! * power;
}
/** Accepts a decimal comma and a decimal point in every language. */
export function parseNumber(raw: string, locale: Locale) {
  const text = raw.trim();
  // In English "1,200" means 1200, so reading it as 1.2 would be a silent mistake.
  if (locale === 'en' && /^[+-]?[1-9]\d{0,2},\d{3}$/.test(text)) return;
  if (!/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(text)) return;
  const n = Number(text.replace(',', '.'));
  if (Number.isFinite(n)) return n;
}
const formats = new Map<string, Intl.NumberFormat>();
export function format(n: number, locale: Locale, precision = 2) {
  const digits = Math.min(12, Math.max(precision, n === 0 ? 0 : 1 - Math.floor(Math.log10(Math.abs(n)))));
  const key = locale + digits;
  let formatter = formats.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, { maximumFractionDigits: digits, useGrouping: false });
    formats.set(key, formatter);
  }
  return formatter.format(n);
}
