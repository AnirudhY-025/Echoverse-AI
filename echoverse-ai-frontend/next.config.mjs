import { fileURLToPath } from 'url';
import path from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  outputFileTracingRoot: __dirname,
  eslint: {
    // Warnings from 'any' types don't block production builds
    ignoreDuringBuilds: true,
  },
  // These packages contain native binaries — do NOT bundle them, require them from node_modules at runtime
  serverExternalPackages: ['ffmpeg-static', 'ffprobe-static', 'child_process'],
};

export default nextConfig;
