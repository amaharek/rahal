# Map data sources and licences

| Source | Used for | Licence |
|---|---|---|
| [Natural Earth](https://www.naturalearthdata.com/) 5.1.2 | World, Egypt, Saudi Arabia, Iraq; most names | Public domain |
| [geoBoundaries](https://www.geoboundaries.org/) IRQ ADM2, from the Iraq Central Statistics Office and OCHA Iraq | The outline of Halabja | CC BY 3.0 IGO |
| [geoBoundaries](https://www.geoboundaries.org/) TUN and MAR ADM1, from OpenStreetMap contributors | Tunisia and Morocco | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) |

`packs/tunisia` and `packs/morocco` are derived from OpenStreetMap data, so those two packs are
offered under the ODbL as well. The outlines are simplified, and names were corrected by hand.

## Other material

- `data/facts.yaml` is our own list of public facts, checked against Wikidata (CC0).
- Flag images come from [flag-icons](https://github.com/lipis/flag-icons) 7.9.0, MIT licence. The build copies the licence next to them.
- `backend/app/blocked_words.txt`, the nickname filter, is adapted from the
  [List of Dirty, Naughty, Obscene, and Otherwise Bad Words](https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words),
  CC BY 4.0. The file lists what we changed.
