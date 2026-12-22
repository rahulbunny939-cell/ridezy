# Base44 TanStack App – Starter

This is a minimal client-side React + Vite starter with Tailwind CSS,
TanStack Query and ESLint configuration. The supplied package.json is
preserved exactly, including every dependency range and the undici override.

## Quick start

1. Install a recent Node.js LTS release (Node.js 24 recommended) and npm.
2. Extract the ZIP file.
3. Open the extracted base44-tanstack-app folder in VS Code, then open its terminal.
4. Run:

   ```sh
   npm install
   npm run dev
   ```

5. Open the local URL printed in the terminal (usually http://localhost:5173).

## Commands

| Command | Purpose |
| --- | --- |
| npm run dev | Start the Vite development server |
| npm run build | Build production files in dist/ |
| npm run preview | Preview a successful production build |
| npm run lint | Run ESLint |
| npm run lint:fix | Apply ESLint automatic fixes |

## Project files

- src/App.jsx – example component with a working counter
- src/main.jsx – React entry point and TanStack Query provider
- src/index.css – Tailwind directives and global styles
- vite.config.js – Vite React plugin configuration
- tailwind.config.js / postcss.config.js – Tailwind CSS configuration
- eslint.config.js – JavaScript and React Hooks lint rules
- .env.example – placeholder instructions for public environment settings

## Integration notes

The project is currently a simple client-side app. Base44, TanStack Start /
Router, TanStack AI, Stripe, Leaflet and Cloudflare libraries are declared
but not wired to any specific application or account. Configure these only
when you need them. Keep private credentials on the server.

Actual npm packages, node_modules and a package-lock.json are not bundled.
Internet access to the npm registry is required for installation. The
original package versions are unmodified, and installation and the Vite
build have not been verified against the registry in this environment.
If npm reports ETARGET, ERESOLVE, or an engine error, inspect the named
package and its available versions or peer requirements before changing
the manifest; avoid forcing incompatible dependencies.
