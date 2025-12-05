# WIP Tracker - Electron Desktop App

This directory contains the Electron wrapper for the WIP Tracker application.

## Prerequisites

1. **Node.js** (v18 or later)
2. **Deno** (for running the Fresh server)
3. **npm** or **yarn**

## Setup

1. Install dependencies:
   ```bash
   cd electron
   npm install
   ```

2. Make sure the Deno Fresh server is running (or let Electron start it):
   ```bash
   # From the wip-fresh directory
   deno task start
   ```

## Running the App

### Development Mode

```bash
# From the electron directory
npm start
```

This will:
1. Check if the Deno server is already running
2. If not, start the Deno Fresh server automatically
3. Open the Electron window pointing to the local server

### Building for Distribution

```bash
# Build for current platform
npm run build

# Build for specific platforms
npm run build:mac    # macOS (.dmg, .zip)
npm run build:win    # Windows (.exe, portable)
npm run build:linux  # Linux (.AppImage, .deb)
```

## App Icons

Place your app icons in the `icons/` directory:
- `icon.png` - 512x512 PNG for general use
- `icon.icns` - macOS icon file
- `icon.ico` - Windows icon file

## Configuration

The app connects to `http://localhost:8000` by default. This is where the Deno Fresh server runs.

## Troubleshooting

### Server not starting
- Make sure Deno is installed and in your PATH
- Check that port 8000 is not in use by another application

### Window not loading
- Verify the Deno server is running: `curl http://localhost:8000`
- Check the Electron console for errors (View > Toggle Developer Tools)

