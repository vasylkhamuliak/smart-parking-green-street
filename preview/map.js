import { parseYardDocument, importDraft, summarize } from './index.ts';

const get = (id) => document.getElementById(id);
const sample = get('sample');
const file = get('file');
const map = get('map');
const details = document.querySelector('details');
const points = (path) => path.map((p) => [p.x, p.y].join(',')).join(' ');

function draw({ yard, snapshot }) {
  const boundary = yard.boundary.vertices;
  const xs = boundary.map((p) => p.x),
    ys = boundary.map((p) => p.y);
  const x = Math.min(...xs),
    y = Math.min(...ys);
  map.setAttribute('viewBox', [x - 1, y - 1, Math.max(...xs) - x + 2, Math.max(...ys) - y + 2].join(' '));
  // Only validated numbers enter the drawing. File names and messages use textContent.
  map.innerHTML = `
    <defs><pattern id="grid" patternUnits="userSpaceOnUse" width="1" height="1">
    <rect width="1" height="1" fill="#edece4" stroke="#d4d6cb" stroke-width=".03"/></pattern></defs>
    <polygon points="${points(boundary)}" fill="url(#grid)" stroke="#536e65" stroke-width=".1"/>
    ${yard.parkingZones.map((z) => `<polygon points="${points(z.polygon)}" fill="#5984af22" stroke="#5984af" stroke-width=".07"/>`).join('')}
    ${yard.obstacles.map((o) => `<polygon points="${points(o.polygon)}" fill="#ebcca8" stroke="#ad6625" stroke-width=".1"/>`).join('')}
    ${yard.barriers.map((b) => `<polyline points="${points(b.path)}" fill="none" stroke="#334b48" stroke-width=".22"/>`).join('')}
    ${yard.entrances
      .map(
        (e) => `<polyline points="${points([e.start, e.end])}" stroke="#f8f9f6" stroke-width=".16"/>
    <polyline points="${points([e.start, e.end])}" stroke="#087d68" stroke-width=".2" stroke-dasharray=".4 .16"/>`,
      )
      .join('')}`;
  const vehicles = new Map(snapshot?.vehicles.map((v) => [v.id, v]));
  for (const [i, pos] of (snapshot?.positions ?? []).entries()) {
    const { width: w, length: l } = vehicles.get(pos.vehicleId);
    map.insertAdjacentHTML(
      'beforeend',
      `
      <g transform="translate(${pos.center.x} ${pos.center.y})">
        <g transform="rotate(${pos.headingDeg}) scale(${w} ${l})">
          <rect x="-.5" y="-.5" width="1" height="1" rx=".19" ry=".09" fill="#304d58"/>
          <path d="M-.41 -.24 Q0 -.31 .41 -.24 L.33 -.13 H-.33Z M-.34 .19 H.34 L.4 .31 H-.4Z" fill="#9fbabc"/>
          <path d="M-.13 -.36 L0 -.43 .13 -.36" stroke="white" fill="none" stroke-width=".034"/>
        </g>
        <text text-anchor="middle" y=".23" font-size=".68" font-weight="600" fill="white">${i + 1}</text>
      </g>`,
    );
  }
}

let revision = 0;
async function load(input) {
  const current = ++revision;
  const name = input?.name ?? sample.value + '.json';
  map.replaceChildren();
  map.hidden = true;
  map.style.display = 'none';
  get('metrics').replaceChildren();
  get('report').textContent = '';
  get('status').textContent = 'Перевіряємо файл…';
  try {
    const data = input ? JSON.parse(await input.text()) : await (await fetch('/' + name)).json();
    if (current !== revision) return;
    const result = data?.border && !data.yard ? importDraft(data) : parseYardDocument(data);
    details.open = !result.ok || result.warnings.length > 0;
    get('status').textContent =
      `${name} · Помилок: ${result.ok ? 0 : result.errors.length} · Попереджень: ${result.warnings.length}`;
    const issues = [...(result.errors ?? []), ...result.warnings];
    get('report').textContent = issues.map((i) => i.path + ' — ' + i.message).join('\n');
    if (!result.ok) return;
    const s = summarize(result.document);
    for (const label of [
      `Площа ${s.area.toFixed(2)} м²`,
      `Периметр ${s.perimeter.toFixed(2)} м`,
      `Вершин: ${s.counts.vertices}`,
      `Авто на плані: ${s.positions}`,
      `Зон: ${s.counts.parkingZones}`,
    ]) {
      const span = document.createElement('span');
      span.textContent = label;
      get('metrics').append(span);
    }
    get('report').textContent += '\nСторони (м): ' + s.sideLengths.map((n) => n.toFixed(2)).join(' · ');
    draw(result.document);
    map.hidden = false;
    map.style.display = 'block';
  } catch (error) {
    if (current !== revision) return;
    get('status').textContent = 'Не вдалося відкрити план. Перевірте формат JSON і повторіть спробу.';
    get('report').textContent = error.message;
    details.open = true;
  }
}
get('open').onclick = () => file.click();
file.onchange = () => {
  if (!file.files.length) return;
  sample.selectedIndex = -1;
  load(file.files[0]);
  file.value = '';
};
sample.onchange = () => load();
load();
