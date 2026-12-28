// A tiny confetti burst made of emoji and dots. Skipped for people who ask for less motion.

const BITS = ["🎉", "✨", "💖", "⭐", "🌸"];
const COLORS = ["#ff6fa5", "#ffb84d", "#6fd3a6", "#8f7bff", "#5cc8ff"];
// Poster theme: vermilion, marigold, turmeric, peacock and magenta inks.
const POSTER_COLORS = ["#b8321b", "#e9a019", "#f7d36b", "#0d5e63", "#a3195b"];

// Bright green with stars for items that count toward the day.
export const STAR_BITS = ["⭐", "💚", "✨", "🌟"];
export const STAR_COLORS = ["#22c55e", "#4ade80", "#16a34a", "#ffd166"];

type BurstOptions = {
  bits?: string[];
  colors?: string[];
  /** Every nth piece is an emoji; 0 means dots only. */
  emojiEvery?: number;
  /** How far pieces fly, in px (a random extra up to the same again is added). */
  reach?: number;
};

export function burst(from: Element | null, count = 16, opts: BurstOptions = {}) {
  const bits = opts.bits ?? BITS;
  const poster = typeof document !== "undefined" && document.documentElement.getAttribute("data-theme") === "poster";
  const colors = poster ? POSTER_COLORS : opts.colors ?? COLORS;
  const emojiEvery = opts.emojiEvery ?? 3;
  const reach = opts.reach ?? 60;
  if (typeof window === "undefined" || !from) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const r = from.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  for (let i = 0; i < count; i++) {
    const el = document.createElement("span");
    el.setAttribute("aria-hidden", "true");
    el.className = "confetti-bit";
    if (emojiEvery > 0 && i % emojiEvery === 0) {
      el.textContent = bits[i % bits.length];
    } else {
      el.style.background = colors[i % colors.length];
      el.classList.add("dot");
    }
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    document.body.appendChild(el);
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
    const dist = reach * (0.85 + Math.random());
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist - 30;
    const anim = el.animate(
      [
        { transform: "translate(-50%, -50%) scale(0.4) rotate(0deg)", opacity: 1 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1) rotate(${Math.random() * 360}deg)`, opacity: 1, offset: 0.7 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy + 40}px)) scale(0.8)`, opacity: 0 },
      ],
      { duration: 700 + Math.random() * 300, easing: "cubic-bezier(.2,.8,.3,1)" },
    );
    anim.onfinish = () => el.remove();
  }
}
