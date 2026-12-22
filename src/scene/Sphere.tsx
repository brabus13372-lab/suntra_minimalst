import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { screenCover } from '../cover'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useMotionValueEvent, type MotionValue } from 'framer-motion'
import * as THREE from 'three'

const LIGHT_MIX_GLSL = /* glsl */ `
float lightMix() {
  float blackEdge = uCover * uResolution.y;
  float whiteEdge = uReturn * uResolution.y;
  float onHero = smoothstep(blackEdge - 1.5, blackEdge + 1.5, gl_FragCoord.y);
  float onThird = 1.0 - smoothstep(whiteEdge - 1.5, whiteEdge + 1.5, gl_FragCoord.y);
  return max(onHero, onThird);
}
`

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

const PULSE_VERTEX = /* glsl */ `
attribute float aPulseAlpha;
uniform float uSize;
uniform float uDpr;
varying float vFront;
varying float vPulseAlpha;

void main() {
  vec4 worldCenter = modelMatrix * vec4(position, 1.0);
  vec3 sphereCenter = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec3 radial = normalize(worldCenter.xyz - sphereCenter);
  vec3 viewDir = normalize(cameraPosition - worldCenter.xyz);
  vFront = clamp(dot(radial, viewDir), 0.0, 1.0);
  vPulseAlpha = aPulseAlpha;

  vec4 mv = viewMatrix * worldCenter;
  gl_Position = projectionMatrix * mv;
  gl_PointSize = max(3.0, uSize * uDpr * projectionMatrix[1][1] / max(0.2, -mv.z));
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
${LIGHT_MIX_GLSL}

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

const PULSE_FRAGMENT = /* glsl */ `
uniform float uCover;
uniform float uReturn;
uniform vec2 uResolution;
uniform float uOpacity;
varying float vFront;
varying float vPulseAlpha;
${LIGHT_MIX_GLSL}

void main() {
  vec2 uv = gl_PointCoord - vec2(0.5);
  float dist = length(uv);
  float core = smoothstep(0.32, 0.05, dist);
  float halo = smoothstep(0.5, 0.14, dist) * 0.45;
  float shape = clamp(core + halo, 0.0, 1.0);
  if (shape < 0.02) discard;

  float onLight = lightMix();
  float front = smoothstep(0.0, 0.78, vFront);
  vec3 ink = mix(vec3(1.0), vec3(0.0), onLight);
  float alpha = uOpacity * vPulseAlpha * mix(0.28, 1.0, front) * shape;
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(ink, alpha);
}
`

const LINE_FRAGMENT = /* glsl */ `
uniform float uCover;
uniform float uReturn;
uniform vec2 uResolution;
uniform float uOpacity;
varying float vFront;
${LIGHT_MIX_GLSL}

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

type NetworkEdge = {
  a: THREE.Vector3
  b: THREE.Vector3
}

type PulseState = {
  edgeIndex: number
  t: number
  speed: number
  reverse: boolean
}

const PULSE_COUNT = 34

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
  const edges: NetworkEdge[] = []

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
      edges.push({ a: points[a], b: points[b] })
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

  const pulsePositions = new Float32Array(PULSE_COUNT * 3)
  const pulseAlphas = new Float32Array(PULSE_COUNT)
  const pulseGeometry = new THREE.BufferGeometry()
  pulseGeometry.setAttribute('position', new THREE.BufferAttribute(pulsePositions, 3))
  pulseGeometry.setAttribute('aPulseAlpha', new THREE.BufferAttribute(pulseAlphas, 1))

  const pulses: PulseState[] = Array.from({ length: PULSE_COUNT }, (_, idx) => ({
    edgeIndex: (idx * 17) % edges.length,
    t: (idx * 0.29) % 1,
    speed: 0.42 + (idx % 7) * 0.08,
    reverse: idx % 2 === 1,
  }))

  return { pointGeometry, lineGeometry, pulseGeometry, edges, pulses }
}

