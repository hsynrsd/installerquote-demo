# InstallerQuote Demo

A static, disposable sales demo of InstallerQuote. It has no accounts,
backend, database, or persistence. Refreshing the page restores the bundled
sample workspace.

## Local development

```sh
npm install
npm run dev
```

## Production build

```sh
npm run build
```

The static site is written to `dist/` and uses relative asset paths, so it can
be hosted at a GitHub Pages repository subpath without extra configuration.

## Publish

Create a separate public repository for this folder, enable GitHub Pages with
GitHub Actions as the source, and push to `main`. The included workflow builds
and publishes only this standalone project.
