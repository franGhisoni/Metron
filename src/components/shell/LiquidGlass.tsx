/**
 * Fondo de la página + vidrio líquido.
 *
 * Un solo canvas WebGL fijo dibuja el fondo (noche verde con una grilla tipo papel contable,
 * luces que derivan y haces diagonales) y, detrás de cada tarjeta registrada, una placa de vidrio
 * que refracta ese fondo: los cantos actúan como lente (distorsión fuerte con dispersión de color)
 * y el interior queda apenas esmerilado. El texto vive en el DOM, accesible y nítido.
 * Si no hay WebGL, queda el fondo CSS y las tarjetas usan backdrop-filter.
 */
import { useEffect, useRef } from 'react'

export interface GlassCardEntry {
  el: HTMLElement
  radius: number
  /** contenedor con scroll propio: la placa se recorta a su rectángulo */
  clip?: HTMLElement | null
}
const cards = new Set<GlassCardEntry>()
export function registerGlass(c: GlassCardEntry) {
  c.clip = c.clip ?? c.el.parentElement?.closest<HTMLElement>('[data-glass-clip]') ?? null
  cards.add(c)
  return () => {
    cards.delete(c)
  }
}

/** Marco de la app (ventana de vidrio ahumado que contiene todo el panel). Uno solo a la vez. */
let appFrame: { el: HTMLElement; radius: number } | null = null
export function registerFrame(el: HTMLElement, radius: number) {
  appFrame = { el, radius }
  return () => {
    if (appFrame?.el === el) appFrame = null
  }
}

const MAX = 40

const VERT = `
attribute vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
`

