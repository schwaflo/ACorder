export function visualize(canvas, signal) {
  const ctx = canvas.getContext('2d')
  let t = 0,
    last = 0,
    amplitude = 0.8
  const resize = new ResizeObserver(() => {
    const dpr = Math.min(devicePixelRatio, 2)
    canvas.width = canvas.clientWidth * dpr
    canvas.height = canvas.clientHeight * dpr
    ctx.scale(dpr, dpr)
    draw()
  })
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  function draw() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    const { active, hz, level } = signal()
    const { sin, cos, exp } = Math
    amplitude += ((active ? Math.min(1.05, 0.14 + level * 5) : 0.88) - amplitude) * 0.15
    ctx.clearRect(0, 0, w, h)
    ctx.fillStyle = '#a8a0d21a'
    for (let i = 0; i < w; i += 16)
      for (let j = (h / 2) % 16; j < h; j += 16) ctx.fillRect(i, j, 1.3, 1.3)
    const grad = ctx.createLinearGradient(0, 0, w, 0)
    ;['#5748ff22', '#8160ff', '#b38bff', '#e1b5ff', '#b581ff', '#6ea2ff', '#6095ff28'].forEach(
      (c, i) => grad.addColorStop(i / 6, c),
    )
    ctx.strokeStyle = grad
    const speed = hz ? Math.log2(hz / 220) * 1.5 : 0
    for (let line = 0; line <= 50; line++) {
      const u = line / 50
      ctx.globalAlpha = 0.15 + 0.6 * u ** 9
      ctx.lineWidth = 0.85 + u ** 8 * 0.45
      ctx.beginPath()
      for (let i = 0; i <= w + 2; i += 2) {
        const x = i / w
        const env = exp(-(((x - 0.5) * 3.95) ** 2))
        const shape =
          sin(x * (18 + speed) - 2.4 + t + u * 3.1) +
          0.42 * sin(x * 31 + 1.6 - t * 1.1 + u * 4.8) +
          0.46 * sin(x * 10 + 2 + t * 0.9 - u * 1.8)
        const y = h / 2 + amplitude * h * (0.25 * env + 0.022) * shape * (0.55 + 0.45 * u)
        ctx.lineTo(i, y)
      }
      ctx.stroke()
    }
    ctx.globalAlpha = 1
  }
  function frame(now) {
    if (now - last > 32 && !motion.matches) {
      t += signal().active ? 0.065 : 0.009
      draw()
      last = now
    }
    requestAnimationFrame(frame)
  }
  resize.observe(canvas)
  requestAnimationFrame(frame)
}
