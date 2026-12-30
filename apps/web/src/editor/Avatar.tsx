/** The first letters of a name, in place of a picture. */
export function Avatar({ name }: { name: string }) {
  const letters = name
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => Array.from(word)[0]!.toUpperCase())
    .join('');
  return (
    <i className="avatar" aria-hidden="true">
      {letters}
    </i>
  );
}
