import { Canvas, useFrame } from '@react-three/fiber'
import { screenCover } from '../cover'
import { useEffect, useMemo, useRef } from 'react'
import { useMotionValueEvent, type MotionValue } from 'framer-motion'
import * as THREE from 'three'

const POINT_VERTEX = /* glsl */ `
uniform float uSize;
uniform float uDpr;
varying float vFront;

void main() {
  vec4 worldCenter = modelMatrix * vec4(position, 1.0);
  vec3 sphereCenter = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec3 radial = normalize(worldCenter.xyz - sphereCenter);
  vec3 viewDir = normalize(cameraPosition - worldCenter.xyz);
  vFront = clamp(dot(radial, viewDir), 0.0, 1.0);

  vec4 mv = viewMatrix * worldCenter;
  gl_Position = projectionMatrix * mv;
  gl_PointSize = max(2.0, uSize * uDpr * projectionMatrix[1][1] / max(0.2, -mv.z));
}
`

const LINE_VERTEX = /* glsl */ `
varying float vFront;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vec3 sphereCenter = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec3 radial = normalize(worldPos.xyz - sphereCenter);
  vec3 viewDir = normalize(cameraPosition - worldPos.xyz);
  vFront = clamp(dot(radial, viewDir), 0.0, 1.0);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`

const POINT_FRAGMENT = /* glsl */ `
uniform float uCover;
uniform float uReturn;
uniform vec2 uResolution;
uniform float uOpacity;
varying float vFront;

float lightMix() {
  float blackEdge = uCover * uResolution.y;
  float whiteEdge = uReturn * uResolution.y;
  float onHero = smoothstep(blackEdge - 1.5, blackEdge + 1.5, gl_FragCoord.y);
  float onThird = 1.0 - smoothstep(whiteEdge - 1.5, whiteEdge + 1.5, gl_FragCoord.y);
  return max(onHero, onThird);
}

void main() {
  vec2 uv = gl_PointCoord - vec2(0.5);
  float circle = smoothstep(0.5, 0.38, length(uv));
  if (circle < 0.02) discard;

  float onLight = lightMix();
  float front = smoothstep(0.0, 0.82, vFront);
  vec3 ink = mix(vec3(1.0), vec3(0.0), onLight);
  vec3 farColor = mix(vec3(0.48), vec3(0.62), onLight);
  vec3 color = mix(farColor, ink, front);
  float alpha = uOpacity * mix(0.42, 1.0, front) * circle;
  gl_FragColor = vec4(color, alpha);
}
`

const LINE_FRAGMENT = /* glsl */ `
uniform float uCover;
uniform float uReturn;
uniform vec2 uResolution;
uniform float uOpacity;
varying float vFront;

float lightMix() {
  float blackEdge = uCover * uResolution.y;
  float whiteEdge = uReturn * uResolution.y;
  float onHero = smoothstep(blackEdge - 1.5, blackEdge + 1.5, gl_FragCoord.y);
  float onThird = 1.0 - smoothstep(whiteEdge - 1.5, whiteEdge + 1.5, gl_FragCoord.y);
  return max(onHero, onThird);
}

void main() {
  float onLight = lightMix();
  float front = smoothstep(0.0, 0.82, vFront);
  vec3 ink = mix(vec3(1.0), vec3(0.0), onLight);
  vec3 farColor = mix(vec3(0.48), vec3(0.62), onLight);
  vec3 color = mix(farColor, ink, front);
  float alpha = uOpacity * mix(0.42, 1.0, front);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(color, alpha);
}
`

function smoothstep(value: number) {
  const t = THREE.MathUtils.clamp(value, 0, 1)
  return t * t * (3 - 2 * t)
}

