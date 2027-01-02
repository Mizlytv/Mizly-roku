// A pretend Roku that runs the built app: brs-node, with a remote and a camera.
import {createRequire} from "node:module"
import {cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync} from "node:fs"
import {deflateSync} from "node:zlib"
const brs = createRequire(import.meta.url)("brs-node")

const KEYS: Record<string, number> = {back: 0, up: 2, down: 3, left: 4, right: 5, ok: 6, replay: 7, rev: 8, fwd: 9, info: 10, play: 13}
const RID = 29, KEY = 30, MOD = 31, control = new SharedArrayBuffer(4 * 65536), wires = new Int32Array(control).fill(-1)
export const said: string[] = []
export const sleep = (ms: number) => new Promise(ok => setTimeout(ok, ms))
let frame: {width: number, height: number, data: Uint8ClampedArray} | undefined

export async function start(root: string, registry: Record<string, string> = {}) {
  brs.subscribeHost("test", (event: string, data: any) => {
    if (event === "frame") frame = data
    else if (data?.videoPlaylist) { if (data.videoPlaylist.length) player.film = data.videoPlaylist[0] }
    else if (event === "message" && typeof data === "string") { said.push(data); if (/^(error|warning|print)/.test(data) && process.env.LOUD) console.log(data.trimEnd()) }
    else if (event === "error" || event === "stderr") { said.push("error," + data); console.log(String(data)) }
  })
  const device = {...brs.DefaultDeviceInfo ?? brs.BrsDevice?.deviceInfo, displayMode: process.env.MODE ?? "1080p", locale: process.env.LOCALE ?? "en_US",   // LOCALE=fr_FR shows it in French
    registry: new Map(Object.entries(registry))}
  const it = await brs.createPayloadFromFiles([], device, undefined, root)
  it.extensions = [brs.SupportedExtension.SceneGraph]
  it.device.extensions = new Map([[brs.SupportedExtension.SceneGraph, "brs-sg.node.js"]])
  return brs.executeApp(it, {sharedBuffer: control})
}
export const stop = () => brs.terminateApp()

/** A copy of the app that asks a pretend plex.tv. A real Roku makes names without quotes lowercase, and this simulator doesn't, so that's done here. */
export function copy(from: string, to: string, plexTv: string) {
  cpSync(from, to, {recursive: true})
  for (const f of readdirSync(to, {recursive: true}) as string[]) if (f.endsWith(".brs")) writeFileSync(`${to}/${f}`, readFileSync(`${to}/${f}`, "utf8").replace(/https:\/\/((clients|discover\.provider)\.)?plex\.tv/g, plexTv).replace(/^\s+\w+: /gm, name => name.toLowerCase()))
  return to
}
/** Waits until it's true, or says what didn't happen. */
export async function until(what: string, is: () => unknown, seconds = 15) {
  for (let n = 0; n < seconds * 10; n++) { if (is()) return; await sleep(100) }
  shot("failed"); throw Error("never happened: " + what + "\n" + said.filter(s => /^(error|warning|print)/.test(s)).join(""))
}

const send = (code: number, up: boolean) => { Atomics.store(wires, RID, 10 << 16); Atomics.store(wires, MOD, up ? 100 : 0); Atomics.store(wires, KEY, code) }
/** Presses buttons on the remote, one after the other. */
export async function press(...names: string[]) {
  for (const name of names) await tap(KEYS[name], 250)
}
async function tap(code: number, rest: number) {
  for (const up of [false, true]) { send(up ? code + 100 : code, up); for (let n = 0; n < 100 && Atomics.load(wires, KEY) >= 0; n++) await sleep(20); await sleep(40) }
  await sleep(rest)
}

/** Types on the remote app's keyboard. */
export async function type(words: string) { for (const c of words) await tap(c.codePointAt(0)!, 40) }

const table = Array.from({length: 256}, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ c >>> 1 : c >>> 1; return c >>> 0 })
const crc = (b: Buffer) => { let c = ~0; for (const x of b) c = table[(c ^ x) & 255] ^ c >>> 8; return ~c >>> 0 }
const chunk = (type: string, data: Buffer) => { const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length); body.copy(out, 4); out.writeUInt32BE(crc(body), body.length + 4); return out }
export function shot(name: string) {
  if (!frame) throw Error("nothing on the screen yet")
  const {width, height, data} = frame, rows = Buffer.alloc((width * 4 + 1) * height), head = Buffer.alloc(13)
  for (let y = 0; y < height; y++) Buffer.from(data.buffer, data.byteOffset + y * width * 4, width * 4).copy(rows, y * (width * 4 + 1) + 1)
  head.writeUInt32BE(width); head.writeUInt32BE(height, 4); head.set([8, 6], 8)
  mkdirSync("test/pictures", {recursive: true})
  writeFileSync(`test/pictures/${name}.png`, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]))
}

/** What the app told the Roku's player to do last, and a way to answer for the player, which this simulator doesn't have. */
export const player = {asked: () => said.filter(s => s.startsWith("video,") && /,(play|stop|pause|resume|seek)/.test(s)).at(-1), film: undefined as any,
  says(what: "playing" | "paused" | "resumed" | "finished" | "failed", seconds = 0, of = 6000) {
    Atomics.store(wires, 7, seconds); Atomics.store(wires, 8, of); Atomics.store(wires, 4, 0)
    Atomics.store(wires, 3, {playing: 8, paused: 3, resumed: 4, finished: 1, failed: 6}[what])
  }}
