// Made-up media servers with made-up films, for the test: two Jellyfins and a Plex.
import {createServer, type IncomingMessage, type ServerResponse} from "node:http"
import {readFileSync} from "node:fs"

const TITLES = ["Harbor Lights", "Paper Moons", "The Long Orchard", "Night Ferry", "Copper Sky", "Glass Garden", "Slow Train South", "Above Ten Thousand", "Rooftop Radio", "The Quiet Whale", "Snowed In", "A Good Wind"]
const WORDS = ["Two old friends reopen the lighthouse they grew up in, and find that someone kept the lamp burning every winter.", "A puppet maker builds a sky for a town that lost its own.", "Three sisters, one farm, and the best harvest in forty years.", "The last boat home leaves at midnight. Nobody on it wants to arrive."]
const PARTS = ["Pilot", "The Second Bell", "Low Water", "Company", "What the Fog Said", "Home"]
export const heard: {server: string, method: string, path: string, query: URLSearchParams, body: any}[] = []
/** Pictures of your own, as p0.jpg and w0.jpg and so on. Without them they're grey. */
const ART = process.env.ART, GREY = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mM0MDD4DwAChgGAWjR9awAAAABJRU5ErkJggg==", "base64")

const film = (i: number, at = 0, seen = false) => ({Id: `f${i}`, Type: "Movie", Name: TITLES[i], Width: i % 3 ? 3840 : 1920, Height: 1080, ProductionYear: 2019 + i % 7, Overview: WORDS[i % 4], ProviderIds: {Tmdb: String(100 + i)}, OfficialRating: "PG", RunTimeTicks: 6000 * 1e7,
  UserData: {Played: seen, PlayedPercentage: at * 100, PlaybackPositionTicks: at * 6000 * 1e7},
  MediaSources: [{Id: `f${i}`, Container: "mkv", DefaultAudioStreamIndex: 1, MediaStreams: [{Type: "Video", Index: 0, Codec: "hevc", Width: 3840, VideoRangeType: "HDR10"}, {Type: "Audio", Index: 1, Codec: "eac3", Language: "eng", DisplayTitle: "English 5.1"},
    {Type: "Audio", Index: 2, Codec: "aac", Language: "fre", DisplayTitle: "French Stereo"}, {Type: "Subtitle", Index: 3, Codec: "subrip", Language: "eng", DisplayTitle: "English"}]}]})
const episode = (s: number, e: number) => ({Id: `e${s}x${e}`, Type: "Episode", Name: PARTS[e - 1], SeriesName: "Lantern Street", SeriesId: "show", SeasonId: `s${s}`, ParentIndexNumber: s, IndexNumber: e, Overview: e === 1 ? "" : WORDS[e % 4], RunTimeTicks: 2400 * 1e7,
  UserData: {Played: s === 1 && e < 3, PlayedPercentage: 0, PlaybackPositionTicks: 0}, MediaSources: film(0).MediaSources})
const show = {Id: "show", Type: "Series", Name: "Lantern Street", ProductionYear: 2023, Overview: "One street, twelve doors, and a lamplighter who knows what is behind each of them.", OfficialRating: "TV-14", CommunityRating: 8.24, CriticRating: 91, People: [{Id: "a1", Name: "Ann Lee", Role: "Mara", Type: "Actor", PrimaryImageTag: "x"}, {Id: "a2", Name: "Cole Ray", Role: "", Type: "Director"}], ProviderIds: {Tvdb: "900"}, UserData: {Played: false}}
const episodes = [1, 2].flatMap(s => [1, 2, 3, 4, 5, 6].map(e => episode(s, e)))

/** Makes every answer wait, like a server that has to wake up. */
export const hold = {ms: 0}
function serve(name: string, port: number, answer: (path: string, q: URLSearchParams, body: any, method: string) => unknown) {
  createServer((r: IncomingMessage, w: ServerResponse) => {
    const parts: Buffer[] = []
    r.on("data", d => parts.push(d)).on("end", async () => {
      if (hold.ms) await new Promise(ok => setTimeout(ok, hold.ms))
      const u = new URL(r.url!, "http://x"), text = Buffer.concat(parts).toString(), body = text ? JSON.parse(text) : null
      heard.push({server: name, method: r.method!, path: u.pathname, query: u.searchParams, body})
      const a = answer(u.pathname, u.searchParams, body, r.method!)
      if (a instanceof Buffer) return w.writeHead(200, {"Content-Type": a[0] === 0xff ? "image/jpeg" : "image/png"}).end(a)
      if (typeof a === "number") return w.writeHead(a).end()
      w.writeHead(200, {"Content-Type": "application/json"}).end(JSON.stringify(a ?? {}))
    })
  }).listen(port)
}
const picture = (id: string, wide: boolean) => { const i = Number(/\d+/.exec(id)?.[0] ?? 3) % 12; return ART ? readFileSync(`${ART}/${wide ? "w" : "p"}${id.startsWith("e") ? (i * 6 + Number(id.split("x")[1])) % 12 : i}.jpg`) : GREY }

