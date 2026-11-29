export function CategoryDot({ color, size = 10 }: { color: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block shrink-0 rounded-full ring-1 ring-black/10"
      style={{ backgroundColor: color, width: size, height: size }}
    />
  );
}
