// Walks through the built app like somebody on the couch: node test/run.ts
import assert from "node:assert/strict"
import {createServer} from "node:http"
import {readdirSync, readFileSync} from "node:fs"
import {copy, player, press, shot, sleep, start, stop, type, until, said} from "./roku.ts"
import {approval, heard, hold, jellyfin, LONG, plex, plexTv, quick} from "./den.ts"

// Every sentence is there in every language.
const unquote = (s: string) => s.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&")
const spoken = new Set((readdirSync("src", {recursive: true}) as string[]).filter(f => f.endsWith(".bs")).flatMap(f => [...readFileSync("src/" + f, "utf8").matchAll(/\b(?:tr|with_)\((?:pick\([^"]*"([^"]+)", )?"([^"]+)"/g)].flatMap(m => [m[1], m[2]].filter(Boolean))))
for (const l of readdirSync("src/locale")) {
  const has = new Map([...readFileSync(`src/locale/${l}/translations.ts`, "utf8").matchAll(/<source>(.*?)<\/source><translation>(.*?)<\/translation>/g)].map(m => [unquote(m[1]), m[2]]))
  for (const s of spoken) assert.ok(has.get(s), `${l} misses: ${s}`)
}

// A real Roku keeps the name m for itself and refuses the whole app when something else has it. The simulator doesn't mind.
for (const f of readdirSync("out/app", {recursive: true}) as string[]) if (f.endsWith(".brs"))
  assert.doesNotMatch(readFileSync("out/app/" + f, "utf8"), /^\s*(for (each )?m |m = |(function|sub) .*[(,] ?m\b)/mi, `${f} uses the name m for something of its own`)

jellyfin("Den", "aaa", 9001, [6, 0, 9, 7, 3, 8, 11, 1], [[0, .42], [6, .7], [9, .2]])
jellyfin("Attic", "bbb", 9002, [2, 0, 10, 5, 4, 8], [[2, .3], [10, .8]])
plex("Cinema", "ccc", 9003, [4, 7, 5])
createServer(() => {}).listen(9009)
plexTv(9000, [{id: "ccc", name: "Cinema", port: 9003}])
let done = false
const last = (part: string, server?: string) => heard.findLast(h => h.path.includes(part) && (!server || h.server === server))
const count = (part: string, server?: string) => heard.filter(h => h.path.includes(part) && (!server || h.server === server)).length
const step = (words: string) => console.log("ok  " + words)

start(copy("out/app", "out/test", "http://127.0.0.1:9000")).then(why => { if (!done) console.log("the app closed:", why, said.slice(-6).join("\n").slice(0, 1500)); process.exit(done ? 0 : 1) })
await sleep(6000); shot("0-welcome")
await press("ok"); await until("two codes from plex.tv", () => count("/pins/2")); await sleep(1000); shot("1-plex")
approval.done = true; const asked = Date.now()
await until("Plex on the home page", () => count("/hubs/promoted")); const waited = Date.now() - asked; console.log("    home after", waited, "ms"); assert.ok(waited < 5500, "waits for an address that never answers")
 await sleep(2500); shot("2-home-plex")
assert.equal(last("/pins/2")!.query.get("code"), LONG); step("Plex with a code")
await until("what of the watchlist this server has", () => heard.some(h => h.path === "/library/all" && h.query.get("guid") === "plex://movie/5")); step("the Plex watchlist")

const add = async (port: number, ups: number) => {
  await press("up", "up", ...Array(5).fill("right"), "ok"); await sleep(1500)
  await press("up", ...Array(4).fill("right"), ...Array(ups + 1).fill("down"), "ok"); await sleep(1500)
  await press("down", "ok"); await sleep(4000)
  await type("127.0.0.1:" + port); await press("down", "down", "down", "down", "ok")
}
await add(9001, 1); await until("a code from Jellyfin", () => count("/QuickConnect/Connect", "Den")); await sleep(500); shot("3-quick")
quick.done = true; await until("Den's rows", () => count("/UserItems/Resume", "Den")); step("Jellyfin with Quick Connect")

quick.done = false; await add(9002, 2); await until("the second code", () => count("/QuickConnect/Connect", "Attic"))
await press("ok"); await sleep(3500); await type("sam"); shot("4-name"); await press("down", "down", "down", "down", "ok"); await sleep(3500)
await type("nw"); await press("down", "down", "down", "down", "ok")
await until("a wrong password", () => count("AuthenticateByName", "Attic")); await sleep(3500); shot("5-wrong")
await press("down", "down", "down", "down", "ok"); await sleep(3500)
await type("pw"); await press("down", "down", "down", "down", "ok")
await until("Attic's rows", () => count("/UserItems/Resume", "Attic")); await sleep(4000); shot("6-home")
step("Jellyfin with a password")
await until("a picture that didn't come is asked for again", () => heard.some(h => h.path.startsWith("/photo/") && h.query.get("url")!.includes("/705/") && h.query.get("again"))); step("asks again for a picture")
{ const sizes = [...new Set(heard.filter(h => h.path.startsWith("/photo/") && h.query.get("url")!.endsWith("thumb")).map(h => h.query.get("width")))]; assert.deepEqual(sizes, [process.env.MODE === "720p" ? "168" : "252"], "posters no larger than they're shown") }

await press("down"); await sleep(2500); shot("7-home-down")
await press("up", "up", "right", "ok"); await sleep(4000); shot("8-libraries")
await press("right", "ok"); await sleep(2000); await press("down", "right", "ok"); await sleep(1000); await press("down", "down", "ok"); await until("a genre", () => heard.some(h => h.query.get("Genres") === "Drama"))
await press("left", "ok"); await sleep(1000); await press("down", "ok"); await until("the newest ones of it", () => heard.some(h => h.query.get("Genres") === "Drama" && h.query.get("SortBy")?.startsWith("DateCreated"))); await sleep(1500); shot("8-sorted"); step("sorts, and has genres")
await press("up", "up", "left", "left", "ok"); await sleep(2000); await type("lantern")
await until("a search on every server", () => count("SearchTerm") || heard.some(h => h.query.get("SearchTerm") === "lantern") && heard.some(h => h.query.get("query") === "lantern"))
await sleep(3000); shot("9-search")
await press(...Array(6).fill("right"), "ok"); await until("the episodes", () => count("/Shows/show/Episodes")); await sleep(3000); shot("10-show"); step("home, libraries, search")

// Season 1 is watched up to the second episode, so the button plays the third.
await press("ok"); await until("an episode for the player", () => player.film && player.asked()?.includes("play")); shot("11-player")
assert.match(player.film.url, /9001\/Videos\/e1x3\/stream\?.*static=true/)
const told = async (what: string, path: string, more: (b: any) => boolean = () => true) => until(what, () => heard.some(h => h.path === path && more(h.body)))
player.says("playing", 0, 2400); await told("the start of episode 3", "/Sessions/Playing", b => b.ItemId === "e1x3")
player.says("playing", 25, 2400); await sleep(1500); shot("11-intro"); await press("ok"); await until("past the intro", () => said.some(s => s.startsWith("video,") && s.includes("seek") && s.includes("80"))); step("skips an intro")
player.says("playing", 600, 2400); await told("ten minutes in", "/Sessions/Playing/Progress", b => b.PositionTicks === 6e9 && !b.IsPaused); step("plays, and says how far")
player.says("paused", 610, 2400); await told("a pause", "/Sessions/Playing/Progress", b => b.IsPaused)
player.film = undefined; player.says("finished", 2400, 2400); await told("the end", "/Sessions/Playing/Stopped", b => b.ItemId === "e1x3" && b.PositionTicks === 24e9)
await until("the next episode by itself", () => player.film?.url.includes("e1x4")); step("next episode")
player.film = undefined; player.says("failed"); await until("a converted one, because this doesn't play", () => player.film?.url.includes("master.m3u8")); step("lets the server convert what doesn't play")
player.film = undefined; player.says("playing", 2310, 2400); await sleep(1500); shot("11-credits"); await press("ok"); await until("the next one during the credits", () => player.film?.url.includes("e1x5")); await told("that it was seen to the end", "/Sessions/Playing/Stopped", b => b.ItemId === "e1x4" && b.PositionTicks === 24e9); step("goes on during the credits")
player.says("playing", 30, 2400); await sleep(1500); await press("down"); await sleep(500); await press("back"); await told("a stop", "/Sessions/Playing/Stopped", b => b.ItemId === "e1x4" && b.PlaySessionId === "ps2")
await sleep(2500); shot("12-back")

await press("up", "right", "ok"); await until("watched on the server", () => heard.some(h => h.path === "/UserPlayedItems/show" && h.method === "POST")); step("marks as watched")
await sleep(1500); await press("right", "ok"); await until("a favorite on the server", () => heard.some(h => h.path === "/UserFavoriteItems/show" && h.method === "POST")); step("favorites")

// Settings, from Home: skip intros by themselves, a lower quality, and English subtitles.
await press("back"); await sleep(2000); shot("9-seen"); await press("left", ...Array(6).fill("down"), "left", "left", "ok"); await sleep(1500); shot("9-cleared")
await press("back"); await sleep(3000); await press("up", "up", ...Array(5).fill("right"), "ok"); await sleep(1500); shot("17-settings")
await press("ok", ...Array(4).fill("down"), "ok"); await sleep(1000); await press("down", "down", "down", "ok"); await sleep(1000); shot("17-chosen")
await press(...Array(5).fill("up"), "right", "down", "down", "ok"); await sleep(1000); shot("17-languages"); await press("down", "ok"); await sleep(1000); shot("17-subtitles")
await press("up", "up", "right", "down", "ok"); await sleep(700); await press("down", "ok"); await sleep(700); shot("17-appearance")
await press("up", "right"); await sleep(1500); await press("down", "ok"); await sleep(700); shot("17-libraries"); await press("ok", "up", "right"); await sleep(700); shot("17-servers")
await press("up", ...Array(5).fill("left"), "ok"); await sleep(4000); step("settings")

// A film that's on Plex and both Jellyfins, and starts where they stopped.
await sleep(1000); shot("13-home")
player.film = undefined; await press("ok"); await sleep(3000); shot("14-title"); await press("down", "ok"); await until("the trailer", () => player.film?.url.includes("/library/parts/31/")); await sleep(800); await press("back"); await sleep(1500)
assert.ok(!heard.some(h => h.path === "/:/timeline"), "a trailer isn't something to go on with"); player.film = undefined; step("a trailer")
await press("down"); await sleep(600); shot("14-cast"); await press("right", "ok"); await until("what else she's in, on every server", () => heard.some(h => h.query.get("actor") === "55") && count("/Items", "Den") && heard.some(h => h.query.get("Person") === "Ann Lee")); await sleep(1500); shot("14-person"); await press("back"); await sleep(1500); step("what else somebody is in")
await press("down", "ok"); await until("a page of one like it", () => count("/related") > 1); await sleep(2000); shot("14-like"); await press("back"); await sleep(1500); step("titles like this one"); await press("up", "up", "up", "ok")
await until("Copper Sky from Plex", () => player.film?.url.includes("9003/library/parts/31/file.mkv")); assert.equal(last("/decision")!.query.get("directPlay"), "1"); assert.equal(last("/decision")!.query.get("mediaIndex"), "1", "the file that isn't 4K, because this TV isn't")
player.says("playing", 1805); await until("Plex to know", () => heard.some(h => h.path === "/:/timeline" && h.query.get("state") === "playing" && h.query.get("ratingKey") === "704")); step("Plex plays the file itself")
await press("back"); await until("Plex to know it stopped", () => heard.some(h => h.path === "/:/timeline" && h.query.get("state") === "stopped")); await sleep(2000)
await press(...Array(4).fill("right"), "ok"); await sleep(1500); shot("15-subtitles")
player.film = undefined; await press("down", "ok"); await sleep(500); await press(...Array(4).fill("left"), "ok")
await until("picture subtitles burned in", () => player.film?.url.includes("subtitles=burn")); step("subtitles")
await press("back"); await sleep(1500); await press(...Array(9).fill("left"), "right", "right", "right", "ok"); await until("it on the watchlist", () => heard.some(h => h.path === "/actions/addToWatchlist" && h.query.get("ratingKey") === "4")); await sleep(1500)
await press(...Array(9).fill("right"), "ok"); await sleep(1500); shot("15-version"); await press("up", "ok"); await sleep(2500); shot("15-chosen"); player.film = undefined; await press(...Array(9).fill("left"), "ok"); await until("the other file", () => player.film?.url && last("/decision")!.query.get("mediaIndex") === "0"); step("the watchlist, and a choice of version")
await press("back"); await sleep(1500); await press("back"); await sleep(1500)

// The other pages in the menu.
await press("up", "up", "right", "right", "right", "ok"); await until("collections of every server", () => heard.some(h => h.path.endsWith("/collections")) && heard.some(h => h.query.get("IncludeItemTypes") === "BoxSet")); await sleep(1500); shot("18-collections")
await press("ok"); await until("what's in one", () => heard.some(h => h.path.endsWith("/children"))); await sleep(1500); shot("18-collection"); await press("back"); await sleep(1000); step("collections")
await press("up", "right", "ok"); await until("the best ones", () => heard.some(h => h.query.get("sort") === "audienceRating:desc") && count("/Similar") > 0); await sleep(3000); shot("18-foryou"); step("For You")
await press("up", "up", ...Array(4).fill("left"), "ok"); await sleep(3000)

// Home as it was last time is there before any server answered.
await press("back", "ok"); await sleep(4000); hold.ms = 6000
await press("up", "up", "right", "ok"); await sleep(1500); await press("up", "up", "left", "ok"); await sleep(2500); shot("16-home-at-once")
assert.ok(said.length); hold.ms = 0; await sleep(6000); step("Home is there at once")

// An episode by itself: its page has the rest of the season, what its server doesn't know comes from the show, and the next one follows.
heard.length = 0; await press(...Array(5).fill("down")); await sleep(1500); await press("ok"); await until("the episode's show", () => count("/Shows/show/Episodes") && count("/Items/show/Similar")); await sleep(3000); shot("19-episode")
player.film = undefined; await press("ok"); await until("that episode", () => player.film?.url.includes("e1x1")); player.says("playing", 0, 2400); await sleep(1500); player.says("finished", 2400, 2400)
await until("the one after it", () => player.film?.url.includes("e1x2")); await press("back"); await sleep(1500); step("an episode by itself")

const wrong = said.filter(s => /^(error|print)/.test(s) || /Runtime/.test(s))
assert.deepEqual(wrong, [], "the app complained")
console.log("everything works"); done = true; stop()   // ending while it draws makes the simulator crash
await sleep(5000); process.exit()