export const quick = {done: false}, saved = new Set<string>()   // which servers have the show as a favorite
export function jellyfin(name: string, id: string, port: number, has: number[], places: [number, number][]) {
  const list = () => has.map(i => film(i, places.find(p => p[0] === i)?.[1], i === 8))
  serve(name, port, (p, q, body) => {
    const page = (all: any[]) => { const from = Number(q.get("StartIndex") ?? 0); return {Items: all.slice(from, from + Number(q.get("Limit") ?? 999))} }
    if (p === "/System/Info/Public") return {Id: id, ServerName: name, Version: "10.11.0", ProductName: "Jellyfin Server"}
    if (p === "/Users/AuthenticateByName") return body.Username === "sam" && body.Pw === "pw" ? {AccessToken: "tok", User: {Id: "u1", Name: "sam"}} : 401
    if (p === "/QuickConnect/Initiate") return {Code: "482913", Secret: "hush"}
    if (p === "/QuickConnect/Connect") return {Authenticated: quick.done}
    if (p === "/Users/AuthenticateWithQuickConnect") return {AccessToken: "tok", User: {Id: "u1", Name: "sam"}}
    if (p === "/UserViews") return {Items: [{Id: "m", Name: "Movies", CollectionType: "movies"}, {Id: "t", Name: "Shows", CollectionType: "tvshows"}, {Id: "x", Name: "Music", CollectionType: "music"}]}
    if (p.endsWith("/Similar")) return {Items: [film(6), film(9), show]}
    if (p === "/Items/show/LocalTrailers") return [{Id: "f3", Name: "Lantern Street"}]
    if (p === "/Items/show/SpecialFeatures") return [{Id: "f5", Name: "On the set", ExtraType: "BehindTheScenes"}, {Id: "f6", Name: "Sample", ExtraType: "Sample"}]
    if (q.get("IncludeItemTypes") === "BoxSet") return {Items: [{Id: "f2", Name: "Harbor Saga", ChildCount: 2}]}
    if (q.get("Person")) return {Items: [film(6), show]}
    if (q.get("ParentId") === "f2") return {Items: [film(0), film(7)]}
    if (p === "/Genres") return {Items: [{Name: "Comedy"}, {Name: "Drama"}]}
    if (p === "/UserItems/Resume") return {Items: places.map(([i, at]) => film(i, at))}
    if (p.includes("/Images/")) return picture(p.split("/")[2], p.endsWith("Backdrop") || p.split("/")[2].startsWith("e"))
    if (p.startsWith("/MediaSegments/e")) return {Items: [{Type: "Intro", StartTicks: 20e7, EndTicks: 80e7}, {Type: "Outro", StartTicks: 2300e7, EndTicks: 2400e7}]}
    if (p === "/Shows/show/Episodes") return {Items: episodes}
    if (p.endsWith("/PlaybackInfo")) return body.EnableDirectPlay === false ? {PlaySessionId: "ps2", MediaSources: [{Id: "s", SupportsDirectPlay: false, TranscodingUrl: "/videos/x/master.m3u8?api_key=tok", MediaStreams: []}]}
      : {PlaySessionId: "ps1", MediaSources: [{Id: "s", Container: "mkv", SupportsDirectPlay: true, MediaStreams: [{Type: "Subtitle", Index: 3, Codec: "subrip", Language: "eng", DisplayTitle: "English", DeliveryMethod: "External", DeliveryUrl: "/Videos/x/3/Stream.srt?api_key=tok"}]}]}
    if (p === "/Items") {
      const ids = q.get("Ids"), words = q.get("SearchTerm")?.toLowerCase()
      if (ids) return {Items: [...list(), show, ...episodes].filter(i => i.Id === ids)}
      if (q.get("Filters") === "IsFavorite") return page(saved.has(name) ? [show] : [])
      if (words) return page([...list(), show].filter(i => i.Name.toLowerCase().includes(words)))
      if (q.get("Genres") === "Drama") return page([film(6), film(9)])
      return page(q.get("ParentId") === "t" ? q.get("IncludeItemTypes") === "Episode" ? episodes.slice(0, 4) : [show] : q.get("SortBy") === "SortName" ? list().sort((a, b) => a.Name.localeCompare(b.Name)) : list())
    }
    if (p === "/UserPlayedItems/show") show.UserData.Played = true
    return p.startsWith("/Sessions/Playing") || p === "/Videos/ActiveEncodings" || p.startsWith("/UserPlayedItems/") || p.startsWith("/UserFavoriteItems/") && saved.add(name) ? {} : 404
  })
}

