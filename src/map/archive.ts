import type { RangeResponse, Source } from 'pmtiles'

// The clustered v4 archives put their directories and the first two levels
// together. One small read lets the map draw an overview while detail loads.
const PREFIX = 160 * 1024
const MAX_GAP = 8 * 1024
const MAX_RANGE = 256 * 1024

type Read = {
  start: number
  end: number
  resolve: (response: RangeResponse) => void
  reject: (error: unknown) => void
}

export class MapArchive implements Source {
  private prefix?: ArrayBuffer
  private pending: Read[] = []

  constructor(private url: string) {}

  getKey() {
    return this.url
  }

  private async fetchRange(start: number, end: number, reads: Read[] = []) {
    const controller = new AbortController()
    const abort = () => controller.abort()
    let timeout = setTimeout(abort, 8000)
    try {
      const response = await fetch(this.url, {
        headers: { Range: `bytes=${start}-${end - 1}` },
        // Concurrent ranges of the same URL can queue behind a single HTTP
        // cache entry. The map already keeps decoded tiles in memory.
        cache: 'no-store',
        credentials: 'omit',
        priority: start === 0 ? 'high' : 'auto',
        signal: controller.signal,
      })
      if (response.status !== 206 || !response.body)
        throw new Error('Map server did not return a byte range.')
      const data = new Uint8Array(end - start)
      const reader = response.body.getReader()
      let received = 0
      let next = 0
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        // A slow download is still useful. Only time out a stalled stream,
        // and let each complete tile paint before the rest of its batch.
        clearTimeout(timeout)
        timeout = setTimeout(abort, 8000)
        data.set(value, received)
        received += value.length
        while (next < reads.length && reads[next].end <= start + received) {
          const read = reads[next++]
          read.resolve({ data: data.buffer.slice(read.start - start, read.end - start) })
        }
      }
      if (received !== data.byteLength) throw new Error('Incomplete map tile range.')
      return data.buffer
    } catch (error) {
      controller.abort()
      throw error
    } finally {
      clearTimeout(timeout)
    }
  }

  async getBytes(start: number, length: number): Promise<RangeResponse> {
    const end = start + length
    if (start === 0 && !this.prefix) this.prefix = await this.fetchRange(0, Math.max(PREFIX, end))
    if (this.prefix && end <= this.prefix.byteLength) return { data: this.prefix.slice(start, end) }
    return new Promise((resolve, reject) => {
      if (!this.pending.length) setTimeout(() => this.flush(), 0)
      this.pending.push({ start, end, resolve, reject })
    })
  }

  // The archive packs nearby tiles together. Merge adjacent and duplicate
  // requests from one viewport, with bounded gaps and response sizes.
  private flush() {
    const queue = this.pending.sort((a, b) => a.start - b.start)
    this.pending = []
    for (let i = 0; i < queue.length;) {
      const first = i
      const start = queue[i].start
      let end = queue[i++].end
      while (i < queue.length && queue[i].start <= end + MAX_GAP && queue[i].end - start <= MAX_RANGE) {
        end = Math.max(end, queue[i++].end)
      }
      const group = queue.slice(first, i)
      this.fetchRange(start, end, group).catch((error) => {
        for (const read of group) read.reject(error)
      })
    }
  }
}