const FRAG = `
precision highp float;
uniform vec2 u_view;      // tamaño en px CSS
uniform vec2 u_px;      // tamaño real del canvas en px de dispositivo
uniform float u_time;
uniform float u_scroll;
uniform vec2 u_mouse;
uniform int u_n;
uniform vec4 u_rects[${MAX}];
uniform vec4 u_clips[${MAX}];
uniform float u_radii[${MAX}];
uniform vec4 u_frame;     // marco de la app (x, y, w, h); w = 0 si no hay
uniform float u_frameR;

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float gridLine(float v, float cell, float w) {
  float f = abs(fract(v / cell + 0.5) - 0.5) * cell;
  return 1.0 - smoothstep(0.0, w, f);
}

// Fondo en coordenadas de px CSS (origen arriba a la izquierda).
// Un ambiente desenfocado: verde oliva oscuro, ventanales verticales de luz a la izquierda,
// bokeh suave y una lámpara cálida lejana. Los ventanales dan estructura para que el vidrio refracte.
vec3 bg(vec2 p) {
  float t = u_time;
  vec2 uv = p / u_view;
  vec2 asp = vec2(u_view.x / u_view.y, 1.0);
  vec3 col = mix(vec3(0.085, 0.115, 0.092), vec3(0.030, 0.042, 0.035), smoothstep(-0.1, 1.05, uv.y));

  // ventanales: paños de luz con parantes oscuros, que ondulan apenas
  float x = p.x + sin(p.y * 0.0021 + t * 0.06) * 7.0 + u_scroll * 0.02;
  float cell = 170.0;
  float fx = fract(x / cell);
  float pane = smoothstep(0.03, 0.16, fx) * (1.0 - smoothstep(0.74, 0.90, fx));
  float region = exp(-pow((uv.x - 0.10) / 0.26, 2.0)) + 0.45 * exp(-pow((uv.x - 0.97) / 0.10, 2.0));
  float vfade = smoothstep(1.15, 0.15, uv.y) * (0.75 + 0.25 * sin(t * 0.05));
  col += vec3(0.125, 0.180, 0.135) * pane * region * vfade;
  // travesaño horizontal del ventanal
  float rail = 1.0 - smoothstep(0.0, 26.0, abs(p.y - u_view.y * 0.30));
  col -= vec3(0.05, 0.07, 0.05) * rail * region * 0.8;

  // bokeh y luces que derivan lento
  vec2 l1 = vec2(0.42 + 0.06 * sin(t * 0.05), 0.08 + 0.04 * cos(t * 0.04));
  vec2 l2 = vec2(0.78 + 0.05 * cos(t * 0.045), 0.40 + 0.08 * sin(t * 0.035));
  vec2 l3 = vec2(0.30 + 0.12 * sin(t * 0.03 + 1.3), 0.95);
  vec2 l4 = vec2(0.62 + 0.03 * sin(t * 0.07), 0.22);
  col += vec3(0.10, 0.13, 0.09) * 0.75 * exp(-pow(length((uv - l1) * asp) / 0.34, 2.0));
  col += vec3(0.06, 0.11, 0.08) * 0.65 * exp(-pow(length((uv - l2) * asp) / 0.30, 2.0));
  col += vec3(0.05, 0.08, 0.06) * 0.55 * exp(-pow(length((uv - l3) * asp) / 0.45, 2.0));
  col += vec3(0.16, 0.13, 0.05) * 0.40 * exp(-pow(length((uv - l4) * asp) / 0.10, 2.0));

  // brillo que sigue al mouse
  col += vec3(0.07, 0.10, 0.07) * 0.35 * exp(-pow(length(p - u_mouse) / 280.0, 2.0));
  return col;
}

float sdRound(vec2 p, vec2 c, vec2 hs, float r) {
  vec2 q = abs(p - c) - hs + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, u_px.y - gl_FragCoord.y) / u_px * u_view;
  vec3 col = bg(p);

  // marco de la app: vidrio ahumado grueso, con el canto apenas refractado
  float inFrame = 0.0;
  if (u_frame.z > 0.0) {
    vec2 fc = u_frame.xy + u_frame.zw * 0.5;
    vec2 fh = u_frame.zw * 0.5;
    float fd = sdRound(p, fc, fh, u_frameR);
    if (fd < 0.0) {
      inFrame = 1.0;
      float fk = 1.0 - smoothstep(0.0, 22.0, -fd);
      float e = 0.8;
      vec2 fn = normalize(vec2(
        sdRound(p + vec2(e, 0.0), fc, fh, u_frameR) - sdRound(p - vec2(e, 0.0), fc, fh, u_frameR),
        sdRound(p + vec2(0.0, e), fc, fh, u_frameR) - sdRound(p - vec2(0.0, e), fc, fh, u_frameR)) + 1e-5);
      vec2 fo = fn * fk * fk * 20.0;
      vec3 sm = (bg(p + fo + vec2(26.0, 8.0)) + bg(p + fo + vec2(-22.0, 14.0)) + bg(p + fo + vec2(9.0, -24.0)) + bg(p + fo + vec2(-14.0, -18.0))) * 0.25;
      col = sm * 0.66 + vec3(0.004, 0.008, 0.006);
      float frim = 1.0 - smoothstep(0.0, 2.0, -fd);
      col += vec3(0.75, 0.90, 0.80) * frim * 0.12;
    }
  }

  for (int i = 0; i < ${MAX}; i++) {
    if (i >= u_n) break;
    vec4 R = u_rects[i];
    vec2 c = R.xy + R.zw * 0.5;
    vec2 hs = R.zw * 0.5;
    float r = min(u_radii[i], min(hs.x, hs.y));
    float d = sdRound(p, c, hs, r);
    if (d > 0.0) continue;
    vec4 C = u_clips[i];
    if (p.x < C.x || p.y < C.y || p.x > C.x + C.z || p.y > C.y + C.w) continue;

    float depth = -d;
    float bevel = clamp(min(hs.x, hs.y) * 0.25, 8.0, 14.0);
    float k = 1.0 - smoothstep(0.0, bevel, depth);   // 1 en el canto, 0 adentro
    k = k * k * (3.0 - 2.0 * k);
    float e = 0.6;
    vec2 n = normalize(vec2(
      sdRound(p + vec2(e, 0.0), c, hs, r) - sdRound(p - vec2(e, 0.0), c, hs, r),
      sdRound(p + vec2(0.0, e), c, hs, r) - sdRound(p - vec2(0.0, e), c, hs, r)) + 1e-5);

    // lente en el canto + leve aumento del interior + ondulación líquida
    vec2 off = n * k * 16.0;
    off += vec2(sin(p.y * 0.022 + u_time * 0.6), cos(p.x * 0.018 + u_time * 0.5)) * 1.2;

    // dispersión de color en el canto
    float disp = 0.12 + 0.35 * k;
    vec3 refr;
    refr.r = bg(p + off * (1.0 + disp)).r;
    refr.g = bg(p + off).g;
    refr.b = bg(p + off * (1.0 - disp)).b;

    // interior esmerilado
    vec3 frost = (bg(p + off + vec2(14.0, 5.0)) + bg(p + off + vec2(-12.0, 9.0)) + bg(p + off + vec2(5.0, -14.0)) + bg(p + off + vec2(-8.0, -11.0))) * 0.25;
    vec3 glass = mix(frost * 0.9, refr, 0.3 + 0.5 * k);

    // tinte del vidrio y algo de luz propia
    glass = glass * mix(1.04, 0.80, inFrame) + vec3(0.016, 0.022, 0.018);

    // canto iluminado (más fuerte arriba a la izquierda) y reflejo especular
    float rim = 1.0 - smoothstep(0.0, 2.2, depth);
    float lit = 0.55 + 0.45 * dot(-n, normalize(vec2(-0.6, -1.0)));
    glass += vec3(0.80, 0.92, 0.84) * rim * 0.18 * lit;
    float spec = pow(max(dot(-n, normalize(vec2(-0.4, -1.0))), 0.0), 8.0) * k * k;
    glass += vec3(0.85, 1.0, 0.92) * spec * 0.10;
    // reflejo suave del mouse sobre la placa
    glass += vec3(0.10, 0.16, 0.12) * 0.25 * exp(-pow(length(p - u_mouse) / 180.0, 2.0));

    col = glass;
    break;
  }

  // grano fino
  col += (hash(gl_FragCoord.xy + fract(u_time) * 100.0) - 0.5) * 0.012;
  gl_FragColor = vec4(col, 1.0);
}
`

