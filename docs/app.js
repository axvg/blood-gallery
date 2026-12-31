import { load } from './sokol.js';

const errorBox = document.querySelector('#error');

// All scenes share one WebGL2 context, because phones allow only a few contexts on a page.
const shared = document.createElement('canvas');
const scenes = [...document.querySelectorAll('figure')].map((figure) => {
  const canvas = figure.querySelector('canvas');
  return {
    figure, canvas,
    context: canvas.getContext('2d', { alpha: false }),
    index: Number(figure.dataset.scene),
    time: 2, visible: false, stale: true, x: -1, y: -1, pressed: false,
  };
});

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let blood, state, large = null, last = 0;

// With reduced motion, a scene moves only while somebody uses it.
const moves = (scene) => !reduced.matches || scene.x >= 0 || scene === large;

const observer = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    const scene = scenes.find((s) => s.canvas === target);
    scene.visible = isIntersecting;
    if (isIntersecting) scene.stale = true;
  }
}, { rootMargin: '80px' });

const resizer = new ResizeObserver((entries) => {
  for (const { target } of entries) {
    const scale = Math.min(devicePixelRatio, 2);
    target.width = Math.max(1, Math.round(target.clientWidth * scale));
    target.height = Math.max(1, Math.round(target.clientHeight * scale));
    if (target.width > shared.width) shared.width = target.width;
    if (target.height > shared.height) shared.height = target.height;
    scenes.find((s) => s.canvas === target).stale = true;
  }
});

function draw(scene, dt) {
  const { canvas: { width, height }, context } = scene;
  scene.time += dt;
  blood.gallery_frame(state, scene.index, scene.time, dt, width, height, scene.x, scene.y, scene.pressed ? 1 : 0);
  // GL puts the origin at the bottom left.
  context.drawImage(shared, 0, shared.height - height, width, height, 0, 0, width, height);
  scene.stale = false;
}

function tick(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  for (const scene of scenes) {
    if (large && scene !== large) continue;
    if ((scene.visible || scene === large) && (scene.stale || moves(scene))) draw(scene, moves(scene) ? dt : 0);
  }
  requestAnimationFrame(tick);
}

for (const scene of scenes) {
  const { canvas, figure } = scene;
  const move = (event) => {
    const box = canvas.getBoundingClientRect();
    scene.x = Math.min(Math.max((event.clientX - box.left) / box.width, 0), 0.999);
    scene.y = Math.min(Math.max((event.clientY - box.top) / box.height, 0), 0.999);
  };
  const leave = () => { scene.x = scene.y = -1; scene.pressed = false; };
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerdown', (event) => { move(event); scene.pressed = true; });
  canvas.addEventListener('pointerup', (event) => {
    if (event.pointerType === 'mouse') scene.pressed = false;
    else leave();
  });
  canvas.addEventListener('pointerleave', leave);
  canvas.addEventListener('pointercancel', leave);

  figure.querySelector('button').addEventListener('click', () => enlarge(large === scene ? null : scene));
}

function enlarge(scene) {
  large = scene;
  for (const { figure } of scenes) {
    const active = figure === scene?.figure;
    figure.classList.toggle('large', active);
    figure.querySelector('button').setAttribute('aria-pressed', String(active));
  }
}

addEventListener('keydown', (event) => { if (event.key === 'Escape') enlarge(null); });

try {
  blood = await load('gallery.wasm', shared, { context: { antialias: true } });
  state = blood.gallery_init();
  scenes.forEach(({ canvas }) => { observer.observe(canvas); resizer.observe(canvas); });
  requestAnimationFrame((now) => { last = now; tick(now); });
} catch (error) {
  console.error(error);
  errorBox.textContent = 'The scenes did not start. They need WebGL2. Update the browser or turn on hardware acceleration.';
  errorBox.hidden = false;
}
