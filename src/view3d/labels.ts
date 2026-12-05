/**
 * Tiny HTML label overlay. Used for cutaway labels and 3D failure pins.
 * Labels are real DOM so text stays crisp and is clickable (pointer-events).
 */
import * as THREE from 'three';

export type LabelVariant = 'pin' | 'cutaway';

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
  if (variant === 'pin') {
    s.color = '#A84B3C';
    s.background = 'rgba(251,248,242,0.94)';
    s.border = '1px solid #A84B3C';
    s.fontWeight = '600';
  } else {
    s.color = '#1F1D1A';
    s.background = 'repeating-linear-gradient(45deg, #E9CFC8 0 1px, rgba(251,248,242,0.92) 1px 6px)';
    s.border = '1px solid #A84B3C';
    s.borderLeft = '3px solid #A84B3C';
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
    el.textContent = opts.text;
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

  layout(camera: THREE.Camera, width: number, height: number): void {
    const v = new THREE.Vector3();
    for (const it of this.items) {
      v.copy(it.position).project(camera);
      const visible = v.z > -1 && v.z < 1 && v.x > -1.15 && v.x < 1.15 && v.y > -1.15 && v.y < 1.15;
      it.el.style.display = visible ? 'block' : 'none';
      if (!visible) continue;
      it.el.style.left = `${(v.x * 0.5 + 0.5) * width}px`;
      it.el.style.top = `${(-v.y * 0.5 + 0.5) * height}px`;
    }
  }

  dispose(): void {
    this.clear();
    this.root.remove();
  }
}