export function LiquidGlassBackground() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    if (new URLSearchParams(location.search).has('nogl')) return
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' })
    if (!gl) return
    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        console.warn(gl.getShaderInfoLog(s))
        return null
      }
      return s
    }
    const vs = compile(gl.VERTEX_SHADER, VERT)
    const fs = compile(gl.FRAGMENT_SHADER, FRAG)
    if (!vs || !fs) return
    const prog = gl.createProgram()!
    gl.attachShader(prog, vs)
    gl.attachShader(prog, fs)
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return
    gl.useProgram(prog)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'a_pos')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const U = (n: string) => gl.getUniformLocation(prog, n)
    const uView = U('u_view'),
      uPx = U('u_px'),
      uTime = U('u_time'),
      uScroll = U('u_scroll'),
      uMouse = U('u_mouse'),
      uN = U('u_n'),
      uRects = U('u_rects'),
      uClips = U('u_clips'),
      uRadii = U('u_radii'),
      uFrame = U('u_frame'),
      uFrameR = U('u_frameR')

    document.documentElement.classList.add('gl-on')
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const rects = new Float32Array(MAX * 4)
    const clips = new Float32Array(MAX * 4)
    const radii = new Float32Array(MAX)
    const mouse = { x: -9999, y: -9999, tx: -9999, ty: -9999 }
    const onMove = (e: PointerEvent) => {
      mouse.tx = e.clientX
      mouse.ty = e.clientY
      if (mouse.x < -5000) {
        mouse.x = e.clientX
        mouse.y = e.clientY
      }
    }
    window.addEventListener('pointermove', onMove, { passive: true })

    let w = 0,
      h = 0,
      dpr = 1
    // El tamaño se toma del propio canvas (no de window.innerWidth): en Windows la barra de scroll
    // ocupa ancho y, si no, la placa queda corrida respecto de la tarjeta.
    let ox = 0,
      oy = 0
    const resize = () => {
      const cr = canvas.getBoundingClientRect()
      ox = cr.left
      oy = cr.top
      const nd = Math.min(window.devicePixelRatio || 1, 1.5)
      if (cr.width === w && cr.height === h && nd === dpr) return
      dpr = nd
      w = cr.width
      h = cr.height
      canvas.width = Math.max(1, Math.round(w * dpr))
      canvas.height = Math.max(1, Math.round(h * dpr))
      gl.viewport(0, 0, canvas.width, canvas.height)
    }
    resize()
    window.addEventListener('resize', resize)

    let raf = 0
    const t0 = performance.now()
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      draw(now)
    }
    // dibujar también en cada scroll, para que la placa no quede un cuadro atrás de su tarjeta
    const onScroll = () => draw(performance.now())
    window.addEventListener('scroll', onScroll, { passive: true, capture: true })
    const draw = (now: number) => {
      if (document.hidden) return
      resize()
      let n = 0
      for (const c of cards) {
        if (n >= MAX) break
        const r = c.el.getBoundingClientRect()
        if (r.bottom < -40 || r.top > h + 40 || r.width < 4 || r.height < 4) continue
        // tarjetas invisibles (opacidad 0 o display none) no dibujan placa
        const vis = (c.el as HTMLElement & { checkVisibility?: (o: object) => boolean }).checkVisibility?.({ opacityProperty: true, visibilityProperty: true })
        if (vis === false) continue
        let cl = -1e5,
          ct = -1e5,
          cw = 1e6,
          ch = 1e6
        if (c.clip) {
          const k = c.clip.getBoundingClientRect()
          cl = k.left - ox
          ct = k.top - oy
          cw = k.width
          ch = k.height
          if (r.bottom < k.top || r.top > k.bottom) continue
        }
        rects[n * 4] = r.left - ox
        rects[n * 4 + 1] = r.top - oy
        rects[n * 4 + 2] = r.width
        rects[n * 4 + 3] = r.height
        clips[n * 4] = cl
        clips[n * 4 + 1] = ct
        clips[n * 4 + 2] = cw
        clips[n * 4 + 3] = ch
        radii[n] = c.radius
        n++
      }
      mouse.x += (mouse.tx - mouse.x) * 0.12
      mouse.y += (mouse.ty - mouse.y) * 0.12
      gl.uniform2f(uView, w, h)
      gl.uniform2f(uPx, canvas.width, canvas.height)
      gl.uniform1f(uTime, reduce ? 0 : (now - t0) / 1000)
      gl.uniform1f(uScroll, window.scrollY)
      gl.uniform2f(uMouse, mouse.x - ox, mouse.y - oy)
      gl.uniform1i(uN, n)
      gl.uniform4fv(uRects, rects)
      gl.uniform4fv(uClips, clips)
      // el marco solo existe en escritorio (en celular el layout es una página común)
      if (appFrame && getComputedStyle(appFrame.el).position === 'fixed') {
        const f = appFrame.el.getBoundingClientRect()
        gl.uniform4f(uFrame, f.left - ox, f.top - oy, f.width, f.height)
        gl.uniform1f(uFrameR, appFrame.radius)
      } else gl.uniform4f(uFrame, 0, 0, 0, 0)
      gl.uniform1fv(uRadii, radii)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('scroll', onScroll, { capture: true })
      document.documentElement.classList.remove('gl-on')
    }
  }, [])
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-0 h-full w-full" />
}