function buildNetwork(count: number, neighbors: number) {
  const points: THREE.Vector3[] = []
  const golden = Math.PI * (3 - Math.sqrt(5))

  for (let i = 0; i < count; i += 1) {
    const y = 1 - (i / (count - 1)) * 2
    const radius = Math.sqrt(1 - y * y)
    const theta = golden * i
    points.push(new THREE.Vector3(Math.cos(theta) * radius, y, Math.sin(theta) * radius))
  }

  const seen = new Set<string>()
  const linePositions: number[] = []

  for (let i = 0; i < count; i += 1) {
    const nearest: { index: number; distance: number }[] = []
    for (let j = 0; j < count; j += 1) {
      if (i === j) continue
      nearest.push({ index: j, distance: points[i].distanceToSquared(points[j]) })
    }
    nearest.sort((a, b) => a.distance - b.distance)

    for (let k = 0; k < neighbors; k += 1) {
      const j = nearest[k].index
      const a = Math.min(i, j)
      const b = Math.max(i, j)
      const key = `${a}-${b}`
      if (seen.has(key)) continue
      seen.add(key)
      linePositions.push(points[a].x, points[a].y, points[a].z, points[b].x, points[b].y, points[b].z)
    }
  }

  const pointGeometry = new THREE.BufferGeometry()
  const positions = new Float32Array(count * 3)
  points.forEach((point, index) => {
    positions[index * 3] = point.x
    positions[index * 3 + 1] = point.y
    positions[index * 3 + 2] = point.z
  })
  pointGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))

  const lineGeometry = new THREE.BufferGeometry()
  lineGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(linePositions), 3))

  return { pointGeometry, lineGeometry }
}

function makeMaterial(points: boolean) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      uCover: { value: 0 },
      uReturn: { value: 0 },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uOpacity: { value: 1 },
      uSize: { value: 16 },
      uDpr: { value: 1 },
    },
    vertexShader: points ? POINT_VERTEX : LINE_VERTEX,
    fragmentShader: points ? POINT_FRAGMENT : LINE_FRAGMENT,
  })
}

