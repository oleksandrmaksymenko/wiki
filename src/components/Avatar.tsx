const COLORS = ["bg-rose-500", "bg-amber-500", "bg-emerald-500", "bg-sky-500", "bg-violet-500", "bg-pink-500", "bg-teal-500"];

function initialOf(word: string) {
  return word[0]!.toUpperCase();
}

function sumCodePoints(total: number, character: string) {
  return total + character.codePointAt(0)!;
}

export function Avatar({
  name,
  url,
  size = 32,
}: {
  name: string;
  url?: string | null;
  size?: number;
}) {
  const style = { width: size, height: size, fontSize: size * 0.42 };
  if (url) {
    return <img src={url} alt="" style={style} className="shrink-0 rounded-full object-cover" referrerPolicy="no-referrer" />;
  }
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(initialOf)
    .join("");
  const color = COLORS[Array.from(name).reduce(sumCodePoints, 0) % COLORS.length];
  return (
    <span style={style} className={`${color} inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white`} aria-hidden>
      {initials || "?"}
    </span>
  );
}
