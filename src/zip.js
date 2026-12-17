// Minimal ZIP writer (store + deflate) built on Node's zlib, so packaging a
// task's images needs no extra dependency. Produces a standard .zip that
// Windows, macOS, and 7-Zip open without warnings.
import { promises as fs } from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

const CRC_TABLE = (() => {
  const table = new Int32Array(256)
  for (let i = 0; i < 256; i += 1) {
    let value = i
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1
    }
    table[i] = value
  }
  return table
})()

function crc32(buffer) {
  let crc = -1
  for (let i = 0; i < buffer.length; i += 1) {
    crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ buffer[i]) & 0xff]
  }
  return (crc ^ -1) >>> 0
}

function dosDateTime(date) {
  const year = Math.max(1980, date.getFullYear())
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1)
  const day = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
  return { time, date: day }
}

export async function writeZip(entries, outPath) {
  const chunks = []
  const central = []
  let offset = 0
  const now = new Date()
  const { time, date } = dosDateTime(now)

  for (const entry of entries) {
    const name = Buffer.from(entry.name.replace(/\\/g, '/'), 'utf8')
    const data = entry.data
    const crc = crc32(data)
    const deflated = zlib.deflateRawSync(data, { level: 6 })
    const useDeflate = deflated.length < data.length
    const payload = useDeflate ? deflated : data
    const method = useDeflate ? 8 : 0

    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0x0800, 6)
    local.writeUInt16LE(method, 8)
    local.writeUInt16LE(time, 10)
    local.writeUInt16LE(date, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(payload.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(name.length, 26)
    local.writeUInt16LE(0, 28)
    chunks.push(local, name, payload)

    const header = Buffer.alloc(46)
    header.writeUInt32LE(0x02014b50, 0)
    header.writeUInt16LE(20, 4)
    header.writeUInt16LE(20, 6)
    header.writeUInt16LE(0x0800, 8)
    header.writeUInt16LE(method, 10)
    header.writeUInt16LE(time, 12)
    header.writeUInt16LE(date, 14)
    header.writeUInt32LE(crc, 16)
    header.writeUInt32LE(payload.length, 20)
    header.writeUInt32LE(data.length, 24)
    header.writeUInt16LE(name.length, 28)
    header.writeUInt32LE(0, 42)
    header.writeUInt32LE(offset, 42)
    central.push(Buffer.concat([header, name]))

    offset += local.length + name.length + payload.length
  }

  const centralBuffer = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(centralBuffer.length, 12)
  end.writeUInt32LE(offset, 16)

  await fs.mkdir(path.dirname(outPath), { recursive: true })
  await fs.writeFile(outPath, Buffer.concat([...chunks, centralBuffer, end]))
  return outPath
}

/** Package every image of a task into one zip under ecom-suite/<taskId>.zip. */
export async function packageTask(task, cwd) {
  const entries = []
  for (const item of task.items ?? []) {
    for (const output of item.outputs ?? []) {
      if (!output?.path) continue
      const absolute = path.resolve(cwd, output.path)
      let data
      try {
        data = await fs.readFile(absolute)
      } catch {
        continue
      }
      const base = path.basename(output.path)
      entries.push({ name: `${String(item.index).padStart(2, '0')}-${item.kind}-${base}`, data })
    }
  }
  if (!entries.length) throw new Error('No generated images to package yet.')
  const out = path.join(cwd, 'ecom-suite', `${task.id}.zip`)
  await writeZip(entries, out)
  return { path: path.relative(cwd, out), count: entries.length, bytes: (await fs.stat(out)).size }
}