const plexFilm = (i: number, at = 0) => ({Rating: [{image: "imdb://image.rating", type: "audience", value: 7.9}, {image: "rottentomatoes://image.rating.ripe", type: "critic", value: 9.1}], Director: [{tag: "Cole Ray"}], Role: [{tag: "Ann Lee", role: "Mara"}, {tag: "Theo Park", role: "Finn"}],
  Extras: {Metadata: [{ratingKey: "790", subtype: "trailer", title: "Trailer 1", thumb: "/library/metadata/790/thumb"}]}, ratingKey: String(700 + i), type: "movie", title: TITLES[i], year: 2019 + i % 7, summary: WORDS[i % 4], contentRating: "PG", duration: 6000000, viewOffset: at * 6000000, guid: "plex://movie/" + i, Guid: [{id: "tmdb://" + (100 + i)}],
  Media: [{container: "mkv", videoCodec: "hevc", width: 3840, bitrate: 50000, Part: [{id: 30, key: "/library/parts/30/file.mkv", Stream: []}]}, {container: "mkv", videoCodec: "h264", videoProfile: "high", width: 1920, bitrate: 9000, Part: [{id: 31, key: "/library/parts/31/file.mkv", Stream: [{id: 1, streamType: 1, codec: "h264", bitDepth: 8}, {id: 2, streamType: 2, codec: "aac", selected: true, extendedDisplayTitle: "English (AAC Stereo)", languageCode: "eng"},
    {id: 3, streamType: 3, codec: "srt", extendedDisplayTitle: "English (SRT)", languageCode: "eng"}, {id: 4, streamType: 3, codec: "pgs", extendedDisplayTitle: "French (PGS)", languageCode: "fre"}]}]}]})
export function plex(name: string, id: string, port: number, has: number[]) {
  const all = () => has.map(i => plexFilm(i, i === has[0] ? .3 : 0)), box = (more: object) => ({MediaContainer: more})
  serve(name, port, (p, q) => {
    if (q.get("X-Plex-Token") !== "ptok" && p.startsWith("/photo")) return 401
    if (p === "/identity") return box({machineIdentifier: id})
    if (p === "/library/sections") return box({Directory: [{key: "1", type: "movie", title: "Films"}, {key: "2", type: "artist", title: "Music"}]})
    if (p === "/hubs/continueWatching") return box({Hub: [{title: "Continue Watching", Metadata: all().slice(0, 1)}]})
    if (p === "/hubs/promoted") return box({Hub: [{title: "Recently Added Films", Metadata: all()}, {title: "Continue Watching", hubIdentifier: "home.continue", Metadata: all().slice(0, 1)}]})
    if (p === "/library/all") return box({Metadata: all().filter(i => i.guid === q.get("guid"))})
    if (p === "/library/sections/1/all") return box({Metadata: all()})
    if (p === "/hubs/search") return box({Hub: [{type: "actor", Directory: q.get("query") === "Ann Lee" ? [{id: 55, tag: "Ann Lee"}] : []}, {type: "movie", Metadata: all().filter(i => i.title.toLowerCase().includes(q.get("query")!.toLowerCase()))}]})
    if (p === "/library/sections/1/collections") return box({Metadata: [{ratingKey: "705", title: "Sky Trilogy", childCount: 3, thumb: "/library/metadata/705/thumb"}]})
    if (p === "/library/collections/705/children") return box({Metadata: all().slice(1)})
    if (p.endsWith("/related")) return box({Hub: [{title: "More with somebody", Metadata: all()}, {title: "More like it", Metadata: all().slice(1)}]})
    if (p.startsWith("/library/metadata/")) return box({Metadata: [...all(), {...plexFilm(3), ratingKey: "790", type: "clip"}].filter(i => p.endsWith(i.ratingKey))})
    if (p.startsWith("/photo/") && q.get("url")!.includes("/705/") && !q.get("again")) return 503   // too much at once
    if (p.startsWith("/photo/")) return picture("f" + Number(/(\d+)\/(thumb|art)/.exec(q.get("url")!)![1]) % 100, q.get("url")!.endsWith("art"))
    if (p.endsWith("/decision")) return box({generalDecisionCode: 1000})
    return {}
  })
}

/** plex.tv: two codes, and after somebody approved the long one, the servers. */
export const approval = {done: false}
export const LONG = "abcdefghijklmnopqrstuvwxy"
export const plexTv = (port: number, servers: {id: string, name: string, port: number}[]) => serve("plex.tv", port, (p, q, _, method) => {
  if (p === "/api/v2/pins") return q.get("strong") ? {id: 2, code: LONG} : {id: 1, code: "K7QX"}
  if (p === "/library/sections/watchlist/all") return {MediaContainer: {Metadata: [{type: "movie", guid: "plex://movie/5"}, {type: "movie", guid: "plex://movie/11"}]}}
  if (p.endsWith("/userState")) return {MediaContainer: {UserState: p.includes("/5/") ? {watchlistedAt: 1} : {}}}
  if (p.startsWith("/actions/")) return {}
  if (p === "/api/v2/pins/1") return {id: 1, code: "K7QX", authToken: null}
  if (p === "/api/v2/pins/2") return {id: 2, code: LONG, authToken: approval.done && q.get("code") === LONG ? "account" : null}
  if (p === "/api/v2/resources") return servers.map(s => ({name: s.name, clientIdentifier: s.id, provides: "server", accessToken: "ptok", connections: [
    {uri: "http://127.0.0.1:9009", local: true, relay: false},   // like an address inside Docker: nobody ever answers
    {uri: "http://127.0.0.1:1", local: false, relay: true}, {uri: `http://127.0.0.1:${s.port}`, local: true, relay: false}]}))
  return 404
})
