# MINT performance dashboard
A static page, hosted by GitHub Pages, that shows the paper-trading results of MINT's four strategies: https://jcurve-investments.github.io/mint-dashboard/

- `index.html`, `style.css`, `app.js` are the whole site. There is no build step, server, key or paid service.
- The page reads one public file, `research/compare/feed/feed.json` in [JCurve-Investments/mint](https://github.com/JCurve-Investments/mint), each time it is opened and every five minutes after that. The address is at the top of `app.js`. It writes nothing.
- The file's fields are described in `research/compare/SCHEMA.md` beside it. A file marked `"example": true` is refused, so made-up figures can't appear here.
- Results are after simulated costs, before tax, and never annualised. The early run (26 to 31 December 2026) has its own switch and is never joined to the official run. Combined, Bitcoin only and Gold only are separate $10,000 paper accounts.
- The learning version, a shadow test, is an optional line read from `research/intelligence/early` and `live` on another branch of the same repository.
- Font: Inter, under the licence in `inter-LICENSE.txt`.
