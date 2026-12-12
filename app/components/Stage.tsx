'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';

const BARS = 144;

// A record with the live spectrum standing around it. Its colour shows which side you are hearing.
export default function Stage({ analyser, color }: { analyser: AnalyserNode | null; color: string }) {
  const host = useRef<HTMLDivElement>(null);
  const live = useRef({ analyser, color });
  live.current = { analyser, color };

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return; // no WebGL: the page works without the picture
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);

    const barGeometry = new THREE.BoxGeometry(0.09, 1, 0.09);
    barGeometry.translate(0, 0.5, 0);
    const accent = new THREE.MeshStandardMaterial({ metalness: 0.2, roughness: 0.35, emissiveIntensity: 0.45 });
    const bars = new THREE.InstancedMesh(barGeometry, accent, BARS);
    scene.add(bars);

    const record = new THREE.Group();
    const vinyl = new THREE.MeshStandardMaterial({ color: 0x17141f, metalness: 0.85, roughness: 0.32 });
    record.add(new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 0.14, 96), vinyl));
    const groove = new THREE.MeshStandardMaterial({ color: 0x3a3450, metalness: 0.9, roughness: 0.25 });
    for (let r = 1.25; r < 2.9; r += 0.2) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.008, 6, 128), groove);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.08;
      record.add(ring);
    }
    const label = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.17, 64), accent);
    record.add(label);
    const mark = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 0.12), vinyl);
    mark.position.set(0.55, 0.095, 0);
    record.add(mark);
    scene.add(record);

    scene.add(new THREE.AmbientLight(0xbfb6ff, 0.6));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(-4, 8, 3);
    scene.add(key);

    const resize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // Pull back on narrow screens so the whole ring stays visible.
      const d = Math.max(1, 1.5 / camera.aspect);
      camera.position.set(0, 7.4 * d, 11.5 * d);
      camera.lookAt(0, -0.2, 0);
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const freq = new Uint8Array(2048);
    const heights = new Float32Array(BARS);
    const dummy = new THREE.Object3D();
    let frame = 0;
    const draw = (t: number) => {
      frame = requestAnimationFrame(draw);
      const { analyser: an, color: c } = live.current;
      accent.color.set(c);
      accent.emissive.set(c);
      if (an) an.getByteFrequencyData(freq);
      const half = BARS / 2;
      for (let i = 0; i < BARS; i++) {
        const k = i < half ? i : BARS - 1 - i;
        const bin = an ? Math.min(an.frequencyBinCount - 1, Math.floor(2 * Math.pow(an.frequencyBinCount / 3, k / (half - 1)))) : 0;
        const level = an ? Math.pow(freq[bin] / 255, 2.2) : 0;
        const idle = still ? 0.06 : 0.06 + 0.05 * Math.sin(t / 700 + k * 0.22);
        const goal = idle + level * 2.6;
        heights[i] += (goal - heights[i]) * (goal > heights[i] ? 0.6 : 0.12);
        const a = (i / BARS) * Math.PI * 2 + Math.PI / 2;
        dummy.position.set(Math.cos(a) * 3.4, -0.05, Math.sin(a) * 3.4);
        dummy.rotation.y = -a;
        dummy.scale.set(1, heights[i], 1);
        dummy.updateMatrix();
        bars.setMatrixAt(i, dummy.matrix);
      }
      bars.instanceMatrix.needsUpdate = true;
      if (!still) record.rotation.y = -t / (an ? 900 : 6000);
      renderer.render(scene, camera);
    };
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
      [accent, vinyl, groove].forEach((m) => m.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={host} className="stage-canvas" aria-hidden="true" />;
}
