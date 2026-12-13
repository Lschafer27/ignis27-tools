// Minimal ZIP reader for the browser (and Node 18+): stored and deflated entries, via DecompressionStream.
// No ZIP64 and no encryption: those archives report an error instead. MIT licence, Ignis27 Studios.

/** Lists the entries of a zip: [{ name, size, compSize, method, offset, dir }] */
export function listZip(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("Not a zip file (or a damaged one).");
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  if (p === 0xffffffff) throw new Error("ZIP64 archives aren't supported.");
  const dec = new TextDecoder(), out = [];
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error("Damaged zip directory.");
    const flags = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true);
    const compSize = dv.getUint32(p + 20, true), size = dv.getUint32(p + 24, true);
    const nameLen = dv.getUint16(p + 28, true), extra = dv.getUint16(p + 30, true), comment = dv.getUint16(p + 32, true);
    const offset = dv.getUint32(p + 42, true);
    const raw = u8.subarray(p + 46, p + 46 + nameLen);
    const name = (flags & 0x800 ? dec : new TextDecoder("latin1")).decode(raw).replace(/\\/g, "/");
    out.push({ name, size, compSize, method, offset, encrypted: !!(flags & 1), dir: name.endsWith("/") });
    p += 46 + nameLen + extra + comment;
  }
  return out;
}

/** Reads one entry's bytes. */
export async function readZipEntry(buf, e) {
  const u8 = new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (e.encrypted) throw new Error(`${e.name} is encrypted.`);
  if (dv.getUint32(e.offset, true) !== 0x04034b50) throw new Error("Damaged zip entry.");
  const start = e.offset + 30 + dv.getUint16(e.offset + 26, true) + dv.getUint16(e.offset + 28, true);
  const data = u8.subarray(start, start + e.compSize);
  if (e.method === 0) return data.slice();
  if (e.method !== 8) throw new Error(`${e.name} uses an unsupported compression method.`);
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
