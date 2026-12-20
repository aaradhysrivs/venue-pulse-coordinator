import { AnimatePresence, motion } from "motion/react";

interface RollingNumberProps {
  value: number | string;
  prefix?: string;
  suffix?: string;
  className?: string;
}

function RollingDigit({ char }: { char: string }) {
  const isDigit = char >= "0" && char <= "9";
  if (!isDigit) {
    return <span className="inline-block">{char}</span>;
  }

  return (
    <span className="relative inline-block h-[1.15em] w-[0.62em] overflow-hidden align-bottom">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={char}
          initial={{ y: "0.75em", opacity: 0.25 }}
          animate={{ y: "0em", opacity: 1 }}
          exit={{ y: "-0.75em", opacity: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 28, mass: 0.6 }}
          className="absolute inset-0 flex items-center justify-center"
        >
          {char}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

export function RollingNumber({
  value,
  prefix = "",
  suffix = "",
  className = "",
}: RollingNumberProps) {
  const formatted = typeof value === "number" ? String(Math.round(value)) : value;
  const chars = formatted.split("");

  return (
    <span
      className={`inline-flex items-baseline tabular-nums leading-none whitespace-nowrap ${className}`}
      aria-label={`${prefix}${formatted}${suffix}`}
    >
      {prefix && <span>{prefix}</span>}
      <span className="inline-flex" aria-hidden="true">
        {chars.map((char, i) => (
          <RollingDigit key={`${chars.length - i}`} char={char} />
        ))}
      </span>
      {suffix && <span>{suffix}</span>}
    </span>
  );
}
