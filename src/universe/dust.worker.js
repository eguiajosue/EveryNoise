// Builds full-detail galaxy dust off the main thread; buffers are transferred, not copied.
import { dustBuffers } from './dust.js';

self.onmessage = ({ data: { id, galaxy, tint, quality } }) => {
  const { glow, dark } = dustBuffers(galaxy, tint, quality);
  const list = [glow, dark].filter(Boolean).flatMap((b) => [b.pos.buffer, b.col.buffer, b.size.buffer, b.alpha.buffer]);
  self.postMessage({ id, glow, dark }, list);
};
