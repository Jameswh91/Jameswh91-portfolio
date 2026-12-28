# James Whittle-Hall: portfolio

Plain static HTML and CSS. No build step, no framework, no tracking.

- `index.html`: home (proposition, how I work, selected work, about, contact)
- `work/<project>/index.html`: one case study per project
- `css/style.css`: the only stylesheet (light and dark). Tokens at the top set the palette; Inter is self-hosted in `css/fonts/` (SIL Open Font License), so there are no external requests
- `images/`: screenshots of the projects (WebP). Year 4 Maths and Darts Tracker progress screens use sample data, Footy Finder screenshots come from a local copy on test data, Property Explorer screenshots show public HM Land Registry figures, and no screenshot shows a real person's data.

## Run it
```bash
python3 -m http.server 3200   # then open http://localhost:3200
```

## Tests
```bash
npm ci
npx playwright install chromium
npm test              # every page: loads cleanly, one h1, no sideways scroll at 320px/phone/desktop,
                      # axe WCAG 2.2 AA, links resolve, external links are safe, AI use is stated
npm run test:launch   # before going live: fails while any placeholder is left in the site
```

## Writing rules for this site
- Every metric and claim must be traceable to a repository, a test run or a person who said it.
- Every project page states how AI was used and what is still unproven.
- Roadmaps and commercial ideas are labelled as hypotheses. No price, market size or competitor claim appears unless it has been tested or sourced.
- No employer, customer or confidential material.
