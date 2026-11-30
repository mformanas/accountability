// A tiny confetti burst made of emoji and dots. Skipped for people who ask for less motion.

const BITS = ["🎉", "✨", "💖", "⭐", "🌸"];
const COLORS = ["#ff6fa5", "#ffb84d", "#6fd3a6", "#8f7bff", "#5cc8ff"];

export function burst(from: Element | null, count = 16) {
  if (typeof window === "undefined" || !from) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const r = from.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  for (let i = 0; i < count; i++) {
    const el = document.createElement("span");
    el.setAttribute("aria-hidden", "true");
    el.className = "confetti-bit";
    if (i % 3 === 0) {
      el.textContent = BITS[i % BITS.length];
    } else {
      el.style.background = COLORS[i % COLORS.length];
      el.classList.add("dot");
    }
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    document.body.appendChild(el);
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
    const dist = 50 + Math.random() * 70;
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
