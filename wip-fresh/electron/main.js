const { app, BrowserWindow, shell, nativeImage } = require('electron');
const path = require('path');
const { spawn } = require('child_process');

let mainWindow;
let denoProcess;

// Server URL - the Deno Fresh app runs on this port
const SERVER_URL = 'http://localhost:8000';

function createWindow() {
  // Use .icns for macOS, .png for others
  const iconPath = process.platform === 'darwin'
    ? path.join(__dirname, 'icons', 'icon.icns')
    : path.join(__dirname, 'icons', 'icon.png');

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1200,
    minHeight: 700,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    },
    icon: iconPath,
    title: 'WIP Tracker',
    backgroundColor: '#f3f3f3',
    show: false, // Don't show until ready
    titleBarStyle: 'hidden', // Hide title bar completely
    frame: false // Frameless window - no title bar or traffic lights
  });

  // Show window when ready
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  // Load the app
  mainWindow.loadURL(SERVER_URL);

  // Handle external links
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function startDenoServer() {
  return new Promise((resolve, reject) => {
    // Path to the Fresh app (parent directory)
    const freshAppPath = path.join(__dirname, '..');
    
    // Start Deno Fresh server
    denoProcess = spawn('deno', ['task', 'start'], {
      cwd: freshAppPath,
      shell: true,
      env: { ...process.env }
    });

    denoProcess.stdout.on('data', (data) => {
      console.log(`Deno: ${data}`);
      // Check if server is ready
      if (data.toString().includes('Listening on')) {
        resolve();
      }
    });

    denoProcess.stderr.on('data', (data) => {
      console.error(`Deno Error: ${data}`);
    });

    denoProcess.on('error', (err) => {
      console.error('Failed to start Deno server:', err);
      reject(err);
    });

    // Timeout after 30 seconds
    setTimeout(() => {
      resolve(); // Try to load anyway
    }, 30000);
  });
}

function stopDenoServer() {
  if (denoProcess) {
    denoProcess.kill();
    denoProcess = null;
  }
}

// App lifecycle
app.whenReady().then(async () => {
  // Set dock icon on macOS
  if (process.platform === 'darwin' && app.dock) {
    const iconPath = path.join(__dirname, 'icons', 'icon.png');
    const icon = nativeImage.createFromPath(iconPath);
    app.dock.setIcon(icon);
  }

  try {
    // Try to connect to existing server first
    const http = require('http');
    const checkServer = () => new Promise((resolve) => {
      http.get(SERVER_URL, (res) => {
        resolve(res.statusCode === 200);
      }).on('error', () => resolve(false));
    });

    const serverRunning = await checkServer();
    
    if (!serverRunning) {
      console.log('Starting Deno server...');
      await startDenoServer();
      // Wait a bit for server to be fully ready
      await new Promise(r => setTimeout(r, 2000));
    } else {
      console.log('Deno server already running');
    }

    createWindow();
  } catch (err) {
    console.error('Error starting app:', err);
    createWindow(); // Try to create window anyway
  }
});

app.on('window-all-closed', () => {
  stopDenoServer();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  }
});

app.on('before-quit', () => {
  stopDenoServer();
});

