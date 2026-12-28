# odaroo.co

The front page of Odaroo: the artist portfolio. The games on top (Musicovery, Lusolao, Inkville, Lunatide,
then Edgework, VR Arcade, Chrome Animals), the outlets below (YouTube, Twitch, Bandcamp, SoundCloud, Discord).
ENTER VR MODE in the corner opens the page as a sky (`space/`, which stands on six files of the VR Arcade in
`vrlabs/`). Static files, no build step, served by GitHub Pages.

**Every file here except `CNAME`, `.nojekyll` and this README is a copy.** The page is `play/index.html`
in the `Odaroo/inkville` repo (the same page play.odaroo.co was built on). To change it, change it there, then:

    node tools/sync-front.cjs <path to this repo>

and commit and push this repo to `main`; GitHub Pages republishes in about a minute.

The games themselves live at https://play.odaroo.co/<game>/. The bare https://play.odaroo.co/ forwards here
once this site answers over a valid certificate.

- `CNAME`: tells GitHub Pages this site answers at odaroo.co.
