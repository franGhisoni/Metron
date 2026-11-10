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
}
const cards = new Set<GlassCardEntry>()
export function registerGlass(c: GlassCardEntry) {
  cards.add(c)
  return () => {
    cards.delete(c)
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
uniform float u_radii[${MAX}];

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float gridLine(float v, float cell, float w) {
  float f = abs(fract(v / cell + 0.5) - 0.5) * cell;
  return 1.0 - smoothstep(0.0, w, f);
}

// Fondo en coordenadas de px CSS (origen arriba a la izquierda)
vec3 bg(vec2 p) {
  float t = u_time;
  vec2 uv = p / u_view;
  vec3 c0 = vec3(0.010, 0.040, 0.030);
  vec3 c1 = vec3(0.018, 0.085, 0.062);
  vec3 col = mix(c1, c0, smoothstep(0.0, 1.0, uv.y));

  // luces esmeralda que derivan lento
  vec2 l1 = vec2(0.18 + 0.10 * sin(t * 0.07), 0.12 + 0.08 * cos(t * 0.05));
  vec2 l2 = vec2(0.86 + 0.06 * cos(t * 0.06), 0.62 + 0.10 * sin(t * 0.045));
  vec2 l3 = vec2(0.52 + 0.20 * sin(t * 0.03 + 1.3), 1.05);
  vec2 asp = vec2(u_view.x / u_view.y, 1.0);
  col += vec3(0.07, 0.30, 0.20) * 0.55 * exp(-pow(length((uv - l1) * asp) / 0.42, 2.0));
  col += vec3(0.03, 0.22, 0.20) * 0.45 * exp(-pow(length((uv - l2) * asp) / 0.38, 2.0));
  col += vec3(0.05, 0.20, 0.12) * 0.35 * exp(-pow(length((uv - l3) * asp) / 0.50, 2.0));

  // haces de luz diagonales, muy suaves
  float sh = sin((p.x * 0.6 + p.y) * 0.0045 - t * 0.12) * 0.5 + 0.5;
  col += vec3(0.04, 0.10, 0.08) * pow(sh, 6.0) * 0.6;

  // grilla tipo papel contable, con parallax del scroll
  vec2 g = vec2(p.x, p.y + u_scroll * 0.35);
  float minor = max(gridLine(g.x, 48.0, 0.9), gridLine(g.y, 48.0, 0.9));
  float major = max(gridLine(g.x, 240.0, 1.1), gridLine(g.y, 240.0, 1.1));
  float fade = 0.55 + 0.45 * smoothstep(1.1, 0.0, uv.y);
  col += vec3(0.30, 0.75, 0.58) * (minor * 0.03 + major * 0.075) * fade;

  // cintas de luz: curvas finas que el vidrio dobla en los cantos
  float ys = p.y + u_scroll * 0.25;
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    float per = 900.0 + fk * 420.0;
    float yy = mod(ys + fk * 310.0, per) - per * 0.5;
    float curve = sin(p.x * (0.0024 + fk * 0.0007) + t * (0.10 + fk * 0.04) + fk * 2.1) * (120.0 + fk * 50.0)
                + sin(p.x * 0.006 - t * 0.07 + fk) * 22.0;
    float dd = abs(yy - curve);
    col += vec3(0.25, 0.85, 0.60) * (exp(-dd * dd / 3.0) * 0.32 + exp(-dd * dd / 900.0) * 0.06);
  }

  // brillo que sigue al mouse
  col += vec3(0.06, 0.20, 0.14) * 0.35 * exp(-pow(length(p - u_mouse) / 260.0, 2.0));
  return col;
}

float sdRound(vec2 p, vec2 c, vec2 hs, float r) {
  vec2 q = abs(p - c) - hs + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, u_px.y - gl_FragCoord.y) / u_px * u_view;
  vec3 col = bg(p);

  for (int i = 0; i < ${MAX}; i++) {
    if (i >= u_n) break;
    vec4 R = u_rects[i];
    vec2 c = R.xy + R.zw * 0.5;
    vec2 hs = R.zw * 0.5;
    float r = min(u_radii[i], min(hs.x, hs.y));
    float d = sdRound(p, c, hs, r);
    if (d > 0.0) continue;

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
    glass = glass * 1.05 + vec3(0.012, 0.030, 0.022);

    // canto iluminado (más fuerte arriba a la izquierda) y reflejo especular
    float rim = 1.0 - smoothstep(0.0, 2.2, depth);
    float lit = 0.55 + 0.45 * dot(-n, normalize(vec2(-0.6, -1.0)));
    glass += vec3(0.75, 0.95, 0.85) * rim * 0.22 * lit;
    float spec = pow(max(dot(-n, normalize(vec2(-0.4, -1.0))), 0.0), 8.0) * k * k;
    glass += vec3(0.85, 1.0, 0.92) * spec * 0.10;
    // reflejo suave del mouse sobre la placa
    glass += vec3(0.10, 0.25, 0.18) * 0.25 * exp(-pow(length(p - u_mouse) / 180.0, 2.0));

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
      uRadii = U('u_radii')

    document.documentElement.classList.add('gl-on')
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const rects = new Float32Array(MAX * 4)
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
        rects[n * 4] = r.left - ox
        rects[n * 4 + 1] = r.top - oy
        rects[n * 4 + 2] = r.width
        rects[n * 4 + 3] = r.height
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
