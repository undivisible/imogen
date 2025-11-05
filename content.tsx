import React, { useEffect, useMemo, useRef, useState } from "react"
import type { PlasmoCSConfig } from "plasmo"
import "~style.css"
import cssText from "data-text:~style.css"
import { placeSelectionCenter } from "./wplace"

export const config: PlasmoCSConfig = {
	matches: ["https://wplace.live/*"],
	all_frames: true
}

// Ensure Tailwind styles apply inside Plasmo CSUI Shadow DOM
export const getStyle = () => {
	const style = document.createElement("style")
	style.textContent = cssText
	return style
}

type Mode = "root-select" | "init" | "text" | "image" | "placing" | "hidden"

type RootRect = {
	x: number
	y: number
	width: number
	height: number
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))

export default function ContentOverlay() {
	const [enabled, setEnabled] = useState<boolean>(true)
	const [mode, setMode] = useState<Mode>("root-select")
	const [rootRect, setRootRect] = useState<RootRect | null>(null)
	const [hoverRect, setHoverRect] = useState<RootRect | null>(null)

	// Text state
	const [text, setText] = useState("")
	const [textSize, setTextSize] = useState<1 | 2 | 3>(1)
	const [invert, setInvert] = useState(false)
	const [fill, setFill] = useState("#FF9EE7")

	// Image state
	const [imgSrc, setImgSrc] = useState<string | null>(null)
	const [box, setBox] = useState({ x: 0, y: 0, w: 320, h: 160 })
	const dragRef = useRef<{ dx: number; dy: number; mode: "move" | "se" | null }>({ dx: 0, dy: 0, mode: null })

		// Init from storage and listen for changes (popup toggle)
		useEffect(() => {
			try {
				chrome.storage?.sync?.get(["imogenEnabled"], (res) => {
					if (typeof res?.imogenEnabled === "boolean") {
						setEnabled(res.imogenEnabled)
					}
				})
				chrome.storage?.onChanged?.addListener((changes, area) => {
					if (area === "sync" && changes.imogenEnabled) {
						setEnabled(!!changes.imogenEnabled.newValue)
					}
				})
			} catch {}
		}, [])

		// Mount-time listeners for root selection hover/highlight
	useEffect(() => {
			if (!enabled || mode !== "root-select") return

		const onMove = (e: MouseEvent) => {
			const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null
			if (!el) return
			const r = el.getBoundingClientRect()
			setHoverRect({ x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) })
		}
		const onClick = (e: MouseEvent) => {
			const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null
			if (!el) return
			const r = el.getBoundingClientRect()
			const rr = { x: r.x, y: r.y, width: r.width, height: r.height }
			setRootRect(rr)
			// Initialize text/image box centered within the root
			const w = Math.min( Math.max(320, rr.width * 0.6), rr.width - 20)
			const h = Math.min( Math.max(160, rr.height * 0.6), rr.height - 20)
			setBox({ x: rr.x + (rr.width - w) / 2, y: rr.y + (rr.height - h) / 2, w, h })
			setMode("init")
			e.preventDefault()
			e.stopPropagation()
		}
		window.addEventListener("mousemove", onMove, true)
		window.addEventListener("click", onClick, true)
		return () => {
			window.removeEventListener("mousemove", onMove, true)
			window.removeEventListener("click", onClick, true)
		}
		}, [mode, enabled])

	// Global keyboard: ESC hides, typing from init starts text mode
	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				setMode("hidden")
				return
			}
			if (mode === "init") {
				if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
					setText((t) => (t ? t + e.key : e.key))
					setMode("text")
					e.preventDefault()
				}
			}
		}
		window.addEventListener("keydown", onKey, true)
		return () => window.removeEventListener("keydown", onKey, true)
	}, [mode])

	// Paste handler for images or text from clipboard in init mode
	useEffect(() => {
		const onPaste = async (e: ClipboardEvent) => {
			if (mode !== "init") return
			const items = e.clipboardData?.items
			if (!items) return
			const imgItem = Array.from(items).find((i) => i.type.startsWith("image/"))
			if (imgItem) {
				const blob = imgItem.getAsFile()
				if (blob) {
					const url = URL.createObjectURL(blob)
					setImgSrc(url)
					setMode("image")
					e.preventDefault()
					return
				}
			}
			const textItem = e.clipboardData?.getData("text/plain")
			if (textItem) {
				setText(textItem)
				setMode("text")
				e.preventDefault()
			}
		}
		window.addEventListener("paste", onPaste, true)
		return () => window.removeEventListener("paste", onPaste, true)
	}, [mode])

	const onUpload = async (file: File) => {
		const url = URL.createObjectURL(file)
		setImgSrc(url)
		setMode("image")
	}

		const beginPlacing = async () => {
			setMode("placing")
			try {
				await placeSelectionCenter(box)
			} catch {}
			// Small delay to show status
			setTimeout(() => setMode("hidden"), 800)
		}

	// Drag/resize for box in image/text modes
	useEffect(() => {
		const onDown = (e: MouseEvent) => {
			if (mode !== "image" && mode !== "text") return
			const target = e.target as HTMLElement
			if (target.closest("[data-io=handle-se]")) {
				dragRef.current = { dx: e.clientX - (box.x + box.w), dy: e.clientY - (box.y + box.h), mode: "se" }
				e.preventDefault()
			} else if (target.closest("[data-io=box]")) {
				dragRef.current = { dx: e.clientX - box.x, dy: e.clientY - box.y, mode: "move" }
				e.preventDefault()
			}
		}
		const onMove = (e: MouseEvent) => {
			const m = dragRef.current.mode
			if (!m) return
			if (m === "move") {
				const nx = e.clientX - dragRef.current.dx
				const ny = e.clientY - dragRef.current.dy
				setBox((b) => ({ ...b, x: nx, y: ny }))
			} else if (m === "se") {
				const nw = clamp(e.clientX - dragRef.current.dx - box.x, 40, 2000)
				const nh = clamp(e.clientY - dragRef.current.dy - box.y, 40, 2000)
				setBox((b) => ({ ...b, w: nw, h: nh }))
			}
		}
		const onUp = () => {
			dragRef.current.mode = null
		}
		window.addEventListener("mousedown", onDown, true)
		window.addEventListener("mousemove", onMove, true)
		window.addEventListener("mouseup", onUp, true)
		return () => {
			window.removeEventListener("mousedown", onDown, true)
			window.removeEventListener("mousemove", onMove, true)
			window.removeEventListener("mouseup", onUp, true)
		}
	}, [mode, box.x, box.y])

		if (!enabled || mode === "hidden") return null

	// Toolbar typography size mapping
	const textPx = useMemo(() => (textSize === 1 ? 24 : textSize === 2 ? 36 : 48), [textSize])

	return (
		<div className="pointer-events-none fixed inset-0 z-[2147483647] font-sans">
			{/* Root selection highlighter */}
			{mode === "root-select" && hoverRect && (
				<div
					className="fixed border-[3px] border-dashed border-[#a3be8c] shadow-[0_0_0_9999px_rgba(43,52,64,0.2)]"
					style={{ left: hoverRect.x, top: hoverRect.y, width: hoverRect.width, height: hoverRect.height }}
				>
					<div className="absolute -top-8 left-0 bg-[#2b3440] text-[#eceff4] text-xs px-2 py-1 rounded">click to set root</div>
				</div>
			)}

			{/* INIT card */}
			{mode === "init" && rootRect && (
				<div className="absolute" style={{ left: 0, top: 0, width: "100%", height: "100%" }}>
					<div className="pointer-events-auto absolute backdrop-blur-[2px]" style={{ left: rootRect.x + (rootRect.width - 380) / 2, top: rootRect.y + (rootRect.height - 382) / 2, width: 380, height: 382 }}>
						<div className="absolute bg-[rgba(236,239,244,0.4)] backdrop-blur-[50px] blur-[15px] left-10 top-10 w-[300px] h-[90px]" />
						<div className="absolute left-[55px] top-[55px] w-[270px] h-[60px]">
							<div className="absolute left-0 top-[30px] -translate-y-1/2 flex flex-col leading-[15px] text-[20px] text-[rgba(236,239,244,0.8)]">
								<p className="m-0">paste to upload</p>
								<p className="m-0">or just start typing</p>
							</div>
							<UploadButton onUpload={onUpload} />
						</div>
						<div className="absolute left-[54px] top-[46px] text-[#eceff4] text-[18px]">imogen</div>
					</div>
				</div>
			)}

			{/* TEXT editing frame */}
			{(mode === "text" || mode === "placing") && rootRect && (
				<div className="absolute" style={{ left: 0, top: 0, width: "100%", height: "100%" }}>
					{/* Toolbar */}
					<div className="pointer-events-auto absolute left-[54px]" style={{ top: rootRect.y + 36 }}>
						<span className="text-[#eceff4] text-[18px] mr-6">size {textSize}</span>
						<button className="text-[18px] text-[rgba(236,239,244,0.8)] hover:text-white" onClick={(e) => { e.stopPropagation(); setInvert((v) => !v) }}>invert</button>
						<span className="ml-6 text-[18px] text-[#eceff4]">fill </span>
						<input
							className="align-middle ml-2 h-6 w-24 rounded bg-[rgba(236,239,244,0.2)] px-2 text-[#eceff4]"
							value={fill}
							onChange={(e) => setFill(e.target.value)}
							onClick={(e) => e.stopPropagation()}
						/>
					</div>
								<button
									className={`pointer-events-auto absolute text-[18px] ${mode === "placing" ? "bg-clip-text bg-gradient-to-r from-[#ff9ee7] to-white text-transparent" : "text-[#eceff4]"}`}
									style={{ left: rootRect.x + rootRect.width - 100, top: rootRect.y + 36 }}
									onClick={(e) => { e.stopPropagation(); if (mode !== "placing") beginPlacing() }}
								>
						{mode === "placing" ? "placing..." : "confirm"}
					</button>

					{/* Editable box */}
					<div
						data-io="box"
						className="pointer-events-auto absolute bg-[rgba(236,239,244,0.08)]"
						style={{ left: box.x, top: box.y, width: box.w, height: box.h, color: invert ? "#2b3440" : "#eceff4", border: "1px solid rgba(236,239,244,0.3)" }}
					>
						<div
							contentEditable
							suppressContentEditableWarning
							className="outline-none w-full h-full p-4 overflow-auto"
							style={{ fontSize: textPx, lineHeight: 1.15, color: fill }}
							onInput={(e) => setText((e.target as HTMLDivElement).innerText)}
						>
							{text || "start typing…"}
						</div>
						{/* Handle: bottom-right */}
						<div
							data-io="handle-se"
							className="absolute right-0 bottom-0 translate-x-1/2 translate-y-1/2 size-4 rounded-full bg-[#eceff4] border border-[#2b3440] cursor-se-resize"
						/>
					</div>

					{/* Size toggles */}
					<div className="pointer-events-auto absolute left-[54px]" style={{ top: rootRect.y + 64 }}>
						<div className="mt-10 flex gap-2">
							{[1, 2, 3].map((n) => (
								<button key={n} className={`px-2 py-1 rounded ${textSize === n ? "bg-[#a3be8c] text-[#2b3440]" : "bg-[rgba(236,239,244,0.2)] text-[#eceff4]"}`} onClick={(e) => { e.stopPropagation(); setTextSize(n as 1 | 2 | 3) }}>
									{n}
								</button>
							))}
						</div>
					</div>
				</div>
			)}

			{/* IMAGE placing frame */}
			{mode === "image" && rootRect && (
				<div className="absolute" style={{ left: 0, top: 0, width: "100%", height: "100%" }}>
					<div className="pointer-events-auto absolute left-[54px]" style={{ top: rootRect.y + 36 }}>
						<span className="text-[#eceff4] text-[18px] mr-6">corners to resize, drag around to move</span>
					</div>
					<button
						className="pointer-events-auto absolute text-[#eceff4] text-[18px]"
						style={{ left: rootRect.x + rootRect.width - 54 - 80, top: rootRect.y + 36 }}
						onClick={(e) => { e.stopPropagation(); beginPlacing() }}
					>
						confirm
					</button>

					<div
						data-io="box"
						className="pointer-events-auto absolute opacity-90"
						style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
					>
						{imgSrc && (
							<img src={imgSrc} alt="uploaded" className="block w-full h-full object-cover" />
						)}
						<div aria-hidden className="pointer-events-none absolute inset-0 border-[9px] border-[#eceff4]" />
						<div data-io="handle-se" className="absolute right-0 bottom-0 translate-x-1/2 translate-y-1/2 size-4 rounded-full bg-[#eceff4] border border-[#2b3440] cursor-se-resize" />
					</div>
				</div>
			)}
		</div>
	)
}

function UploadButton({ onUpload }: { onUpload: (file: File) => void }) {
	const inputRef = useRef<HTMLInputElement>(null)
	return (
		<div className="absolute left-[250px] top-[18px] size-6">
			<button
				className="pointer-events-auto block size-full rounded-full bg-[rgba(236,239,244,0.2)] text-[#eceff4] hover:bg-[rgba(236,239,244,0.3)]"
				title="Upload image"
				onClick={(e) => {
					e.stopPropagation()
					inputRef.current?.click()
				}}
			>
				⬆️
			</button>
			<input
				ref={inputRef}
				type="file"
				accept="image/*"
				className="hidden"
				onChange={(e) => {
					const f = e.target.files?.[0]
					if (f) onUpload(f)
				}}
			/>
		</div>
	)
}
