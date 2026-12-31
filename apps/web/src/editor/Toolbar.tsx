import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { DoorOpen, Fence, Hand, MousePointer2, Palette, SquareDashed, SquareParking, Trees } from 'lucide-react';
import { kinds, lists, options, type Tool } from './objects';
import type { Send, State } from './state';
import { Dialog } from './Dialogs';
import { ToolPreview } from './ToolPreview';
const groups = {
  entrances: DoorOpen,
  barriers: Fence,
  obstacles: Trees,
  parkingZones: SquareDashed,
} as const;
export function Toolbar({ state, send, look }: { state: State; send: Send; look: (() => void) | undefined }) {
  const t = useTranslations();
  const [menu, show] = useState<keyof typeof groups | null>(null);
  const busy = state.tool === 'boundary';
  const choose = (tool: Tool) => {
    show(null);
    send({ type: 'tool', tool });
    requestAnimationFrame(() => document.querySelector<SVGSVGElement>('.canvas')?.focus());
  };
  return (
    <nav className="tools floating" aria-label={t('tools.title')}>
      <button
        title={t('tools.selectHint')}
        aria-label={t('tools.select')}
        disabled={busy}
        aria-pressed={state.tool === 'select'}
        onClick={() => choose('select')}
      >
        <MousePointer2 />
      </button>
      <button
        title={t('tools.panHint')}
        aria-label={t('tools.pan')}
        disabled={busy}
        aria-pressed={state.tool === 'pan'}
        onClick={() => choose('pan')}
      >
        <Hand />
      </button>
      <i />
      {lists.map((list) => {
        const Icon = groups[list];
        const label = t(`tools.${list}`);
        const active =
          options.some((k) => k === state.tool && kinds[k] === list) ||
          (list === 'parkingZones' && state.tool === 'spaces');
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
          </button>
        );
      })}
      {look && (
        <button aria-label={t('look.title')} title={t('look.title')} disabled={busy} onClick={look}>
          <Palette />
        </button>
      )}
      {menu && (
        <Dialog title={t(`tools.${menu}`)} close={() => show(null)}>
          <div className="object-list">
            {options
              .filter((k) => kinds[k] === menu)
              .map((k) => (
                <button key={k} onClick={() => choose(k)}>
                  <ToolPreview kind={k} />
                  {t(`kinds.${k}`)}
                </button>
              ))}
            {menu === 'parkingZones' && (
              <button onClick={() => choose('spaces')}>
                <SquareParking />
                {t('spaces.tool')}
              </button>
            )}
          </div>
        </Dialog>
      )}
    </nav>
  );
}
