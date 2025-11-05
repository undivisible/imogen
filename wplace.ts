// Minimal WPlace integration scaffolding: detect canvas and simulate clicks.

export type GridInfo = {
  canvas: HTMLCanvasElement
  rect: DOMRect
}

export function detectGrid(): GridInfo | null {
  const canvases = Array.from(document.querySelectorAll("canvas")) as HTMLCanvasElement[]
  if (canvases.length === 0) return null
  // Heuristic: choose the largest canvas in pixels
  const withArea = canvases.map((c) => ({ c, r: c.getBoundingClientRect(), area: c.width * c.height }))
  withArea.sort((a, b) => b.area - a.area)
  const top = withArea[0]
  return { canvas: top.c, rect: top.c.getBoundingClientRect() }
}

export function screenToCanvasPoint(info: GridInfo, sx: number, sy: number) {
  // Map screen (client) coords to canvas client coords
  const x = sx - info.rect.left
  const y = sy - info.rect.top
  return { x, y }
}

export function simulateClickOnCanvas(info: GridInfo, cx: number, cy: number) {
  const { canvas, rect } = info
  const clientX = rect.left + cx
  const clientY = rect.top + cy

  const init = {
    bubbles: true,
    cancelable: true,
    view: window,
    clientX,
    clientY,
    screenX: window.screenX + clientX,
    screenY: window.screenY + clientY,
    button: 0
  }
  // Pointer events first
  canvas.dispatchEvent(new PointerEvent("pointerdown", init as PointerEventInit))
  canvas.dispatchEvent(new MouseEvent("mousedown", init))
  canvas.dispatchEvent(new PointerEvent("pointerup", init as PointerEventInit))
  canvas.dispatchEvent(new MouseEvent("mouseup", init))
  canvas.dispatchEvent(new MouseEvent("click", init))
}

export async function placeSelectionCenter(box: { x: number; y: number; w: number; h: number }) {
  const info = detectGrid()
  if (!info) return { ok: false, reason: "no-canvas" }
  const centerScreenX = box.x + box.w / 2
  const centerScreenY = box.y + box.h / 2
  const { x: cx, y: cy } = screenToCanvasPoint(info, centerScreenX, centerScreenY)
  simulateClickOnCanvas(info, cx, cy)
  return { ok: true }
}
