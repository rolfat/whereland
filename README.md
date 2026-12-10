# Whereland

A geography quiz: an unlabelled world map zooms to one country at a time and you name it.

The intro screen lets you choose which countries to play — everything, one or more
continents, or hand-picked countries (with a "Weakest 10" shortcut). Each group and country
shows your win rate: the share of attempts you named on the first try. Stats and your last
selection are kept in the browser's localStorage. **Menu** reopens the intro screen mid-game.

- **Enter** answers (with auto-suggest), wrong guesses stay on the same country
- **Tab** moves to the next country, **Shift+Tab** goes back
- **Give up** reveals the answer

Static site — `index.html` plus `countries-50m.json` (Natural Earth borders via the
[world-atlas](https://github.com/topojson/world-atlas) package, ISC licence). D3 and
topojson-client load from jsDelivr.

Hosted on GitHub Pages at https://whereland.olfat.org

## Play test

A headless-browser test plays a few rounds on desktop and one on a phone-sized screen
(`tests/play.spec.js`). It runs on every pull request and push to main. To run it locally:

```
npm install
npx playwright install chromium
npm test
```