function makeMaterial(kind: 'points' | 'lines' | 'pulses') {
  const vertexShader = kind === 'points' ? POINT_VERTEX : kind === 'pulses' ? PULSE_VERTEX : LINE_VERTEX
  const fragmentShader = kind === 'points' ? POINT_FRAGMENT : kind === 'pulses' ? PULSE_FRAGMENT : LINE_FRAGMENT

  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      uCover: { value: 0 },
      uReturn: { value: 0 },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uOpacity: { value: 1 },
      uSize: { value: kind === 'pulses' ? 28 : 16 },
      uDpr: { value: 1 },
    },
    vertexShader,
    fragmentShader,
  })
}

function Network({
  phase1,
  phase2,
  phase1Ref,
  phase2Ref,
  mobileRef,
  pointerRef,
  portalHovered,
  portalHoveredRef,
  portalDiveRef,
  reducedMotion,
  reducedMotionRef,
}: {
  phase1: MotionValue<number>
  phase2: MotionValue<number>
  phase1Ref: { current: number }
  phase2Ref: { current: number }
  mobileRef: { current: boolean }
  pointerRef: { current: { x: number; y: number } }
  portalHovered: boolean
  portalHoveredRef: { current: boolean }
  portalDiveRef: { current: boolean }
  reducedMotion: boolean
  reducedMotionRef: { current: boolean }
}) {
  const invalidate = useThree((state) => state.invalidate)
  const group = useRef<THREE.Group>(null)
  const shadow = useRef<THREE.Mesh>(null)
  const pulsesZeroedRef = useRef(false)
  const motionState = useRef({
    progress: phase1Ref.current,
    morph: phase2Ref.current,
    rotation: 0.55,
    tiltX: 0,
    tiltY: 0,
    boost: portalHoveredRef.current ? 1 : 0,
    dive: 0,
  })

  useMotionValueEvent(phase1, 'change', () => {
    if (reducedMotionRef.current) invalidate()
  })
  useMotionValueEvent(phase2, 'change', () => {
    if (reducedMotionRef.current) invalidate()
  })

  useEffect(() => {
    if (reducedMotion) {
      invalidate()
    }
  }, [reducedMotion, portalHovered, invalidate])

  const {
    pointGeometry,
    lineGeometry,
    pulseGeometry,
    edges,
    pulses,
    pointMaterial,
    lineMaterial,
    pulseMaterial,
    shadowMaterial,
  } = useMemo(() => {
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
      pulseGeometry: network.pulseGeometry,
      edges: network.edges,
      pulses: network.pulses,
      pointMaterial: makeMaterial('points'),
      lineMaterial: makeMaterial('lines'),
      pulseMaterial: makeMaterial('pulses'),
      shadowMaterial: shadowMat,
    }
  }, [])

  useEffect(() => {
    return () => {
      pointGeometry.dispose()
      lineGeometry.dispose()
      pulseGeometry.dispose()
      pointMaterial.dispose()
      lineMaterial.dispose()
      pulseMaterial.dispose()
      shadowMaterial.map?.dispose()
      shadowMaterial.dispose()
    }
  }, [lineGeometry, lineMaterial, pointGeometry, pointMaterial, pulseGeometry, pulseMaterial, shadowMaterial])

  useFrame((state, delta) => {
    if (document.hidden) return
    const clampedDelta = Math.min(delta, 0.05)
    const reduced = reducedMotionRef.current
    const hoveredTarget = portalHoveredRef.current ? 1 : 0
    const isDiving = portalDiveRef.current

    if (reduced) {
      motionState.current.progress = phase1Ref.current
      motionState.current.morph = phase2Ref.current
      motionState.current.boost = hoveredTarget
      motionState.current.dive = 0
      motionState.current.tiltX = 0
      motionState.current.tiltY = 0
    } else {
      motionState.current.progress = THREE.MathUtils.damp(motionState.current.progress, phase1Ref.current, 8, clampedDelta)
      motionState.current.morph = THREE.MathUtils.damp(motionState.current.morph, phase2Ref.current, 4.5, clampedDelta)
      motionState.current.boost = THREE.MathUtils.damp(motionState.current.boost, hoveredTarget, 5.2, clampedDelta)

      if (isDiving) {
        motionState.current.dive = Math.min(1, motionState.current.dive + clampedDelta / 0.68)
      } else if (motionState.current.dive > 0) {
        motionState.current.dive = THREE.MathUtils.damp(motionState.current.dive, 0, 6, clampedDelta)
      }

      const diveVal = motionState.current.dive
      const rotSpeed = 0.16 + motionState.current.boost * 0.34 + diveVal * diveVal * 2.4
      motionState.current.rotation += clampedDelta * rotSpeed
      const pointerDamp = isDiving ? 0 : 1
      motionState.current.tiltX = THREE.MathUtils.damp(
        motionState.current.tiltX,
        pointerRef.current.y * 0.13 * pointerDamp,
        4.5,
        clampedDelta,
      )
      motionState.current.tiltY = THREE.MathUtils.damp(
        motionState.current.tiltY,
        pointerRef.current.x * 0.2 * pointerDamp,
        4.5,
        clampedDelta,
      )
    }

    const progress = motionState.current.progress
    const morph = motionState.current.morph
    const boost = motionState.current.boost
    const dive = motionState.current.dive
    const diveEase = Math.pow(dive, 2.15)
    const move = smoothstep(Math.max(0, (progress - 0.38) / 0.62))
    const fade = smoothstep(Math.max(0, (progress - 0.42) / 0.58))
    const mobile = mobileRef.current

    const homeX = mobile ? 0 : 1.48
    const homeY = mobile ? 0.92 : 0.28
    const homeZ = mobile ? -0.25 : 0.15
    const homeScale = mobile ? 0.76 : 1.52

    // Screen 2: centered prominent sphere with subtle hover pull & dramatic dive through camera
    const screen2ZBase = mobile ? -0.68 : -0.52
    const screen2ScaleBase = mobile ? 1.38 : 2.12
    const portalPullZ = boost * 0.42 * (1 - morph) * move
    const portalPullScale = boost * 0.14 * (1 - morph) * move

    const baseX = THREE.MathUtils.lerp(
      mobile ? THREE.MathUtils.lerp(0, 0, move) : THREE.MathUtils.lerp(1.48, 0, move),
      homeX,
      morph,
    )
    const baseY = THREE.MathUtils.lerp(
      mobile ? THREE.MathUtils.lerp(0.92, 0, move) : THREE.MathUtils.lerp(0.28, 0, move),
      homeY,
      morph,
    )
    const baseZ =
      THREE.MathUtils.lerp(
        mobile ? THREE.MathUtils.lerp(-0.25, screen2ZBase, move) : THREE.MathUtils.lerp(0.15, screen2ZBase, move),
        homeZ,
        morph,
      ) + portalPullZ
    const baseScale =
      THREE.MathUtils.lerp(
        mobile
          ? THREE.MathUtils.lerp(0.76, screen2ScaleBase, move)
          : THREE.MathUtils.lerp(1.52, screen2ScaleBase, move),
        homeScale,
        morph,
      ) + portalPullScale

    const x = THREE.MathUtils.lerp(baseX, 0, diveEase)
    const y = THREE.MathUtils.lerp(baseY, 0, diveEase)
    const z = THREE.MathUtils.lerp(baseZ, 5.25, diveEase)
    const scale = THREE.MathUtils.lerp(baseScale, mobile ? 4.4 : 5.9, diveEase)

    const portalOpacity = mobile ? 0.65 + boost * 0.25 : 0.72 + boost * 0.24
    const settled = mobile ? THREE.MathUtils.lerp(0.56, portalOpacity, fade) : THREE.MathUtils.lerp(1, portalOpacity, fade)
    const diveFade = dive > 0.72 ? 1 - smoothstep((dive - 0.72) / 0.28) : 1
    const opacity = (mobile ? THREE.MathUtils.lerp(settled, 0.35, morph) : THREE.MathUtils.lerp(settled, 1, morph)) * diveFade

    if (group.current) {
      group.current.rotation.x = 0.32 + motionState.current.tiltX
      group.current.rotation.y = motionState.current.rotation + motionState.current.tiltY
      group.current.position.set(x, y, z)
      group.current.scale.setScalar(scale)
    }

    if (shadow.current) {
      shadow.current.position.set(x, y - scale * 0.78, z)
      shadow.current.scale.set(1.85 * scale, 0.34 * scale, 1)
      const shadowBase = mobile ? 0.12 : 0.8
      const onDark = 1 - smoothstep(progress / 0.6)
      shadowMaterial.opacity = (shadowBase * onDark * (1 - morph) + shadowBase * morph) * (1 - dive)
    }

    // Update travelling signal pulses along edges
    if (reduced) {
      if (!pulsesZeroedRef.current) {
        const alphaAttr = pulseGeometry.getAttribute('aPulseAlpha') as THREE.BufferAttribute
        for (let i = 0; i < pulses.length; i += 1) {
          alphaAttr.setX(i, 0)
        }
        alphaAttr.needsUpdate = true
        pulsesZeroedRef.current = true
      }
    } else {
      pulsesZeroedRef.current = false
      const posAttr = pulseGeometry.getAttribute('position') as THREE.BufferAttribute
      const alphaAttr = pulseGeometry.getAttribute('aPulseAlpha') as THREE.BufferAttribute
      const pulseSpeedMult = 1 + boost * 1.15 + dive * 2.8

      for (let i = 0; i < pulses.length; i += 1) {
        const p = pulses[i]
        p.t += clampedDelta * p.speed * pulseSpeedMult
        if (p.t >= 1) {
          p.t -= 1
          p.edgeIndex = (p.edgeIndex + 13 + ((i * 7) % 19)) % edges.length
          p.reverse = !p.reverse
        }

        const edge = edges[p.edgeIndex]
        const u = p.reverse ? 1 - p.t : p.t
        const px = THREE.MathUtils.lerp(edge.a.x, edge.b.x, u)
        const py = THREE.MathUtils.lerp(edge.a.y, edge.b.y, u)
        const pz = THREE.MathUtils.lerp(edge.a.z, edge.b.z, u)

        posAttr.setXYZ(i, px, py, pz)
        alphaAttr.setX(i, Math.sin(p.t * Math.PI))
      }
      posAttr.needsUpdate = true
      alphaAttr.needsUpdate = true
    }

    const dpr = state.gl.getPixelRatio()
    const resolution = state.gl.domElement
    for (const material of [pointMaterial, lineMaterial, pulseMaterial]) {
      material.uniforms.uCover.value = screenCover(phase1Ref.current)
      material.uniforms.uReturn.value = screenCover(phase2Ref.current)
      ;(material.uniforms.uResolution.value as THREE.Vector2).set(resolution.width, resolution.height)
      material.uniforms.uDpr.value = dpr
    }

    pointMaterial.uniforms.uOpacity.value = opacity
    lineMaterial.uniforms.uOpacity.value = opacity * 0.9
    pulseMaterial.uniforms.uOpacity.value = Math.min(1, opacity * (1.2 + boost * 0.65 + dive * 0.5))
    pointMaterial.uniforms.uSize.value = (mobile ? 14 : 17.5) * (1 + boost * 0.08)
    pulseMaterial.uniforms.uSize.value = (mobile ? 24 : 32) * (1 + boost * 0.25 + dive * 0.35)
  })

  return (
    <>
      <mesh ref={shadow} material={shadowMaterial} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.35, 1.35]} />
      </mesh>
      <group ref={group}>
        <lineSegments geometry={lineGeometry} material={lineMaterial} />
        <points geometry={pointGeometry} material={pointMaterial} />
        <points geometry={pulseGeometry} material={pulseMaterial} />
      </group>
    </>
  )
}

