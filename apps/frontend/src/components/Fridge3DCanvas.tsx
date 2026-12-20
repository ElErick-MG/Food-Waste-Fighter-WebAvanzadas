'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

interface Fridge3DCanvasProps {
  doorsOpen?: boolean;
  warmLight?: boolean;
  shelfCount?: number;
  interactive?: boolean;
  onActivate?: () => void;
  ariaLabel?: string;
  height?: number | string;
}

export default function Fridge3DCanvas({
  doorsOpen = false,
  warmLight = false,
  shelfCount = 4,
  interactive = true,
  onActivate,
  ariaLabel = 'Refrigerador interactivo 3D de Food Waste Fighter',
  height = '100%',
}: Fridge3DCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hoveredRef = useRef(false);
  const targetOpenRef = useRef(doorsOpen ? 1 : 0);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    targetOpenRef.current = doorsOpen ? 1 : 0;
  }, [doorsOpen]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch {
      setWebglFailed(true);
      return;
    }

    const W = 0.91;
    const H = 1.77;
    const D = 0.72;
    const t = 0.03;
    const T = 0.055;
    const TY = H / 2 + 0.03;
    const BASE = '/fwf/refri/';

    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);

    // Lighting (studio vs warm kitchen)
    const hemi = new THREE.HemisphereLight(0xffffff, warmLight ? 0x8a6a4a : 0x6b7480, 0.65);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(warmLight ? 0xffe6c7 : 0xffffff, 1.0);
    sun.position.set(warmLight ? -2.5 : 2.5, 4, 3.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    scene.add(sun);

    const fill = new THREE.DirectionalLight(warmLight ? 0xffd9b0 : 0xbfd4ff, 0.4);
    fill.position.set(-3, 2, 2);
    scene.add(fill);

    const innerLight = new THREE.PointLight(0xdff2ff, 0, 2.2, 1.4);
    innerLight.position.set(0, 1.6, 0.1);

    const makeCanvas = (w: number, h: number) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    };

    // Brushed steel procedural fallback texture
    const sc = makeCanvas(256, 256);
    const sx = sc.getContext('2d')!;
    const grad = sx.createLinearGradient(0, 0, 256, 0);
    grad.addColorStop(0, '#7b8086');
    grad.addColorStop(0.5, '#9aa0a6');
    grad.addColorStop(1, '#767b81');
    sx.fillStyle = grad;
    sx.fillRect(0, 0, 256, 256);
    const steelTex = new THREE.CanvasTexture(sc);
    steelTex.colorSpace = THREE.SRGBColorSpace;

    // Split real product photo across left and right doors
    const dc = [makeCanvas(512, 1024), makeCanvas(512, 1024)];
    dc.forEach((c) => {
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#6b6f74';
      ctx.fillRect(0, 0, 512, 1024);
    });
    const photoT = dc.map((c) => {
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    });
    const frontMats = photoT.map(
      (tex) =>
        new THREE.MeshStandardMaterial({
          map: tex,
          emissiveMap: tex,
          emissive: 0xffffff,
          emissiveIntensity: 0.55,
          metalness: 0.25,
          roughness: 0.38,
        }),
    );

    const pimg = new Image();
    pimg.onload = () => {
      const w = pimg.width;
      const h = pimg.height;
      dc.forEach((c, i) => {
        c.getContext('2d')!.drawImage(pimg, (i * w) / 2, 0, w / 2, h, 0, 0, 512, 1024);
      });
      photoT.forEach((tex) => {
        tex.needsUpdate = true;
      });
      sx.drawImage(pimg, w * 0.55, h * 0.6, w * 0.4, h * 0.3, 0, 0, 256, 256);
      steelTex.needsUpdate = true;
    };
    pimg.src = `${BASE}puertas.jpg`;

    const loader = new THREE.TextureLoader();
    const loadTex = (name: string) => {
      const tex = loader.load(`${BASE}${name}.jpg`);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };
    const pmat = (name: string, ei: number, m: number, r: number) => {
      const tex = loadTex(name);
      return new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: 0xffffff,
        emissiveIntensity: ei,
        metalness: m,
        roughness: r,
      });
    };

    const topM = pmat('techo', 0.45, 0.45, 0.35);
    const backOutM = pmat('trasera', 0.4, 0.2, 0.6);
    const sideL = pmat('lateral-izq', 0.45, 0.5, 0.35);
    const sideR = pmat('lateral-der', 0.45, 0.5, 0.35);
    const backM = pmat('fondo', 0.15, 0, 0.85);
    const innerM = [pmat('interior-izq', 0.15, 0, 0.8), pmat('interior-der', 0.15, 0, 0.8)];

    const steel = new THREE.MeshStandardMaterial({
      map: steelTex,
      metalness: 0.75,
      roughness: 0.45,
    });
    const white = new THREE.MeshStandardMaterial({
      color: 0xf0f4fa,
      roughness: 0.78,
      emissive: 0xcfe0f5,
      emissiveIntensity: 0,
    });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.5, metalness: 0.4 });
    const glassM = new THREE.MeshStandardMaterial({
      color: 0xbfeee6,
      transparent: true,
      opacity: 0.38,
      roughness: 0.1,
      metalness: 0.1,
    });
    const trimM = new THREE.MeshStandardMaterial({ color: 0xd5dadf, metalness: 0.9, roughness: 0.25 });

    const fr = new THREE.Group();
    fr.position.y = 0.03;
    scene.add(fr);
    fr.add(innerLight);

    const addBox = (
      w: number,
      h: number,
      d: number,
      m: THREE.Material | THREE.Material[],
      x: number,
      y: number,
      z: number,
      parent: THREE.Object3D = fr,
    ) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      o.position.set(x, y, z);
      o.castShadow = true;
      o.receiveShadow = true;
      parent.add(o);
      return o;
    };

    // Fridge body
    addBox(t, H - 2 * t, D, [white, sideL, dark, dark, dark, dark], -W / 2 + t / 2, H / 2, 0);
    addBox(t, H - 2 * t, D, [sideR, white, dark, dark, dark, dark], W / 2 - t / 2, H / 2, 0);
    addBox(W, t, D, [topM, topM, topM, white, dark, dark], 0, H - t / 2, 0);
    addBox(W, t, D, [dark, dark, white, dark, dark, dark], 0, t / 2, 0);
    addBox(W - 2 * t, H - 2 * t, t, [white, white, white, white, backM, backOutM], 0, H / 2, -D / 2 + t / 2);

    // Glass shelves inside
    const shelves = Math.max(2, Math.min(6, shelfCount));
    const yStart = 0.25;
    const yEnd = 1.55;
    for (let i = 0; i < shelves; i++) {
      const y = yStart + (i * (yEnd - yStart)) / Math.max(1, shelves - 1);
      addBox(W - 2 * t - 0.02, 0.01, 0.54, glassM, 0, y, -0.05);
      addBox(W - 2 * t - 0.02, 0.014, 0.014, trimM, 0, y, 0.22);
    }

    // Feet
    [-0.38, 0.38].forEach((x) => {
      [-0.28, 0.3].forEach((z) => {
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.03, 14), dark);
        foot.position.set(x, -0.015, z);
        fr.add(foot);
      });
    });

    // Doors
    const dw = W / 2 - 0.003;
    const dh = H - 0.012;
    const doors: Array<{ g: THREE.Group; s: number }> = [];
    (['L', 'R'] as const).forEach((side) => {
      const s = side === 'L' ? -1 : 1;
      const g = new THREE.Group();
      g.position.set(s * (W / 2), H / 2, D / 2 + 0.004);
      fr.add(g);
      const slab = new THREE.Group();
      slab.position.set(-s * (dw / 2), 0, T / 2);
      g.add(slab);
      addBox(dw, dh, T, [sideL, sideL, sideL, sideL, steel, innerM[side === 'L' ? 0 : 1]], 0, 0, 0, slab);
      const fp = new THREE.Mesh(new THREE.PlaneGeometry(dw, dh), frontMats[side === 'L' ? 0 : 1]);
      fp.position.z = T / 2 + 0.001;
      slab.add(fp);
      doors.push({ g, s });
    });

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 6),
      new THREE.ShadowMaterial({ opacity: 0.24 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let curOpen = doorsOpen ? 1 : 0;
    let angle = doorsOpen ? 0 : -0.22;
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const desiredOpen = doorsOpen ? 1 : hoveredRef.current && interactive ? 0.24 : targetOpenRef.current;
      curOpen += (desiredOpen - curOpen) * (reducedMotion ? 1 : 0.12);

      const desiredAngle = doorsOpen ? 0 : hoveredRef.current ? -0.08 : -0.24;
      angle += (desiredAngle - angle) * (reducedMotion ? 1 : 0.08);

      const radius = doorsOpen ? 3.45 : 3.95;
      camera.position.set(Math.sin(angle) * radius, TY + 0.06, Math.cos(angle) * radius);
      camera.lookAt(0, TY, 0);

      for (const d of doors) {
        d.g.rotation.y = d.s * curOpen * Math.PI * 0.58;
      }

      const li = Math.min(1, Math.max(0, curOpen) * 3);
      innerLight.intensity = li * 1.1;
      white.emissiveIntensity = li * 0.18;
      backM.emissiveIntensity = 0.1 + li * 0.5;
      innerM.forEach((m) => {
        m.emissiveIntensity = 0.1 + li * 0.5;
      });

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.dispose();
    };
  }, [doorsOpen, warmLight, shelfCount, interactive]);

  if (webglFailed) {
    return (
      <div
        className="glass panel"
        style={{ textAlign: 'center', width: '100%', maxWidth: 320, margin: '0 auto' }}
      >
        <img
          src="/fwf/refri/puertas.jpg"
          alt={ariaLabel}
          style={{ width: '100%', maxHeight: 360, objectFit: 'contain', borderRadius: 16 }}
        />
        {onActivate && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={onActivate}
            style={{ marginTop: 12, width: '100%' }}
          >
            Abrir mi refri
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      style={{ position: 'relative', width: '100%', height, minHeight: 320 }}
      onPointerEnter={() => {
        hoveredRef.current = true;
      }}
      onPointerLeave={() => {
        hoveredRef.current = false;
      }}
    >
      <canvas
        ref={canvasRef}
        role={onActivate ? 'button' : 'img'}
        tabIndex={onActivate ? 0 : -1}
        aria-label={ariaLabel}
        onClick={onActivate}
        onKeyDown={(e) => {
          if (onActivate && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onActivate();
          }
        }}
        style={{
          width: '100%',
          height: '100%',
          display: 'block',
          cursor: onActivate ? 'pointer' : 'default',
        }}
      />
    </div>
  );
}
