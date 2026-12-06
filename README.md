# Whereland

A geography quiz: an unlabelled world map zooms to one country at a time and you name it.

- **Enter** answers (with auto-suggest), wrong guesses stay on the same country
- **Tab** moves to the next country, **Shift+Tab** goes back
- **Give up** reveals the answer

Static site — `index.html` plus `countries-50m.json` (Natural Earth borders via the
[world-atlas](https://github.com/topojson/world-atlas) package, ISC licence). D3 and
topojson-client load from jsDelivr.

Hosted on GitHub Pages at https://whereland.olfat.org
