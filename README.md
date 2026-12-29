# Mizly for Roku

Your Plex, Jellyfin, Emby and Silo in one app on a Roku. No Mizly account and no Mizly server: the Roku talks to your media servers by itself.

## Put it on your Roku

1. On the remote press Home three times, Up twice, then Right, Left, Right, Left, Right. Turn on developer mode and choose a password. The Roku restarts.
2. Download `Mizly-roku.zip` from [Releases](https://github.com/Mizlytv/Mizly-roku/releases/latest).
3. On a computer in the same network, open the address that the Roku showed. The username is `rokudev`, and the password is the one you chose.
4. Choose the zip file and press **Install**.

A Roku keeps one app at a time this way, and it doesn't update by itself.

## Work on it

`npm install`, then `npm test`. That builds the app and walks through it in a simulator with made-up servers. Pictures of each step land in `test/pictures`. The simulator plays no video, so films have to be tried on a real Roku.

Roku apps have to be written in Roku's own language. `src/source` talks to the servers, `src/components` is what you see.

Names sent to a server need quotes (`{"includeGuids": 1}`): a Roku makes them lowercase otherwise. And a variable can't have the name of a function in the same namespace.

Not made by or connected to Roku, Plex, Jellyfin, Emby or Silo. Font: Host Grotesk, SIL Open Font License.
