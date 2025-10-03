import { promises as fs } from 'fs';
import path from 'path';

// Import the packages' path exports to locate their static assets.
// These modules must be installed by the time this script runs (Vercel install step).
import { scramjetPath } from '@mercuryworkshop/scramjet/path';
import { epoxyPath } from '@mercuryworkshop/epoxy-transport';
import { baremuxPath } from '@mercuryworkshop/bare-mux/node';

const projectRoot = path.resolve();
const publicDir = path.join(projectRoot, 'public');

async function ensureDir(dir) {
  try {
    await fs.mkdir(dir, { recursive: true });
  } catch (err) {
    // ignore
  }
}

async function copyRecursive(src, dest) {
  const stat = await fs.stat(src);
  if (stat.isDirectory()) {
    await ensureDir(dest);
    const entries = await fs.readdir(src);
    await Promise.all(entries.map((e) => copyRecursive(path.join(src, e), path.join(dest, e))));
  } else if (stat.isFile()) {
    await ensureDir(path.dirname(dest));
    await fs.copyFile(src, dest);
  }
}

async function main() {
  console.log('Preparing public static assets for Vercel...');

  // Map library paths to public subfolders
  const copies = [
    { src: scramjetPath, dest: path.join(publicDir, 'scram') },
    { src: epoxyPath, dest: path.join(publicDir, 'epoxy') },
    { src: baremuxPath, dest: path.join(publicDir, 'baremux') },
  ];

  for (const { src, dest } of copies) {
    try {
      console.log(`Copying ${src} -> ${dest}`);
      await copyRecursive(src, dest);
    } catch (err) {
      console.error(`Failed to copy ${src} -> ${dest}:`, err.message || err);
      // continue so one missing package doesn't block others
    }
  }

  console.log('Static assets prepared.');

  // Write a small runtime config file to public/config.js so the frontend can
  // connect to an externally hosted WISP WebSocket server when deployed on Vercel.
  // Use the WISP_URL environment variable (e.g. "wss://my-backend.example.com/wisp/")
  // If not set, no override will be written and the frontend will fall back to location.host.
  try {
    const wispUrl = process.env.WISP_URL;
    const cfgPath = path.join(publicDir, 'config.js');
    if (wispUrl) {
      const contents = `window._CONFIG = window._CONFIG || {}; window._CONFIG.wispUrl = ${JSON.stringify(
        wispUrl
      )};`;
      await fs.writeFile(cfgPath, contents, 'utf8');
      console.log(`Wrote runtime config to ${cfgPath}`);
    } else {
      // ensure a minimal config file exists so code can safely reference window._CONFIG
      const contents = `window._CONFIG = window._CONFIG || {};`;
      await fs.writeFile(cfgPath, contents, 'utf8');
      console.log(`Wrote default runtime config to ${cfgPath}`);
    }
  } catch (err) {
    console.error('Failed to write public/config.js:', err.message || err);
  }
}

main().catch((err) => {
  console.error('Build script failed:', err);
  process.exit(1);
});
