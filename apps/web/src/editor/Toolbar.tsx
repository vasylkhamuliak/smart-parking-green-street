import { useState } from 'react';
import { DoorOpen, Fence, Hand, MousePointer2, SquareDashed, Trees } from 'lucide-react';
import { kinds, lists, options, type Tool } from './objects';
import type { Send, State } from './state';
import { Dialog } from './Dialogs';
const groups = {
  entrances: [DoorOpen, 'Проїзди'],
  barriers: [Fence, 'Огорожі й шлагбауми'],
  obstacles: [Trees, 'Перешкоди'],
  parkingZones: [SquareDashed, 'Зони паркування'],
} as const;
export function Toolbar({ state, send }: { state: State; send: Send }) {
  const [menu, show] = useState<keyof typeof groups | null>(null);
  const busy = state.tool === 'boundary';
  const choose = (tool: Tool) => {
    show(null);
    send({ type: 'tool', tool });
    requestAnimationFrame(() => document.querySelector<SVGSVGElement>('.canvas')?.focus());
  };
  return (
    <nav className="tools floating" aria-label="Інструменти">
      <button
        title="Вибрати (V)"
        aria-label="Вибрати"
        disabled={busy}
        aria-pressed={state.tool === 'select'}
        onClick={() => choose('select')}
      >
        <MousePointer2 />
      </button>
      <button
        title="Переміщати карту (H)"
        aria-label="Переміщати карту"
        disabled={busy}
        aria-pressed={state.tool === 'pan'}
        onClick={() => choose('pan')}
      >
        <Hand />
      </button>
      <i />
      {lists.map((list) => {
        const [Icon, label] = groups[list];
        const active = options.some((k) => k === state.tool && kinds[k][0] === list);
        return (
          <button
            key={list}
            aria-label={label}
            title={label}
            aria-pressed={active}
            disabled={busy}
            onClick={() => show(list)}
          >
            <Icon />
            <span>{label}</span>
          </button>
        );
      })}
      {menu && (
        <Dialog title={groups[menu][1]} close={() => show(null)}>
          <div className="object-list">
            {options
              .filter((k) => kinds[k][0] === menu)
              .map((k) => (
                <button key={k} onClick={() => choose(k)}>
                  {kinds[k][1]}
                </button>
              ))}
          </div>
        </Dialog>
      )}
    </nav>
  );
}
