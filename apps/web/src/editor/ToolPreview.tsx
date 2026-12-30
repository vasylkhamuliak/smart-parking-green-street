import { Building2, CircleDot, Fence, Octagon, TreeDeciduous } from 'lucide-react';
import type { Kind } from './objects';

const icons = { building: Building2, fence: Fence, tree: TreeDeciduous, pole: CircleDot, other: Octagon };

const lines = {
  entry: 'M3 11H8M16 11H21M12 3V19M8 15L12 19L16 15',
  exit: 'M3 11H8M16 11H21M12 19V3M8 7L12 3L16 7',
  both: 'M3 12H7M17 12H21M9 5V19M6 16L9 19L12 16M15 19V5M12 8L15 5L18 8',
  barrier: 'M3 17V12H21M6 12L9 9M12 12L15 9M18 12L21 9',
  allowed: 'M4 5H20V19H4ZM8 12L11 15L16 9',
  forbidden: 'M4 5H20V19H4ZM7 16L17 8',
};

export function ToolPreview({ kind }: { kind: Kind }) {
  if (kind in icons) {
    const Icon = icons[kind as keyof typeof icons];
    return <Icon aria-hidden="true" className="tool-preview" />;
  }
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="lucide tool-preview"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={lines[kind as keyof typeof lines]} />
    </svg>
  );
}
