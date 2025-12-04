"use client"

import { motion, type MotionValue } from "framer-motion"
import Image from "next/image"

interface LampProps {
  x: MotionValue<number>
  y: MotionValue<number>
  rotation: MotionValue<number>
  anchor: { x: number; y: number }
  onPointerDown: (e: React.PointerEvent) => void
}

export function Lamp({ x, y, rotation, anchor, onPointerDown }: LampProps) {
  return (
    <>
      {/* String/cord SVG line connecting anchor to lamp */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none z-10" style={{ overflow: "visible" }}>
        <motion.line
          x1={anchor.x}
          y1={anchor.y}
          x2={x}
          y2={y}
          stroke="#141414"
          strokeWidth={4}
          strokeLinecap="round"
        />
      </svg>

      {/* Draggable lamp */}
      <motion.div
        className="absolute z-20 cursor-grab active:cursor-grabbing"
        style={{
          x,
          y,
          rotate: rotation,
          width: 120,
          height: 150,
          originX: "50%",
          originY: "0%",
          translateX: "-50%",
          translateY: "-15px",
        }}
        onPointerDown={onPointerDown}
      >
        {/* Lamp image */}
        <Image
          src="/lumi2.png"
          alt="Hanging lamp"
          fill
          sizes="120px"
          className="absolute top-[-38px] inset-0 object-contain pointer-events-none z-10"
        />

        {/* Pull cord hotspot */}
        <div
          className="absolute bottom-[-60px] left-1/2 -translate-x-1/2 w-20 h-24 cursor-pointer z-20"
        />
      </motion.div>
    </>
  )
}
