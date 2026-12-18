// Durable plugin state: brand presets, word libraries, layout materials,
// generation history, and the platform category tables. Stored as JSON files
// under the plugin data directory so a restart keeps the user's assets.
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DEFAULT_DATA_DIR = path.join(PLUGIN_ROOT, 'data')

export function createStore({ dataDir } = {}) {
  const root = dataDir ?? process.env.ECOM_SUITE_DATA_DIR ?? DEFAULT_DATA_DIR
  const files = {
    brands: path.join(root, 'brands.json'),
    words: path.join(root, 'word-libraries.json'),
    materials: path.join(root, 'layout-materials.json'),
    history: path.join(root, 'history.json'),
    tasks: path.join(root, 'tasks.json'),
  }
  const cache = new Map()

  async function ensureDir() {
    await fs.mkdir(root, { recursive: true })
  }

  async function readCollection(file, fallback) {
    if (cache.has(file)) return cache.get(file)
    try {
      const raw = await fs.readFile(file, 'utf8')
      const value = JSON.parse(raw)
      const list = Array.isArray(value) ? value : Array.isArray(value?.items) ? value.items : fallback
      cache.set(file, list)
      return list
    } catch {
      cache.set(file, fallback)
      return fallback
    }
  }

  let writeQueue = Promise.resolve()

  /**
   * Writes are serialized: concurrent task-progress persists would otherwise
   * race on one temp file and could leave a stale snapshot behind.
   */
  function writeCollection(file, list) {
    const run = async () => {
      await ensureDir()
      const tmp = `${file}.${process.pid}.${Date.now().toString(36)}.${Math.random().toString(36).slice(2)}.tmp`
      await fs.writeFile(tmp, JSON.stringify(list, null, 2), 'utf8')
      await fs.rename(tmp, file)
      cache.set(file, list)
      return list
    }
    const next = writeQueue.then(run, run)
    writeQueue = next.catch(() => {})
    return next
  }

  return {
    root,
    async listBrands() {
      return readCollection(files.brands, [])
    },
    async saveBrand(record) {
      const list = await readCollection(files.brands, [])
      const index = list.findIndex((item) => item.name === record.name)
      if (index >= 0) list[index] = { ...list[index], ...record }
      else list.push(record)
      return writeCollection(files.brands, list)
    },
    async deleteBrand(name) {
      const list = await readCollection(files.brands, [])
      return writeCollection(files.brands, list.filter((item) => item.name !== name))
    },
    async listLibraries() {
      return readCollection(files.words, [])
    },
    async saveLibrary(record) {
      const list = await readCollection(files.words, [])
      const index = list.findIndex((item) => item.id === record.id)
      if (index >= 0) list[index] = { ...list[index], ...record }
      else list.push(record)
      return writeCollection(files.words, list)
    },
    async deleteLibrary(id) {
      const list = await readCollection(files.words, [])
      return writeCollection(files.words, list.filter((item) => item.id !== id))
    },
    async listMaterials() {
      return readCollection(files.materials, [])
    },
    async saveMaterial(record) {
      const list = await readCollection(files.materials, [])
      const index = list.findIndex((item) => item.id === record.id)
      if (index >= 0) list[index] = { ...list[index], ...record }
      else list.push(record)
      return writeCollection(files.materials, list)
    },
    async deleteMaterial(id) {
      const list = await readCollection(files.materials, [])
      return writeCollection(files.materials, list.filter((item) => item.id !== id))
    },
    async listHistory() {
      return readCollection(files.history, [])
    },
    async addHistory(record) {
      const list = await readCollection(files.history, [])
      list.unshift(record)
      // Keep the file bounded; newest 500 entries are enough for the panel.
      return writeCollection(files.history, list.slice(0, 500))
    },
    async clearHistory() {
      return writeCollection(files.history, [])
    },
    async deleteHistory(taskId) {
      const list = await readCollection(files.history, [])
      return writeCollection(files.history, list.filter((run) => run.taskId !== taskId))
    },
    async listTasks() {
      return readCollection(files.tasks, [])
    },
    async findTask(id) {
      const list = await readCollection(files.tasks, [])
      return list.find((task) => task.id === id) ?? null
    },
    /** Insert or replace one task snapshot; bounded to the newest 200 tasks. */
    async saveTask(snapshot) {
      const list = await readCollection(files.tasks, [])
      const index = list.findIndex((task) => task.id === snapshot.id)
      if (index >= 0) list[index] = snapshot
      else list.unshift(snapshot)
      return writeCollection(files.tasks, list.slice(0, 200))
    },
    async deleteTask(id) {
      const list = await readCollection(files.tasks, [])
      return writeCollection(files.tasks, list.filter((task) => task.id !== id))
    },
  }
}
