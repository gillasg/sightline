/**
 * Lightweight studio post-processing: EffectComposer + RenderPass + GTAOPass + OutputPass
 * with ACESFilmicToneMapping and MSAA where supported.
 *
 * Designed for a 60 fps laptop guarantee: the viewer bypasses this composer while the user
 * is actively orbiting, dragging, or sliding, and runs it ~120 ms after interaction stops
 * to add soft crevice ambient occlusion where buildings meet the ground and courtyards.
 * Gracefully falls back to null (direct WebGL rendering) if unsupported.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export class StudioComposer {
  private composer: EffectComposer;
  private renderPass: RenderPass;
  private gtaoPass: GTAOPass;
  private outputPass: OutputPass;
  private renderTarget: THREE.WebGLRenderTarget;
  private failed = false;

  private constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    width: number,
    height: number,
    small: boolean,
  ) {
    const pixelRatio = renderer.getPixelRatio();
    const samples = !small && renderer.capabilities.isWebGL2 ? Math.min(4, renderer.capabilities.maxSamples || 0) : 0;
    this.renderTarget = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(width * pixelRatio)),
      Math.max(1, Math.floor(height * pixelRatio)),
      {
        type: THREE.HalfFloatType,
        samples,
      },
    );

    this.composer = new EffectComposer(renderer, this.renderTarget);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);

    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    // Lightweight GTAO: 8 samples, soft radius/intensity for architectural model crevice grounding.
    this.gtaoPass = new GTAOPass(scene, camera, width, height);
    this.gtaoPass.output = GTAOPass.OUTPUT.Default;
    this.gtaoPass.blendIntensity = 0.5;
    this.gtaoPass.updateGtaoMaterial({
      radius: 2.4,
      distanceExponent: 1.8,
      thickness: 1.6,
      distanceFallOff: 0.85,
      scale: 1.15,
      samples: 8,
    });
    this.gtaoPass.updatePdMaterial({
      lumaPhi: 8,
      depthPhi: 2,
      normalPhi: 3,
      radius: 3,
      radiusExponent: 2,
      rings: 2,
      samples: 8,
    });
    this.composer.addPass(this.gtaoPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }

  static tryCreate(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    width: number,
    height: number,
    small: boolean,
  ): StudioComposer | null {
    if (!renderer.capabilities.isWebGL2) return null;
    try {
      const gl = renderer.getContext();
      // Half-float color attachment is needed for GTAO normal buffer & composer target
      const hasHalfFloat = Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
      if (!hasHalfFloat) return null;
      return new StudioComposer(renderer, scene, camera, width, height, small);
    } catch {
      return null;
    }
  }

  get available(): boolean {
    return !this.failed;
  }

  setCamera(camera: THREE.PerspectiveCamera | THREE.OrthographicCamera): void {
    this.renderPass.camera = camera;
    this.gtaoPass.camera = camera;
    const isPersp = camera instanceof THREE.PerspectiveCamera ? 1 : 0;
    if (this.gtaoPass.gtaoMaterial.defines.PERSPECTIVE_CAMERA !== isPersp) {
      this.gtaoPass.gtaoMaterial.defines.PERSPECTIVE_CAMERA = isPersp;
      this.gtaoPass.gtaoMaterial.needsUpdate = true;
    }
    if (this.gtaoPass.pdMaterial.defines.PERSPECTIVE_CAMERA !== isPersp) {
      this.gtaoPass.pdMaterial.defines.PERSPECTIVE_CAMERA = isPersp;
      this.gtaoPass.pdMaterial.needsUpdate = true;
    }
  }

  setSize(width: number, height: number, pixelRatio: number): void {
    if (this.failed) return;
    try {
      this.composer.setPixelRatio(pixelRatio);
      this.composer.setSize(width, height);
    } catch {
      this.failed = true;
    }
  }

  render(): boolean {
    if (this.failed) return false;
    try {
      this.composer.render();
      return true;
    } catch {
      this.failed = true;
      return false;
    }
  }

  dispose(): void {
    try {
      this.gtaoPass.dispose();
      this.outputPass.dispose();
      this.renderTarget.dispose();
      this.composer.dispose();
    } catch {
      /* ignore disposal errors after context loss */
    }
  }
}
