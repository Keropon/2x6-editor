# System 2x6 Editor

Browser editors for Namco System 246/256 arcade cards and saves: https://keropon.github.io/2x6-editor/

Right now there are 3 games implemented:

| folder                                                                  | game                          |
| ----------------------------------------------------------------------- | ----------------------------- |
| [cobra-editor](https://keropon.github.io/2x6-editor/cobra-editor/)     | Cobra the Arcade (NM00021)    |
| [sdbz-editor](https://keropon.github.io/2x6-editor/sdbz-editor/)       | Super Dragon Ball Z (NM00027) |
| [akemasu-editor](https://keropon.github.io/2x6-editor/akemasu-editor/) | THE iDOLM@STER (NM00022)      |

Each editor is one static `index.html` to be easy to use on GitHub Pages (❁´◡`❁)

All four pages share `shared/base.css` (reset, tokens, form parts, footer, page swipe) and `shared/base.js` (file helpers and a binder: form fields declare their bytes with `data-at`, `data-size`, `data-bits` in the HTML). Each page only sets its own tokens and styles what is its own. Open them through a web server (GitHub Pages or `python -m http.server`), not from `file://`.

## License

The code is under the [MIT License](LICENSE). So if you wanna do something with it, feel free to!

The editors are an unofficial fan project, not affiliated with or endorsed by Bamco or the other rights holders. Game titles and character names belong to their owners and are not covered by the license.