export function SphereScene({
  phase1,
  phase2,
  portalHovered = false,
  portalDive = false,
}: {
  phase1: MotionValue<number>
  phase2: MotionValue<number>
  portalHovered?: boolean
  portalDive?: boolean
}) {
  const [reducedMotion, setReducedMotion] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const [contextLost, setContextLost] = useState(false)

  const phase1Ref = useRef(phase1.get())
  const phase2Ref = useRef(phase2.get())
  const mobileRef = useRef(false)
  const pointerRef = useRef({ x: 0, y: 0 })
  const portalHoveredRef = useRef(portalHovered)
  const portalDiveRef = useRef(portalDive)
  const reducedMotionRef = useRef(reducedMotion)
  const contextCleanupRef = useRef<(() => void) | null>(null)

  portalHoveredRef.current = portalHovered
  portalDiveRef.current = portalDive
  reducedMotionRef.current = reducedMotion

  useMotionValueEvent(phase1, 'change', (value) => {
    phase1Ref.current = value
  })
  useMotionValueEvent(phase2, 'change', (value) => {
    phase2Ref.current = value
  })

  useEffect(() => {
    return () => {
      contextCleanupRef.current?.()
      contextCleanupRef.current = null
    }
  }, [])

  useEffect(() => {
    phase1Ref.current = phase1.get()
    phase2Ref.current = phase2.get()

    const mobileQuery = window.matchMedia('(max-width: 860px), (max-height: 620px)')
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const apply = () => {
      mobileRef.current = mobileQuery.matches
      reducedMotionRef.current = motionQuery.matches
      setReducedMotion(motionQuery.matches)
    }
    apply()

    const onPointerMove = (event: PointerEvent) => {
      if (mobileRef.current || reducedMotionRef.current) return
      const nx = (event.clientX / (window.innerWidth || 1)) * 2 - 1
      const ny = (event.clientY / (window.innerHeight || 1)) * 2 - 1
      pointerRef.current.x = THREE.MathUtils.clamp(nx, -1, 1)
      pointerRef.current.y = THREE.MathUtils.clamp(ny, -1, 1)
    }

    const onPointerLeave = () => {
      pointerRef.current.x = 0
      pointerRef.current.y = 0
    }

    mobileQuery.addEventListener('change', apply)
    motionQuery.addEventListener('change', apply)
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerleave', onPointerLeave)

    return () => {
      mobileQuery.removeEventListener('change', apply)
      motionQuery.removeEventListener('change', apply)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerleave', onPointerLeave)
    }
  }, [phase1, phase2])

  return (
    <div
      className="sphere-layer"
      aria-hidden="true"
      style={contextLost ? { opacity: 0, visibility: 'hidden' } : undefined}
    >
      <Canvas
        frameloop={reducedMotion ? 'demand' : 'always'}
        camera={{ position: [0, 0, 5.7], fov: 30 }}
        dpr={[1, 1.75]}
        gl={{ alpha: true, antialias: true, toneMapping: THREE.NoToneMapping }}
        onCreated={({ gl, invalidate }) => {
          gl.setClearColor(0x000000, 0)
          contextCleanupRef.current?.()
          const canvas = gl.domElement
          const handleContextLost = (event: Event) => {
            event.preventDefault()
            setContextLost(true)
          }
          const handleContextRestored = () => {
            setContextLost(false)
            invalidate()
          }
          canvas.addEventListener('webglcontextlost', handleContextLost, false)
          canvas.addEventListener('webglcontextrestored', handleContextRestored, false)
          contextCleanupRef.current = () => {
            canvas.removeEventListener('webglcontextlost', handleContextLost, false)
            canvas.removeEventListener('webglcontextrestored', handleContextRestored, false)
          }
        }}
      >
        <Network
          phase1={phase1}
          phase2={phase2}
          phase1Ref={phase1Ref}
          phase2Ref={phase2Ref}
          mobileRef={mobileRef}
          pointerRef={pointerRef}
          portalHovered={portalHovered}
          portalHoveredRef={portalHoveredRef}
          portalDiveRef={portalDiveRef}
          reducedMotion={reducedMotion}
          reducedMotionRef={reducedMotionRef}
        />
      </Canvas>
    </div>
  )
}
