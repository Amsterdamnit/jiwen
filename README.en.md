<div align="center">
  <img src="public/jiwen-icon.png" width="96" height="96" alt="JiWen icon" />
  <h1>JiWen · 几文</h1>
  <p><strong>See the time in your belongings—and every daily expense.</strong></p>
  <p>A local-first tracker for personal belongings, subscriptions, and simple bookkeeping.</p>
  <p>
    <a href="README.md">简体中文</a> ·
    <a href="README.en.md">English</a>
  </p>
  <p>
    <a href="CHANGELOG.md">Changelog</a> ·
    <a href="docs/PRIVACY.md">Data and privacy</a>
  </p>
</div>

> No account and no backend. Your belongings, costs, ledger entries, and notes stay on your device and remain exportable.

## About JiWen

JiWen is a personal fork of the open-source project Zhiwu, themed in Klein Blue (`#002FA7`) with simple bookkeeping and event grouping added on top of item value tracking.

- **Belonging value** — Record purchase platform, price, start date, sold date, and sold price; daily cost is computed automatically and freezes once sold.
- **Subscription tracking** — Manage monthly, annual, one-time, and free services together.
- **Simple ledger** — Record income and expenses with amount, category, date, and note; view monthly summaries and category shares.
- **Event groups** — Groups such as "Gaming" or "Sports" are summarized separately and excluded from overall totals.
- **Local first** — Records stay in IndexedDB (database name `jiwen-db`) and are never uploaded.
- **Portable data** — Back up and restore JSON or export CSV at any time.

## Run locally

Node.js 22 or later is recommended.

```bash
npm ci
npm run dev
```

Run all quality checks:

```bash
npm run check
```

Build the Web/PWA app:

```bash
npm run build
```

Sync the Android project:

```bash
npm run android:sync
```

Build a debug APK (requires JDK 21 and Android SDK 36):

```bash
cd android && ./gradlew assembleDebug
```

The APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`.

## Built with

- React, TypeScript, and Vite
- IndexedDB with `idb`
- Vitest, Testing Library, and Playwright
- Vite PWA
- Capacitor Android

## Data and privacy

JiWen has no account system or remote application backend. Records are stored in the browser or Android WebView database. Export a JSON backup before uninstalling the app, clearing site data, or moving to another device.

Read the full [data and privacy note](docs/PRIVACY.md).

## License and credits

JiWen is derived from [GodIceman/zhiwu](https://github.com/GodIceman/zhiwu). Both the original project and this fork are released under the [MIT License](LICENSE).
