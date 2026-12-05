/**
 * Tiny HTML label overlay. Used for cutaway labels and 3D failure pins.
 * Labels are real DOM so text stays crisp and is clickable (pointer-events).
 */
import * as THREE from 'three';

export interface SafeInsets { top: number; right: number; bottom: number; left: number }
const NO_INSETS: SafeInsets = { top: 0, right: 0, bottom: 0, left: 0 };

export type LabelVariant = 'pin' | 'cutaway' | 'mark';

export interface LabelOptions {
  text: string;
  position: THREE.Vector3;
  variant: LabelVariant;
  onClick?: () => void;
}

interface Item {
  el: HTMLDivElement;
  position: THREE.Vector3;
}

function styleFor(el: HTMLDivElement, variant: LabelVariant, clickable: boolean): void {
  const s = el.style;
  s.position = 'absolute';
  s.transform = 'translate(-50%, -50%)';
  s.padding = '2px 6px';
  s.font = '500 11px/1.35 Inter, ui-sans-serif, system-ui, sans-serif';
  s.letterSpacing = '0.01em';
  s.whiteSpace = 'nowrap';
  s.borderRadius = '2px';
  s.userSelect = 'none';
  s.pointerEvents = clickable ? 'auto' : 'none';
  if (clickable) s.cursor = 'pointer';
  if (variant === 'mark') {
    s.color = '#1F1D1A';
    s.background = 'rgba(251,248,242,0.9)';
    s.border = '1px solid #1F1D1A';
    s.borderRadius = '50%';
    s.padding = '0';
    s.width = '18px';
    s.height = '18px';
    s.textAlign = 'center';
    s.font = '600 10px/16px Inter, ui-sans-serif, system-ui, sans-serif';
  } else if (variant === 'pin') {
    s.color = '#B03A2E';
    s.background = 'rgba(251,248,242,0.94)';
    s.border = '1px solid #B03A2E';
    s.fontWeight = '600';
  } else {
    // refined drafting callout: warm paper, 1 px hairline, a small brick dot
    s.color = '#1F1D1A';
    s.background = 'rgba(251,248,242,0.95)';
    s.border = '1px solid #CFC7B8';
    s.padding = '1px 6px 1px 5px';
    s.font = '500 10.5px/1.35 Inter, ui-sans-serif, system-ui, sans-serif';
  }
}

export class LabelLayer {
  readonly root: HTMLDivElement;
  private items: Item[] = [];

  constructor(host: HTMLElement) {
    this.root = document.createElement('div');
    const s = this.root.style;
    s.position = 'absolute';
    s.inset = '0';
    s.overflow = 'hidden';
    s.pointerEvents = 'none';
    s.zIndex = '3';
    host.appendChild(this.root);
  }

  add(opts: LabelOptions): HTMLDivElement {
    const el = document.createElement('div');
    if (opts.variant === 'cutaway') {
      const dot = document.createElement('span');
      dot.style.cssText = 'display:inline-block;width:5px;height:5px;border-radius:50%;background:#B03A2E;margin-right:5px;vertical-align:1px';
      el.append(dot, document.createTextNode(opts.text));
    } else {
      el.textContent = opts.text;
    }
    styleFor(el, opts.variant, Boolean(opts.onClick));
    if (opts.onClick) {
      el.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
      });
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        opts.onClick?.();
      });
    }
    this.root.appendChild(el);
    this.items.push({ el, position: opts.position.clone() });
    return el;
  }

  clear(): void {
    for (const it of this.items) it.el.remove();
    this.items = [];
  }

  get size(): number {
    return this.items.length;
  }

  layout(camera: THREE.Camera, width: number, height: number, inset: SafeInsets = NO_INSETS): void {
    const v = new THREE.Vector3();
    const pad = 6;
    const placed: { el: HTMLDivElement; x: number; y: number; w: number; h: number; y1: number }[] = [];
    for (const it of this.items) {
      v.copy(it.position).project(camera);
      const visible = v.z > -1 && v.z < 1 && v.x > -1.15 && v.x < 1.15 && v.y > -1.15 && v.y < 1.15;
      it.el.style.display = visible ? 'block' : 'none';
      if (!visible) continue;
      // keep callouts out from under the top bar, side panel and bottom bars
      const x = (v.x * 0.5 + 0.5) * width;
      const y = (-v.y * 0.5 + 0.5) * height;
      const w = it.el.offsetWidth || 0;
      const h = it.el.offsetHeight || 0;
      const x0 = inset.left + pad + w / 2;
      const x1 = width - inset.right - pad - w / 2;
      const y0 = inset.top + pad + h / 2; // labels are centred (translate -50%)
      const y1 = height - inset.bottom - pad - h / 2;
      const cx = x1 > x0 ? Math.min(x1, Math.max(x0, x)) : x;
      const cy = y1 > y0 ? Math.min(y1, Math.max(y0, y)) : y;
      placed.push({ el: it.el, x: cx, y: cy, w, h, y1 });
    }
    // de-collide: walk top to bottom and push any callout that overlaps one
    // already placed down just below it (clamped to the visible region)
    placed.sort((a, b) => a.y - b.y);
    for (let i = 0; i < placed.length; i++) {
      const a = placed[i];
      for (let j = 0; j < i; j++) {
        const b = placed[j];
        const ox = Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 2;
        const oy = Math.abs(a.y - b.y) < (a.h + b.h) / 2 + 2;
        if (ox && oy) a.y = Math.min(a.y1, b.y + (a.h + b.h) / 2 + 3);
      }
      a.el.style.left = `${a.x}px`;
      a.el.style.top = `${a.y}px`;
    }
  }

  dispose(): void {
    this.clear();
    this.root.remove();
  }
}
