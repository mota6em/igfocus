const COLORS = ['#feda75', '#fa7e1e', '#d62976', '#962fbf', '#4f5bd5', '#ffffff'];

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  spin: number;
  angle: number;
  color: string;
  life: number;
}

let canvas: HTMLCanvasElement | null = null;
let pieces: Piece[] = [];
let frame = 0;

function reduced(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function ensureCanvas(): CanvasRenderingContext2D | null {
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText =
      'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147483646';
    document.body.appendChild(canvas);
  }
  const ratio = window.devicePixelRatio || 1;
  const width = window.innerWidth;
  const height = window.innerHeight;
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  const context = canvas.getContext('2d');
  context?.setTransform(ratio, 0, 0, ratio, 0, 0);
  return context;
}

function step() {
  const context = canvas?.getContext('2d');
  if (!canvas || !context) return;
  const ratio = canvas.width / Math.max(1, window.innerWidth);
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  pieces = pieces.filter((piece) => piece.life > 0 && piece.y < window.innerHeight + 20);
  for (const piece of pieces) {
    piece.vy += 0.32;
    piece.vx *= 0.985;
    piece.x += piece.vx;
    piece.y += piece.vy;
    piece.angle += piece.spin;
    piece.life -= 1;
    context.save();
    context.globalAlpha = Math.min(1, piece.life / 30);
    context.translate(piece.x, piece.y);
    context.rotate(piece.angle);
    context.fillStyle = piece.color;
    context.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
    context.restore();
  }
  if (pieces.length > 0) {
    frame = requestAnimationFrame(step);
  } else {
    canvas.remove();
    canvas = null;
    frame = 0;
  }
}

export function confetti(x: number, y: number, count = 60, spread = 1) {
  if (reduced() || typeof document === 'undefined' || !document.body) return;
  if (!ensureCanvas()) return;
  for (let index = 0; index < count; index += 1) {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * spread;
    const speed = 4 + Math.random() * 7;
    pieces.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 5 + Math.random() * 5,
      spin: (Math.random() - 0.5) * 0.4,
      angle: Math.random() * Math.PI,
      color: COLORS[index % COLORS.length],
      life: 70 + Math.random() * 40,
    });
  }
  if (!frame) frame = requestAnimationFrame(step);
}

export function confettiFrom(element: Element | null, count = 28) {
  if (!element) return;
  const box = element.getBoundingClientRect();
  confetti(box.left + box.width / 2, box.top + box.height / 2, count, 0.9);
}