function Network({
  phase1Ref,
  phase2Ref,
  mobileRef,
}: {
  phase1Ref: { current: number }
  phase2Ref: { current: number }
  mobileRef: { current: boolean }
}) {
  const group = useRef<THREE.Group>(null)
  const shadow = useRef<THREE.Mesh>(null)
  const motion = useRef({ progress: 0, morph: 0, rotation: 0.55 })

  const { pointGeometry, lineGeometry, pointMaterial, lineMaterial, shadowMaterial } = useMemo(() => {
    const network = buildNetwork(200, 5)
    const shadowCanvas = document.createElement('canvas')
    shadowCanvas.width = 256
    shadowCanvas.height = 256
    const context = shadowCanvas.getContext('2d')
    if (context) {
      const gradient = context.createRadialGradient(128, 128, 8, 128, 128, 122)
      gradient.addColorStop(0, 'rgba(0, 0, 0, 0.34)')
      gradient.addColorStop(0.45, 'rgba(0, 0, 0, 0.14)')
      gradient.addColorStop(1, 'rgba(0, 0, 0, 0)')
      context.fillStyle = gradient
      context.fillRect(0, 0, 256, 256)
    }
    const texture = new THREE.CanvasTexture(shadowCanvas)
    const shadowMat = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    })

    return {
      pointGeometry: network.pointGeometry,
      lineGeometry: network.lineGeometry,
      pointMaterial: makeMaterial(true),
      lineMaterial: makeMaterial(false),
      shadowMaterial: shadowMat,
    }
  }, [])

  useEffect(() => {
    return () => {
      pointGeometry.dispose()
      lineGeometry.dispose()
      pointMaterial.dispose()
      lineMaterial.dispose()
      shadowMaterial.map?.dispose()
      shadowMaterial.dispose()
    }
  }, [lineGeometry, lineMaterial, pointGeometry, pointMaterial, shadowMaterial])

  useFrame((state, delta) => {
    motion.current.progress = THREE.MathUtils.damp(motion.current.progress, phase1Ref.current, 8, delta)
    motion.current.morph = THREE.MathUtils.damp(motion.current.morph, phase2Ref.current, 4.5, delta)
    motion.current.rotation += delta * 0.16
    const progress = motion.current.progress
    const morph = motion.current.morph
    const move = smoothstep(Math.max(0, (progress - 0.38) / 0.62))
    const fade = smoothstep(Math.max(0, (progress - 0.42) / 0.58))
    const mobile = mobileRef.current
    const homeX = mobile ? 0.42 : 1.48
    const homeY = mobile ? 1.05 : 0.28
    const homeZ = mobile ? -0.2 : 0.15
    const homeScale = mobile ? 0.92 : 1.52
    const x = THREE.MathUtils.lerp(
      mobile ? THREE.MathUtils.lerp(0.42, 0.04, move) : THREE.MathUtils.lerp(1.48, 0.18, move),
      homeX,
      morph,
    )
    const y = THREE.MathUtils.lerp(
      mobile ? THREE.MathUtils.lerp(1.05, 0.08, move) : THREE.MathUtils.lerp(0.28, 0.02, move),
      homeY,
      morph,
    )
    const z = THREE.MathUtils.lerp(
      mobile ? THREE.MathUtils.lerp(-0.2, -1.15, move) : THREE.MathUtils.lerp(0.15, -1.45, move),
      homeZ,
      morph,
    )
    const scale = THREE.MathUtils.lerp(
      mobile ? THREE.MathUtils.lerp(0.92, 1.32, move) : THREE.MathUtils.lerp(1.52, 2.05, move),
      homeScale,
      morph,
    )
    const settled = mobile ? THREE.MathUtils.lerp(0.2, 0.12, fade) : THREE.MathUtils.lerp(1, 0.16, fade)
    const opacity = mobile ? THREE.MathUtils.lerp(settled, 0.28, morph) : THREE.MathUtils.lerp(settled, 1, morph)

    if (group.current) {
      group.current.rotation.x = 0.32
      group.current.rotation.y = motion.current.rotation
      group.current.position.set(x, y, z)
      group.current.scale.setScalar(scale)
    }

    if (shadow.current) {
      shadow.current.position.set(x, y - scale * 0.78, z)
      shadow.current.scale.set(1.85 * scale, 0.34 * scale, 1)
      const shadowBase = mobile ? 0.12 : 0.8
      const onDark = 1 - smoothstep(progress / 0.6)
      shadowMaterial.opacity = shadowBase * onDark * (1 - morph) + shadowBase * morph
    }

    const dpr = state.gl.getPixelRatio()
    const resolution = state.gl.domElement
    for (const material of [pointMaterial, lineMaterial]) {
      material.uniforms.uCover.value = screenCover(phase1Ref.current)
      material.uniforms.uReturn.value = screenCover(phase2Ref.current)
      ;(material.uniforms.uResolution.value as THREE.Vector2).set(resolution.width, resolution.height)
      material.uniforms.uDpr.value = dpr
    }
    pointMaterial.uniforms.uOpacity.value = opacity
    lineMaterial.uniforms.uOpacity.value = opacity * 0.92
    pointMaterial.uniforms.uSize.value = mobile ? 14 : 17.5
  })

  return (
    <>
      <mesh ref={shadow} material={shadowMaterial} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.35, 1.35]} />
      </mesh>
      <group ref={group}>
        <lineSegments geometry={lineGeometry} material={lineMaterial} />
        <points geometry={pointGeometry} material={pointMaterial} />
      </group>
    </>
  )
}

export function SphereScene({ phase1, phase2 }: { phase1: MotionValue<number>; phase2: MotionValue<number> }) {
  const phase1Ref = useRef(0)
  const phase2Ref = useRef(0)
  const mobileRef = useRef(false)

  useMotionValueEvent(phase1, 'change', (value) => {
    phase1Ref.current = value
  })
  useMotionValueEvent(phase2, 'change', (value) => {
    phase2Ref.current = value
  })

  useEffect(() => {
    phase1Ref.current = phase1.get()
    phase2Ref.current = phase2.get()
    const query = window.matchMedia('(max-width: 800px)')
    const apply = () => {
      mobileRef.current = query.matches
    }
    apply()
    query.addEventListener('change', apply)
    return () => query.removeEventListener('change', apply)
  }, [phase1, phase2])

  return (
    <div className="sphere-layer">
      <Canvas
        camera={{ position: [0, 0, 5.7], fov: 30 }}
        dpr={[1, 1.75]}
        gl={{ alpha: true, antialias: true, toneMapping: THREE.NoToneMapping }}
        onCreated={({ gl }) => {
          gl.setClearColor(0x000000, 0)
        }}
      >
        <Network phase1Ref={phase1Ref} phase2Ref={phase2Ref} mobileRef={mobileRef} />
      </Canvas>
    </div>
  )
}
