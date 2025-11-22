"use client"

import { useState, useRef } from "react"
import { motion, useMotionValue } from "framer-motion"
import { BackgroundEffects } from "./background"
import { useGravityEffect } from "./hooks/use-gravity-effect"
import { useInitPositions } from "./hooks/use-init-positions"
import { Lamp } from "./lamp"
import { RealisticSwitch } from "./realistic-switch"

export function AnimatedSpotlight() {
  const containerRef = useRef<HTMLDivElement>(null)
  const isDraggingRef = useRef(false)
  const [isLightOn, setIsLightOn] = useState(true)

  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const rotation = useMotionValue(0)

  const { isPositioned, anchor, restPosition } = useInitPositions(containerRef, x, y)
  useGravityEffect({ anchor, restPosition, x, y, rotation, isDraggingRef })

  const handlePointerDown = (e: React.PointerEvent) => {
    isDraggingRef.current = true
    const target = e.target as HTMLElement
    target.setPointerCapture(e.pointerId)

    const handlePointerMove = (moveEvent: PointerEvent) => {
      if (isDraggingRef.current && containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect()
        x.set(moveEvent.clientX - rect.left)
        y.set(moveEvent.clientY - rect.top)
      }
    }

    const handlePointerUp = () => {
      isDraggingRef.current = false
      window.removeEventListener("pointermove", handlePointerMove)
      window.removeEventListener("pointerup", handlePointerUp)
    }

    window.addEventListener("pointermove", handlePointerMove)
    window.addEventListener("pointerup", handlePointerUp)
  }

  const handleToggle = () => {
    setIsLightOn((prev) => !prev)
  }

  return (
    <div
      ref={containerRef}
      className="w-full h-full relative overflow-hidden font-sans touch-none rounded-[2.5rem]"
      style={{ background: "radial-gradient(circle, #1E293B 0%, #0F172A 100%)" }}
    >
      {/* Dark overlay that fades with light state */}
      <motion.div
        className="absolute inset-0 z-30 pointer-events-none rounded-[2.5rem]"
        style={{ backgroundColor: '#020617' }}
        animate={{ opacity: isLightOn ? 0 : 0.85 }}
        transition={{ duration: 0.5 }}
      />

      {/* Realistic switch in top-left */}
      <div className="absolute top-8 left-8 z-50">
        <RealisticSwitch
          isOn={isLightOn}
          onToggle={handleToggle}
          orientation="vertical"
          ariaLabel="Toggle spotlight effect"
        />
      </div>

      {/* Background light rays effect */}
      <div className="absolute inset-0 z-0">
        <BackgroundEffects
          dynamicOrigin={{ x, y }}
          isLightOn={isLightOn}
        />
      </div>

      {/* Draggable lamp */}
      {isPositioned && (
        <Lamp
          x={x}
          y={y}
          rotation={rotation}
          anchor={anchor}
          onPointerDown={handlePointerDown}
        />
      )}

      {/* Decorative text */}
      <div className="absolute bottom-8 left-8 right-8 z-40 text-white/80">
        <h2 className="text-2xl font-serif font-semibold mb-2">One Vault for Every Secret</h2>
        <p className="text-sm text-white/60">Drag the lamp to explore • Toggle the switch to control the light</p>
      </div>
    </div>
  )
}
