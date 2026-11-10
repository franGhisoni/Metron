/* Escena 3D decorativa del sitio público. Se carga de forma diferida. */
import { Canvas, useFrame } from '@react-three/fiber'
import { Environment, Lightformer, MeshDistortMaterial } from '@react-three/drei'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** progreso de scroll: 0 en el hero, 1 al llegar a "Cómo funciona" */
function scrollProgress() {
  const how = document.getElementById('como-funciona')
  const top = how ? how.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.35 : 2000
  return clamp(window.scrollY / Math.max(1, top), 0, 1.6)
}

const C_VIOLET = new THREE.Color('#3c5a48')
const C_CYAN = new THREE.Color('#5d7d68')
const C_INDIGO = new THREE.Color('#2a3f33')

function Blob({ lite }: { lite: boolean }) {
  const mesh = useRef<THREE.Mesh>(null)
  const mat = useRef<THREE.MeshPhysicalMaterial & { distort: number }>(null)
  const pts = useRef<THREE.Points>(null)
  const ptsMat = useRef<THREE.PointsMaterial>(null)
  const tmp = useMemo(() => new THREE.Color(), [])
  // punto redondo y suave para las partículas
  const sprite = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const g = c.getContext('2d')!
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    grd.addColorStop(0, 'rgba(255,255,255,1)')
    grd.addColorStop(0.35, 'rgba(255,255,255,0.8)')
    grd.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grd
    g.fillRect(0, 0, 64, 64)
    return new THREE.CanvasTexture(c)
  }, [])

  const positions = useMemo(() => {
    const n = lite ? 900 : 2400
    const arr = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      // distribución uniforme sobre la esfera, con algo de espesor
      const u = Math.random() * 2 - 1
      const t = Math.random() * Math.PI * 2
      const r = 1.25 + Math.random() * 0.25
      const s = Math.sqrt(1 - u * u)
      arr[i * 3] = r * s * Math.cos(t)
      arr[i * 3 + 1] = r * s * Math.sin(t)
      arr[i * 3 + 2] = r * u
    }
    return arr
  }, [lite])

  useFrame((state, dt) => {
    const p = scrollProgress()
    const wide = state.size.width > 900
    const m = mesh.current
    if (!m) return
    // recorrido: derecha en el hero, cruza a la izquierda y se centra antes de "Cómo funciona"
    const tx = wide ? THREE.MathUtils.lerp(2.1, 3.4, smooth(0.05, 0.4, p)) - 3.4 * smooth(0.75, 1, p) : 0
    const ty = wide ? 0.1 - 0.3 * smooth(0, 1, p) : 0.9 - 0.4 * smooth(0, 1, p)
    m.position.x = THREE.MathUtils.damp(m.position.x, tx, 4, dt)
    m.position.y = THREE.MathUtils.damp(m.position.y, ty, 4, dt)
    // reacciona al mouse
    m.rotation.y += dt * 0.18
    m.rotation.x = THREE.MathUtils.damp(m.rotation.x, state.pointer.y * 0.5, 3, dt)
    m.rotation.z = THREE.MathUtils.damp(m.rotation.z, -state.pointer.x * 0.4, 3, dt)
    // se desarma en partículas al llegar a "Cómo funciona"
    const dissolve = smooth(0.7, 1, p)
    const base = (wide ? 0.95 : 0.7) * (1 - 0.55 * smooth(0.05, 0.4, p) + 0.3 * smooth(0.75, 0.95, p))
    m.scale.setScalar(base * (1 - dissolve * 0.98))
    m.visible = dissolve < 0.99
    if (mat.current) {
      tmp.copy(C_VIOLET).lerp(C_CYAN, smooth(0.15, 0.6, p)).lerp(C_INDIGO, smooth(0.6, 1, p))
      mat.current.color.lerp(tmp, 0.08)
      mat.current.distort = 0.26 + 0.18 * smooth(0.4, 0.9, p) + Math.abs(state.pointer.x) * 0.08
    }
    if (pts.current && ptsMat.current) {
      pts.current.position.copy(m.position)
      pts.current.rotation.y += dt * 0.08
      const spread = 1 + dissolve * 0.9 + smooth(1, 1.5, p) * 0.3
      pts.current.scale.setScalar(base * spread)
      ptsMat.current.opacity = (lite ? (wide ? 0.8 : 0.4) : 0.06) + dissolve * 0.85 - smooth(1.15, 1.55, p) * 0.9
      ptsMat.current.color.copy(tmp)
    }
  })

  return (
    <group>
      {!lite && (
        <mesh ref={mesh}>
          <icosahedronGeometry args={[1, 48]} />
          <MeshDistortMaterial
            ref={mat as never}
            color="#3c5a48"
            metalness={1}
            roughness={0.1}
            clearcoat={1}
            clearcoatRoughness={0.06}
            distort={0.3}
            speed={1.6}
            envMapIntensity={1.4}
          />
        </mesh>
      )}
      {lite && <mesh ref={mesh} visible={false} />}
      <points ref={pts}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        </bufferGeometry>
        <pointsMaterial ref={ptsMat} map={sprite} alphaTest={0.01} size={lite ? 0.06 : 0.045} sizeAttenuation transparent depthWrite={false} color="#c6f0d4" opacity={0.1} blending={THREE.AdditiveBlending} />
      </points>
    </group>
  )
}

export default function Hero3D({ lite = false }: { lite?: boolean }) {
  return (
    <Canvas dpr={[1, lite ? 1.25 : 1.75]} camera={{ position: [0, 0, 5.2], fov: 42 }} gl={{ antialias: !lite, alpha: true, powerPreference: 'high-performance' }} style={{ pointerEvents: 'none' }} eventSource={typeof document !== 'undefined' ? document.body : undefined}>
      <ambientLight intensity={0.25} />
      {!lite && (
        <Environment resolution={256} frames={1}>
          <Lightformer form="rect" intensity={1.6} color="#1d2a22" position={[0, 0, 7]} scale={[14, 14, 1]} />
          <Lightformer form="rect" intensity={2.4} color="#d6efdd" position={[6, 0, 0]} rotation-y={-Math.PI / 2} scale={[12, 7, 1]} />
          <Lightformer form="rect" intensity={1.6} color="#8fdcaa" position={[-6, 1, 0]} rotation-y={Math.PI / 2} scale={[12, 7, 1]} />
          <Lightformer form="rect" intensity={2.6} color="#ffffff" position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[14, 4, 1]} />
          <Lightformer form="rect" intensity={1.2} color="#2a3a2f" position={[0, -6, 0]} rotation-x={-Math.PI / 2} scale={[14, 6, 1]} />
          <Lightformer form="rect" intensity={1.2} color="#3b4a36" position={[0, 0, -7]} scale={[14, 14, 1]} />
        </Environment>
      )}
      <Blob lite={lite} />
    </Canvas>
  )
}
