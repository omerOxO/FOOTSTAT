import { useEffect, useRef } from "react";
import {
  Scene,
  PerspectiveCamera,
  WebGLRenderer,
  IcosahedronGeometry,
  MeshBasicMaterial,
  Mesh,
} from "three";
import { useReducedMotion } from "motion/react";
export function MatchOrb() {
  const ref = useRef<HTMLCanvasElement>(null),
    reduce = useReducedMotion();
  useEffect(() => {
    const canvas = ref.current!;
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
    } catch {
      return;
    }
    renderer.setSize(100, 100, false);
    const scene = new Scene(),
      camera = new PerspectiveCamera(40, 1, 0.1, 100);
    camera.position.z = 3.4;
    const geometry = new IcosahedronGeometry(1, 1),
      material = new MeshBasicMaterial({ color: 0xff7138, wireframe: true }),
      mesh = new Mesh(geometry, material);
    scene.add(mesh);
    const render = (t: number) => {
      mesh.rotation.y = t * 0.00018;
      renderer.render(scene, camera);
    };
    render(0);
    const observer = new IntersectionObserver(([e]) =>
      renderer.setAnimationLoop(e.isIntersecting && !reduce ? render : null),
    );
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      renderer.setAnimationLoop(null);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    };
  }, [reduce]);
  return <canvas width="100" height="100" ref={ref} aria-hidden />;
}
