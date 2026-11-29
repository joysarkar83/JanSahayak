export default function DotNumber({ value, className = '' }) {
  return (
    <span className={`font-display uppercase tabular-nums leading-none ${className}`}>
      {value}
    </span>
  );
}
