import { cn } from "@/lib/utils";
import { useEffect, useRef } from "react";
import type * as React from "react";

const vertexShaderGLSL = `
attribute vec2 position;
varying vec2 vUv;
void main() {
  vUv = position * 0.5 + 0.5;
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

const fragmentShaderGLSL = `
precision highp float;
varying vec2 vUv;

uniform vec2  u_resolution;
uniform float u_time;
uniform float u_grain;
uniform float u_scale;
uniform vec2  u_mouse;
uniform vec3  u_colors[4];
uniform vec3  u_bg;

vec3 permute(vec3 x) { return mod(((x*34.0)+1.0)*x, 289.0); }

float snoise(vec2 v){
  const vec4 C = vec4(0.211324865405187, 0.366025403784439,
           -0.577350269189626, 0.024390243902439);
  vec2 i  = floor(v + dot(v, C.yy));
  vec2 x0 = v -   i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0))
  + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy),
    dot(x12.zw,x12.zw)), 0.0);
  m = m*m;
  m = m*m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);
  vec3 g;
  g.x  = a0.x  * x0.x  + h.x  * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

void main() {
  vec2 uv = vUv;
  float ratio = u_resolution.x / max(u_resolution.y, 1.0);
  vec2 p = (uv - 0.5) * u_scale;
  p.x *= ratio;
  p += (u_mouse - 0.5) * 0.14;

  float t = u_time * 0.1;

  float n1 = snoise(p * 0.42 + vec2(t * 0.2, -t * 0.3));
  float n2 = snoise(p * 0.58 + vec2(-t * 0.15, t * 0.25) + n1 * 0.25);
  float n3 = snoise(p * 0.78 + vec2(t * 0.1, -t * 0.2) + n2 * 0.2);

  vec3 col = u_bg;
  float dist = length(p) * 1.35;
  float vignette = 1.0 - smoothstep(0.35, 1.35, dist);

  col = mix(col, u_colors[0], smoothstep(-0.2, 0.55, n1) * 0.85);
  col = mix(col, u_colors[1], smoothstep(-0.1, 0.65, n2) * 0.72);
  col = mix(col, u_colors[2], smoothstep(-0.25, 0.5, n3) * 0.62);
  col = mix(col, u_colors[3], smoothstep(0.0, 0.75, n1 * n2) * 0.45);

  float glow = smoothstep(0.85, 0.0, dist) * 0.26;
  col += u_colors[2] * glow;
  col = mix(col * 0.25, col, vignette);

  float grain = fract(sin(dot(uv, vec2(12.9898, 78.233))) * 43758.5453 + u_time);
  col += (grain - 0.5) * u_grain * 0.08;

  gl_FragColor = vec4(col, 1.0);
}
`;

export interface VelarisProps {
  bg?: string;
  colors?: readonly [string, string, string, string];
  speed?: number;
  grain?: number;
  scale?: number;
  interactive?: boolean;
  height?: string;
  className?: string;
  children?: React.ReactNode;
}

const DEFAULT_COLORS: readonly [string, string, string, string] = [
  "#1a1b26",
  "#27293b",
  "#3f4259",
  "#000000",
];

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return [0, 0, 0];
  return [
    Number.parseInt(clean.slice(0, 2), 16) / 255,
    Number.parseInt(clean.slice(2, 4), 16) / 255,
    Number.parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function compileShader(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export default function Velaris({
  bg = "#000000",
  colors = DEFAULT_COLORS,
  speed = 0.45,
  grain = 0.24,
  scale = 1.12,
  interactive = true,
  height,
  className,
  children,
}: VelarisProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const gl = canvas.getContext("webgl", { alpha: false, antialias: false });
    if (!gl) return;

    const vs = compileShader(gl, gl.VERTEX_SHADER, vertexShaderGLSL);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragmentShaderGLSL);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return;
    }

    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return;
    }

    const buffer = gl.createBuffer();
    if (!buffer) {
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return;
    }

    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    const posLoc = gl.getAttribLocation(program, "position");
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const locs = {
      res: gl.getUniformLocation(program, "u_resolution"),
      time: gl.getUniformLocation(program, "u_time"),
      grain: gl.getUniformLocation(program, "u_grain"),
      scale: gl.getUniformLocation(program, "u_scale"),
      mouse: gl.getUniformLocation(program, "u_mouse"),
      colors: gl.getUniformLocation(program, "u_colors"),
      bg: gl.getUniformLocation(program, "u_bg"),
    };

    const flatColors = new Float32Array(colors.slice(0, 4).flatMap(hexToRgb));
    const bgRgb = hexToRgb(bg);
    const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    let rafId = 0;
    let inView = true;
    let contextLost = false;
    let targetX = 0.5;
    let targetY = 0.5;
    let mouseX = 0.5;
    let mouseY = 0.5;

    const resize = () => {
      if (contextLost || gl.isContextLost()) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextWidth = Math.max(1, Math.round(container.clientWidth * dpr));
      const nextHeight = Math.max(1, Math.round(container.clientHeight * dpr));
      if (canvas.width !== nextWidth || canvas.height !== nextHeight) {
        canvas.width = nextWidth;
        canvas.height = nextHeight;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    const drawFrame = (timeSeconds: number) => {
      if (contextLost || gl.isContextLost()) return;
      gl.useProgram(program);
      gl.uniform2f(locs.res, canvas.width, canvas.height);
      gl.uniform1f(locs.time, timeSeconds);
      gl.uniform1f(locs.grain, grain);
      gl.uniform1f(locs.scale, scale);
      gl.uniform2f(locs.mouse, mouseX, mouseY);
      gl.uniform3f(locs.bg, bgRgb[0], bgRgb[1], bgRgb[2]);
      gl.uniform3fv(locs.colors, flatColors);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const startLoop = () => {
      stopLoop();
      if (contextLost || document.hidden || !inView) return;
      if (reduceQuery.matches) {
        mouseX = 0.5;
        mouseY = 0.5;
        drawFrame(2.4);
        return;
      }
      const tick = (now: number) => {
        mouseX += (targetX - mouseX) * 0.06;
        mouseY += (targetY - mouseY) * 0.06;
        drawFrame(now * 0.001 * speed);
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!interactive || reduceQuery.matches) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      targetX = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
      targetY = Math.min(1, Math.max(0, 1 - (event.clientY - rect.top) / rect.height));
    };

    const onPointerLeave = () => {
      targetX = 0.5;
      targetY = 0.5;
    };

    const onContextLost = (event: Event) => {
      event.preventDefault();
      contextLost = true;
      stopLoop();
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const ro = new ResizeObserver(() => {
      resize();
      if (reduceQuery.matches) drawFrame(2.4);
    });
    ro.observe(container);

    const io = new IntersectionObserver((entries) => {
      inView = entries[0]?.isIntersecting ?? true;
      if (inView) {
        startLoop();
      } else {
        stopLoop();
      }
    });
    io.observe(container);

    resize();
    startLoop();

    if (interactive) {
      container.addEventListener("pointermove", onPointerMove, { passive: true });
      container.addEventListener("pointerleave", onPointerLeave);
    }
    canvas.addEventListener("webglcontextlost", onContextLost);
    document.addEventListener("visibilitychange", onVisibilityChange);
    reduceQuery.addEventListener("change", startLoop);

    return () => {
      stopLoop();
      ro.disconnect();
      io.disconnect();
      container.removeEventListener("pointermove", onPointerMove);
      container.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      reduceQuery.removeEventListener("change", startLoop);
      if (!gl.isContextLost()) {
        gl.deleteBuffer(buffer);
        gl.deleteProgram(program);
        gl.deleteShader(vs);
        gl.deleteShader(fs);
      }
    };
  }, [bg, colors, speed, grain, scale, interactive]);

  return (
    <div
      ref={containerRef}
      style={height ? { height } : undefined}
      className={cn("velaris-surface", className)}
    >
      <canvas ref={canvasRef} className="velaris-canvas" />
      <div className="velaris-scrim" aria-hidden="true" />
      <div className="velaris-content">{children}</div>
    </div>
  );
}
