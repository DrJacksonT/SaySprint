# SaySprint

SaySprint is a mobile-first, real-time team word game. Create a four-letter room, share the link, split into teams, and race to describe as many words as possible before the clock runs out.

## Features

- Peer-to-peer rooms with no sign-up and no game data stored on a server
- Two-team lobby, editable team names, and shareable room links
- 300 original prompts across People, World, Things, Nature, Actions, and Wild categories
- 30, 45, or 60 second rounds and 20, 30, or 40-space games
- Rotating describers, private word view, score adjustment, and win state
- Installable Progressive Web App with an offline app shell
- Responsive, accessible interface designed for phones

## Run locally

```bash
npm test
npm run serve
```

Open the local URL printed by `serve`. Room connections use the free public PeerJS Cloud signalling service, so the devices need internet access.

## How multiplayer works

The host's browser is the game authority. PeerJS brokers a WebRTC connection between the players, then live game state travels directly between their devices. If the host closes the page, the room ends. Players should keep the host phone awake during a game; SaySprint requests a screen wake lock during active rounds when the browser supports it.

## Deployment

The included GitHub Actions workflow runs the test suite and publishes the static site to GitHub Pages on every push to `main`.

## Originality note

SaySprint is an independently designed word-description party game. It uses original branding, interface code, visual design, and prompt lists; it is not affiliated with or endorsed by any commercial board-game publisher.

## License

MIT
