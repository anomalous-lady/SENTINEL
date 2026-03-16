import { useEffect, useRef } from 'react'

export default function SpaceBackground() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    let raf: number

    const resize = () => { canvas.width = window.innerWidth; canvas.height = window.innerHeight }
    resize()
    window.addEventListener('resize', resize)

    const stars = Array.from({ length: 260 }, () => ({
      x: Math.random(), y: Math.random(),
      r: Math.random() * 1.3 + 0.2,
      op: Math.random() * 0.5 + 0.15,
      tw: Math.random() * Math.PI * 2,
      sp: Math.random() * 0.016 + 0.004,
    }))

    const sats = [
      { x: 0.08, y: 0.07, vx: 0.00027, vy: 0.00007, trail: [] as number[][], col: '#00e5ff' },
      { x: 0.78, y: 0.91, vx: -0.00021, vy: -0.00006, trail: [] as number[][], col: '#00bfa5' },
      { x: 0.52, y: 0.04, vx: 0.00017, vy: 0.00010, trail: [] as number[][], col: '#b0bec5' },
    ]

    const planets = [
      { orbit: 30, r: 3,   col: '#4fc3f7', spd: 0.022, ang: 0 },
      { orbit: 48, r: 5,   col: '#00e5ff', spd: 0.014, ang: 2.1 },
      { orbit: 65, r: 3.5, col: '#00bfa5', spd: 0.009, ang: 1.2 },
      { orbit: 82, r: 4,   col: '#ff6f00', spd: 0.005, ang: 3.4 },
    ]
    const asteroids = Array.from({ length: 10 }, (_, i) => ({
      orbit: 95 + Math.random() * 14, ang: (i / 10) * Math.PI * 2,
      r: 1 + Math.random(), spd: 0.002 + Math.random() * 0.002,
    }))

    let t = 0
    function draw() {
      const W = canvas.width, H = canvas.height
      ctx.clearRect(0, 0, W, H)
      t++

      // Stars
      stars.forEach(s => {
        s.tw += s.sp
        ctx.beginPath()
        ctx.arc(s.x * W, s.y * H, s.r, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(200,218,255,${s.op * (0.6 + 0.4 * Math.sin(s.tw))})`
        ctx.fill()
      })

      // Solar system top-right
      const sx = W - 155, sy = 105

      // Sun glow
      const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, 38)
      sg.addColorStop(0, 'rgba(255,210,60,0.22)'); sg.addColorStop(1, 'transparent')
      ctx.beginPath(); ctx.arc(sx, sy, 38, 0, Math.PI * 2); ctx.fillStyle = sg; ctx.fill()

      // Sun
      const sun = ctx.createRadialGradient(sx - 2, sy - 2, 0, sx, sy, 13)
      sun.addColorStop(0, '#fffde7'); sun.addColorStop(1, '#ff8f00')
      ctx.beginPath(); ctx.arc(sx, sy, 13, 0, Math.PI * 2); ctx.fillStyle = sun; ctx.fill()

      planets.forEach(p => {
        p.ang += p.spd
        const px = sx + Math.cos(p.ang) * p.orbit, py = sy + Math.sin(p.ang) * p.orbit
        ctx.beginPath(); ctx.arc(sx, sy, p.orbit, 0, Math.PI * 2)
        ctx.strokeStyle = 'rgba(180,180,180,0.07)'; ctx.lineWidth = 0.7; ctx.stroke()
        if (p.orbit === 48 || p.orbit === 65) {
          const pulse = (Math.sin(t * 0.03 + p.orbit) + 1) / 2
          ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(sx, sy)
          ctx.strokeStyle = `rgba(0,229,255,${pulse * 0.22})`; ctx.lineWidth = 0.7
          ctx.setLineDash([3, 5]); ctx.stroke(); ctx.setLineDash([])
        }
        const pg = ctx.createRadialGradient(px - 1, py - 1, 0, px, py, p.r)
        pg.addColorStop(0, '#fff'); pg.addColorStop(1, p.col)
        ctx.beginPath(); ctx.arc(px, py, p.r, 0, Math.PI * 2)
        ctx.shadowBlur = 7; ctx.shadowColor = p.col; ctx.fillStyle = pg; ctx.fill(); ctx.shadowBlur = 0
      })

      asteroids.forEach(a => {
        a.ang += a.spd
        const ax = sx + Math.cos(a.ang) * a.orbit, ay = sy + Math.sin(a.ang) * a.orbit
        ctx.beginPath(); ctx.arc(ax, ay, a.r, 0, Math.PI * 2)
        ctx.fillStyle = 'rgba(155,155,135,0.42)'; ctx.fill()
      })

      // Satellites with trails
      sats.forEach(sat => {
        sat.x += sat.vx; sat.y += sat.vy
        if (sat.x < 0) sat.x = 1; if (sat.x > 1) sat.x = 0
        if (sat.y < 0) sat.y = 1; if (sat.y > 1) sat.y = 0
        const px = sat.x * W, py = sat.y * H
        sat.trail.push([px, py])
        if (sat.trail.length > 32) sat.trail.shift()

        for (let i = 1; i < sat.trail.length; i++) {
          const a = (i / sat.trail.length) * 0.32
          ctx.beginPath()
          ctx.moveTo(sat.trail[i - 1][0], sat.trail[i - 1][1])
          ctx.lineTo(sat.trail[i][0], sat.trail[i][1])
          const r = sat.col === '#00e5ff' ? `0,229,255` : sat.col === '#00bfa5' ? `0,191,165` : `176,190,197`
          ctx.strokeStyle = `rgba(${r},${a})`; ctx.lineWidth = 1.4; ctx.stroke()
        }

        ctx.save(); ctx.translate(px, py); ctx.rotate(Math.atan2(sat.vy, sat.vx))
        ctx.fillStyle = sat.col; ctx.fillRect(-4, -1.5, 8, 3)
        ctx.fillStyle = 'rgba(90,140,220,0.8)'; ctx.fillRect(-7, -4, 3, 8); ctx.fillRect(4, -4, 3, 8)
        ctx.strokeStyle = sat.col; ctx.lineWidth = 0.7
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -8); ctx.stroke()
        ctx.restore()

        const pa = (Math.sin(t * 0.048) + 1) / 2
        ctx.beginPath(); ctx.arc(px, py, 6 + pa * 9, 0, Math.PI * 2)
        const rc = sat.col === '#00e5ff' ? `0,229,255` : sat.col === '#00bfa5' ? `0,191,165` : `176,190,197`
        ctx.strokeStyle = `rgba(${rc},${pa * 0.28})`; ctx.lineWidth = 1; ctx.stroke()
      })

      raf = requestAnimationFrame(draw)
    }
    draw()
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize) }
  }, [])

  return <canvas ref={ref} className="fixed inset-0 z-0 pointer-events-none" />
}
