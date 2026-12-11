// BIN 账号面板：本机缓存、重命名、切换账号。直接引入，无需额外服务。
(function (root, factory) {
  const api = factory()
  if (typeof module === 'object' && module.exports) module.exports = api
  else root.GameLoginData = api
})(typeof window === 'object' ? window : globalThis, function () {
  'use strict'

  function object(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
  }

  function parse(value) {
    if (typeof value !== 'string') return normalize(value)
    const text = value.trim()
    if (!text || text.length > 100000) throw new Error('请提供有效的官方登录链接或 JSON 数据')
    if (text.startsWith('{')) {
      try { return normalize(JSON.parse(text)) }
      catch (error) {
        if (error instanceof SyntaxError) throw new Error('JSON 格式不正确')
        throw error
      }
    }
    let query
    try {
      const url = new URL(text)
      if (!['https:', 'http:'].includes(url.protocol)) throw new Error()
      query = url.searchParams
    } catch (_) {
      if (!text.startsWith('?')) throw new Error('请粘贴完整登录链接或 JSON 数据')
      query = new URLSearchParams(text.slice(1))
    }
    return normalize(Object.fromEntries(query))
  }

  function normalize(input) {
    if (!object(input)) throw new Error('登录数据必须是 JSON 对象')
    let value = input
    if (object(value.data) && object(value.data.combUser)) value = value.data
    if (object(value.rawTokenObject)) value = value.rawTokenObject
    let info = value.info === undefined ? (object(value.combUser) ? value.combUser : value) : value.info
    if (typeof info === 'string') {
      try { info = JSON.parse(info) } catch (_) { throw new Error('info 必须是有效的 JSON 对象') }
    }
    if (!object(info)) throw new Error('缺少官方登录信息 info')
    const hasSignature = typeof info.sign === 'string' && info.sign.trim().length > 0
    const hasIdentity = ['userId', 'id', 'encryptCombUser', 'userInfo'].some(key => {
      const value = info[key]
      return (typeof value === 'string' && value.trim().length > 0) || object(value)
    })
    if (!hasSignature || !hasIdentity) throw new Error('缺少官方签名或账号信息，请重新获取完整登录数据')
    // 只复制数据，不接受原型字段或可执行内容。
    const cleanInfo = Object.fromEntries(Object.entries(info).filter(([key]) => !['__proto__', 'constructor', 'prototype'].includes(key)))
    const account = { info: cleanInfo }
    if (value.info !== undefined || value.combUser !== undefined) {
      for (const key of ['platform', 'platformExt', 'oriPlatform', 'deviceUniqueId', 'referrerInfo', 'scene', 'areaId']) {
        if (['string', 'number'].includes(typeof value[key])) account[key] = value[key]
      }
      const serverId = value.serverId ?? value.server_id
      if (serverId !== undefined && serverId !== null && serverId !== '') {
        const id = Number(serverId)
        if (!Number.isSafeInteger(id) || id < 0) throw new Error('区服编号格式不正确')
        account.serverId = id
      }
    }
    return account
  }

  function authParams(account, params) {
    const next = { ...params, info: JSON.stringify(account.info) }
    for (const key of ['platform', 'platformExt', 'oriPlatform', 'serverId', 'scene', 'referrerInfo', 'deviceUniqueId', 'areaId']) {
      if (account[key] !== undefined) next[key] = account[key]
    }
    return next
  }

  return { parse, normalize, authParams }
})

;
// 浏览器内 BIN 编解码：pl 包装、LZ4 帧、BON 数据。不发起网络请求。
(function (root) {
  'use strict'
  const LIMIT = 2 * 1024 * 1024
  const MAX_NODES = 20000
  function fail() { throw new Error('BIN 文件损坏或格式不支持，请重新导出登录文件') }
  function bytes(value) {
    if (value instanceof ArrayBuffer) return new Uint8Array(value)
    if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
    fail()
  }
  function u32(input, offset) {
    if (offset + 4 > input.length) fail()
    return new DataView(input.buffer, input.byteOffset + offset, 4).getUint32(0, true)
  }
  function put32(output, offset, value) { new DataView(output.buffer).setUint32(offset, value >>> 0, true) }
  function rotate(value, count) { return (value << count) | (value >>> (32 - count)) }
  function shortHash(input) {
    let value = (374761393 + input.length) >>> 0
    for (const item of input) value = Math.imul(rotate((value + Math.imul(item, 374761393)) >>> 0, 11), 2654435761) >>> 0
    value = Math.imul(value ^ (value >>> 15), 2246822519)
    value = Math.imul(value ^ (value >>> 13), 3266489917)
    return (value ^ (value >>> 16)) >>> 0
  }
  function lz4(input) {
    if (input.length < 15 || u32(input, 0) !== 0x184d2204) fail()
    let position = 4
    const flags = input[position++], descriptor = input[position++]
    if ((flags & 0xc0) !== 0x40 || (flags & 3) || (descriptor & 0x8f)) fail()
    const blockSize = { 4: 65536, 5: 262144, 6: 1048576, 7: 4194304 }[(descriptor >> 4) & 7]
    if (!blockSize) fail()
    if (flags & 8) {
      const size = u32(input, position) + u32(input, position + 4) * 4294967296
      if (!Number.isSafeInteger(size) || size > LIMIT) fail()
      position += 8
    }
    if (position >= input.length || ((shortHash(input.subarray(4, position)) >>> 8) & 255) !== input[position++]) fail()
    const output = new Uint8Array(LIMIT)
    let written = 0
    while (true) {
      const block = u32(input, position); position += 4
      if (!block) break
      const length = block & 0x7fffffff
      const end = position + length
      const startWritten = written
      if (!length || length > blockSize || end > input.length) fail()
      if (block & 0x80000000) {
        if (written + length > LIMIT) fail()
        output.set(input.subarray(position, end), written)
        written += length; position = end
      } else {
        const extend = initial => {
          let length = initial
          if (initial === 15) {
            let extra
            do { if (position >= end) fail(); extra = input[position++]; length += extra; if (length > LIMIT) fail() } while (extra === 255)
          }
          return length
        }
        while (position < end) {
          const token = input[position++]
          const literals = extend(token >>> 4)
          if (position + literals > end || written + literals > LIMIT) fail()
          output.set(input.subarray(position, position + literals), written)
          position += literals; written += literals
          if (position === end) break
          if (position + 2 > end) fail()
          const distance = input[position++] | (input[position++] << 8)
          const matchLength = extend(token & 15) + 4
          const minimum = (flags & 0x20) ? startWritten : 0
          if (!distance || written - distance < minimum || written + matchLength > LIMIT) fail()
          for (let index = 0; index < matchLength; index++) { output[written] = output[written - distance]; written++ }
        }
      }
      if (written - startWritten > blockSize) fail()
      if (flags & 0x10) { if (position + 4 > input.length) fail(); position += 4 }
    }
    if (flags & 4) { if (position + 4 > input.length) fail(); position += 4 }
    if (position !== input.length) fail()
    return output.slice(0, written)
  }

  function decodeBon(input) {
    let position = 0, nodes = 0
    const strings = [], decoder = new TextDecoder('utf-8', { fatal: true })
    const take = count => {
      if (!Number.isSafeInteger(count) || count < 0 || position + count > input.length) fail()
      const result = input.subarray(position, position + count); position += count; return result
    }
    const byte = () => take(1)[0]
    const variable = () => {
      let number = 0
      for (let shift = 0; shift < 35; shift += 7) {
        const part = byte(); number += (part & 127) * Math.pow(2, shift)
        if (number > LIMIT) fail()
        if (!(part & 128)) return number
      }
      fail()
    }
    const number = size => { const chunk = take(size); return new DataView(chunk.buffer, chunk.byteOffset, chunk.byteLength) }
    const decode = depth => {
      if (++nodes > MAX_NODES || depth > 32) fail()
      switch (byte()) {
        case 0: return null
        case 1: return number(4).getInt32(0, true)
        case 2: {
          const view = number(8); const value = view.getUint32(0, true) + view.getInt32(4, true) * 4294967296
          if (!Number.isSafeInteger(value)) fail()
          return value
        }
        case 3: return number(4).getFloat32(0, true)
        case 4: return number(8).getFloat64(0, true)
        case 5: { const value = decoder.decode(take(variable())); strings.push(value); return value }
        case 6: return byte() === 1
        case 7: return take(variable()).slice()
        case 8: {
          const count = variable(); if (count > MAX_NODES) fail()
          const value = {}
          for (let index = 0; index < count; index++) {
            const key = decode(depth + 1)
            if (typeof key !== 'string' || ['__proto__', 'constructor', 'prototype'].includes(key) || Object.hasOwn(value, key)) fail()
            value[key] = decode(depth + 1)
          }
          return value
        }
        case 9: {
          const count = variable(); if (count > MAX_NODES) fail()
          return Array.from({ length: count }, () => decode(depth + 1))
        }
        case 99: { const index = variable(); if (index >= strings.length) fail(); return strings[index] }
        default: fail()
      }
    }
    const result = decode(0)
    if (position !== input.length) fail()
    return result
  }

  function decode(value) {
    const input = bytes(value)
    if (!input.length || input.length > LIMIT) fail()
    let unpacked = input.slice()
    if (unpacked[0] === 112 && unpacked[1] === 108) {
      if (unpacked.length < 15) fail()
      let mask = 0
      for (const offset of [2, 3]) for (const bit of [6, 4, 2, 0]) mask = (mask << 1) | ((unpacked[offset] >>> bit) & 1)
      for (let index = 2; index < Math.min(100, unpacked.length); index++) unpacked[index] ^= mask
      unpacked.set([4, 34, 77, 24])
    }
    if (u32(unpacked, 0) === 0x184d2204) return decodeBon(lz4(unpacked))
    if (unpacked[0] === 8) return decodeBon(unpacked)
    const text = new TextDecoder('utf-8', { fatal: true }).decode(unpacked).trim()
    if (!text.startsWith('{')) fail()
    return JSON.parse(text)
  }

  function encodeBon(value) {
    const result = [], encoder = new TextEncoder()
    const variable = input => { while (input >= 128) { result.push((input & 127) | 128); input = Math.floor(input / 128) } result.push(input) }
    const write = (value, depth) => {
      if (depth > 32 || result.length > LIMIT) fail()
      if (value === null || value === undefined) { result.push(0); return }
      if (typeof value === 'string') {
        const text = encoder.encode(value); if (text.length > LIMIT) fail()
        result.push(5); variable(text.length); for (const part of text) result.push(part)
      } else if (typeof value === 'boolean') result.push(6, value ? 1 : 0)
      else if (typeof value === 'number' && Number.isFinite(value)) {
        const integer = Number.isInteger(value) && value >= -2147483648 && value <= 2147483647
        const buffer = new ArrayBuffer(integer ? 4 : 8), view = new DataView(buffer)
        if (integer) view.setInt32(0, value, true); else view.setFloat64(0, value, true)
        result.push(integer ? 1 : 4); for (const part of new Uint8Array(buffer)) result.push(part)
      } else if (Array.isArray(value)) { result.push(9); variable(value.length); for (const item of value) write(item, depth + 1) }
      else if (typeof value === 'object') {
        const entries = Object.entries(value).filter(([key]) => !['__proto__', 'constructor', 'prototype'].includes(key))
        result.push(8); variable(entries.length)
        for (const [key, item] of entries) { write(key, depth + 1); write(item, depth + 1) }
      } else fail()
    }
    write(value, 0)
    if (result.length > LIMIT - 128) fail()
    return Uint8Array.from(result)
  }

  function encode(value) {
    const payload = encodeBon(value)
    const blocks = Math.ceil(payload.length / 65536)
    const frame = new Uint8Array(7 + blocks * 4 + payload.length + 4)
    frame.set([4, 34, 77, 24, 0x60, 0x40, (shortHash(Uint8Array.of(0x60, 0x40)) >>> 8) & 255])
    let position = 7
    for (let offset = 0; offset < payload.length; offset += 65536) {
      const part = payload.subarray(offset, Math.min(payload.length, offset + 65536))
      put32(frame, position, part.length | 0x80000000); position += 4
      frame.set(part, position); position += part.length
    }
    put32(frame, position, 0)
    const random = new Uint8Array(1); root.crypto.getRandomValues(random)
    const mask = 2 + (random[0] % 248)
    for (let index = 0; index < Math.min(100, frame.length); index++) frame[index] ^= mask
    frame[0] = 112; frame[1] = 108
    let shift = 7
    for (const offset of [2, 3]) {
      frame[offset] &= 170
      for (const bit of [6, 4, 2, 0]) frame[offset] |= ((mask >>> shift--) & 1) << bit
    }
    return frame
  }
  root.GameLoginBin = Object.freeze({ decode, encode, maxSize: LIMIT })
})(typeof window === 'object' ? window : globalThis)

;
// 账号缓存只保存到当前站点的浏览器数据库，不发起网络请求。
(function (root) {
  'use strict'
  let database
  function open() {
    if (database) return database
    database = new Promise((resolve, reject) => {
      if (!root.indexedDB) { reject(new Error('当前浏览器不支持账号缓存')); return }
      const request = root.indexedDB.open('xyzw-bin-accounts', 1)
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore('accounts', { keyPath: 'id' })
        store.createIndex('identity', 'identity', { unique: true })
      }
      request.onsuccess = () => {
        const db = request.result
        db.onversionchange = () => { db.close(); database = null }
        resolve(db)
      }
      request.onerror = () => { database = null; reject(new Error('浏览器无法打开账号缓存')) }
      request.onblocked = () => { reject(new Error('请关闭其他旧版游戏页面后重试缓存')) }
    })
    return database
  }
  async function transaction(mode, action) {
    const db = await open()
    return new Promise((resolve, reject) => {
      const tx = db.transaction('accounts', mode)
      let result, failure
      const complete = value => { result = value }
      const fail = error => { failure = error; tx.abort() }
      tx.oncomplete = () => resolve(result)
      tx.onerror = () => {}
      tx.onabort = () => reject(failure || new Error('账号缓存写入失败，请检查浏览器存储空间'))
      try { action(tx.objectStore('accounts'), complete, fail) }
      catch (error) { fail(error) }
    })
  }
  function canonical(value) {
    if (Array.isArray(value)) return value.map(canonical)
    if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]))
    return value
  }
  function identity(account) {
    const info = account.info
    // 有稳定身份时替换更新凭据；不解析只有官方才能解密的渠道身份。
    return JSON.stringify(canonical({ platform: account.platform, platformExt: account.platformExt,
      serverId: account.serverId ?? null,
      user: info.userId || info.id || info.userInfo || info.encryptCombUser }))
  }
  function name(value) {
    const result = String(value || '').trim()
    if (!result) throw new Error('请填写账号名称')
    if (result.length > 40) throw new Error('账号名称不能超过 40 个字符')
    return result
  }
  function metadata(record) {
    return { id: record.id, name: record.name, serverId: record.serverId,
      platformExt: record.platformExt, updatedAt: record.updatedAt }
  }
  async function list() {
    return transaction('readonly', (store, done) => {
      const request = store.getAll()
      request.onsuccess = () => done(request.result.map(metadata).sort((a, b) => b.updatedAt - a.updatedAt))
    })
  }
  async function get(id) {
    return transaction('readonly', (store, done) => {
      const request = store.get(id)
      request.onsuccess = () => done(request.result || null)
    })
  }
  async function save(account, bin, label) {
    const key = identity(account)
    const labelName = name(label)
    return transaction('readwrite', (store, done, fail) => {
      const request = store.index('identity').get(key)
      request.onsuccess = () => {
        try {
          const previous = request.result
          const random = new Uint32Array(4)
          if (!previous) root.crypto.getRandomValues(random)
          const record = { id: previous?.id || Array.from(random, part => part.toString(16).padStart(8, '0')).join(''),
            identity: key, name: previous?.name || labelName, bin: bin.slice().buffer,
            serverId: account.serverId, platformExt: account.platformExt, updatedAt: Date.now() }
          store.put(record)
          done(metadata(record))
        } catch (error) { fail(error) }
      }
    })
  }
  async function rename(id, label) {
    const nextName = name(label)
    return transaction('readwrite', (store, done, fail) => {
      const request = store.get(id)
      request.onsuccess = () => {
        try {
          const record = request.result
          if (!record) { fail(new Error('缓存账号不存在，请重新导入 BIN')); return }
          record.name = nextName
          store.put(record)
          done(metadata(record))
        } catch (error) { fail(error) }
      }
    })
  }
  root.GameLoginCache = Object.freeze({ list, get, save, rename })
})(window)

;
(function () {
  'use strict'
  if (window.GameLogin?.open) { window.GameLogin.open(); return }

  const Data = window.GameLoginData
  const Bin = window.GameLoginBin
  const Cache = window.GameLoginCache
  const NEXT_ACCOUNT = 'xyzw-bin-next-account'
  const host = document.createElement('div')
  host.id = 'xyzw-login-root'
  const root = host.attachShadow({ mode: 'open' })
  const style = document.createElement('style')
  style.textContent = ":host { all: initial; font: 14px/1.5 \"Microsoft YaHei\", system-ui, sans-serif; color: #eaf5f6; position: fixed !important; inset: 0 !important; width: 100% !important; height: 100% !important; margin: 0 !important; padding: 0 !important; border: 0 !important; background: transparent !important; overflow: visible !important; pointer-events: none !important; z-index: 2147483647 !important; }\n:host::backdrop { display: none; }\n* { box-sizing: border-box; }\n[hidden] { display: none !important; }\nbutton, input { font: inherit; }\nbutton { cursor: pointer; }\nbutton:disabled { cursor: default; opacity: .55; }\nbutton:focus-visible, input:focus-visible, summary:focus-visible, .file-pick:focus-within { outline: 2px solid #9bf1d7; outline-offset: 3px; }\nbutton { transition: background .16s, border-color .16s; }\n.panel, .launcher { pointer-events: auto; background: rgba(17, 30, 43, .76); -webkit-backdrop-filter: blur(28px) saturate(155%); backdrop-filter: blur(28px) saturate(155%); border: 1px solid rgba(220, 245, 255, .2); box-shadow: 0 22px 70px #00121c55, inset 0 1px 0 #ffffff14; }\n.panel { position: fixed; z-index: 2147483647; right: 22px; top: 22px; width: 398px; max-width: calc(100vw - 20px); max-height: calc(100dvh - 20px); border-radius: 24px; overflow: auto; scrollbar-width: thin; scrollbar-color: #9fbec94d transparent; }\n.header { display: flex; justify-content: space-between; align-items: center; padding: 23px 22px 18px; user-select: none; touch-action: none; cursor: move; border-bottom: 1px solid #d4eaff12; }\n.eyebrow { display: flex; gap: 6px; align-items: center; color: #b0c7cd; font-size: 10px; letter-spacing: 2px; margin-bottom: 5px; }\n.eyebrow::before { content: ''; width: 5px; height: 5px; border-radius: 50%; background: #9be8d0; box-shadow: 0 0 12px #9be8d055; }\n.heading { font-size: 21px; font-weight: 650; letter-spacing: 1px; }\n.icon-button { border: 1px solid #d9efff20; background: #e3f4ff0a; border-radius: 11px; width: 34px; height: 34px; color: #cde1e5; font-size: 23px; line-height: 1; }\n.icon-button:hover { background: #e3f4ff18; }\n.content { padding: 18px 22px 20px; }\n.state { display: flex; gap: 9px; align-items: flex-start; color: #bad0d6; font-size: 12px; margin-bottom: 19px; }\n.dot { flex: 0 0 6px; height: 6px; background: #91aab4; border-radius: 50%; margin-top: 6px; }\n.state[data-phase=\"loading\"] .dot { background: #f2cf92; }\n.state[data-phase=\"playing\"] .dot { background: #8fe8c6; }\n.state[data-phase=\"error\"] .dot { background: #ffb3b3; }\n.current-account { background: linear-gradient(110deg, #8de8c31c, #8dd5e408); border: 1px solid #b4f3df2b; border-radius: 16px; padding: 15px 16px; margin-bottom: 21px; }\n.current-label { color: #9dd6c7; font-size: 10px; margin-bottom: 6px; letter-spacing: 1px; }\n.account-name { font-size: 17px; font-weight: 600; overflow-wrap: anywhere; }\n.account-detail { color: #aec6cc; font-size: 11px; margin: 5px 0 13px; overflow-wrap: anywhere; }\n.current-actions { display: flex; gap: 15px; }\n.text-button { background: none; border: 0; color: #b1e9da; padding: 0; font-size: 11px; }\n.text-button:hover { color: #e6fff7; }\n.library-header { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin-bottom: 11px; }\n.section-title { margin: 0; font-size: 13px; font-weight: 600; color: #ebf6f8; }\n.count { color: #9cb7c1; font-size: 10px; background: #ffffff0a; border: 1px solid #d4eaff12; border-radius: 20px; padding: 2px 9px; }\n.saved-list { display: grid; gap: 9px; }\n.empty { padding: 23px 14px; text-align: center; border: 1px dashed #ddf5ff26; background: #d2eaff04; border-radius: 15px; margin: 0; color: #a7bec7; font-size: 12px; }\n.saved-account { background: #d5efff08; border: 1px solid #ddf5ff17; border-radius: 15px; padding: 13px 14px; }\n.saved-account.active { background: #b7f3df0d; border-color: #b7f3df3d; }\n.saved-top { display: flex; gap: 9px; align-items: center; justify-content: space-between; margin-bottom: 5px; }\n.saved-name { font-size: 13px; font-weight: 600; color: #eaf5f6; overflow-wrap: anywhere; min-width: 0; }\n.active-badge { flex-shrink: 0; font-size: 9px; color: #b9f1dd; background: #9ce9ca14; border-radius: 5px; padding: 2px 6px; }\n.account-meta { color: #9db6bf; font-size: 10px; overflow-wrap: anywhere; margin-bottom: 12px; }\n.saved-actions { display: flex; justify-content: space-between; align-items: center; gap: 10px; }\n.rename-button { color: #adc4cd; }\n.small-button { width: auto; border: 1px solid #daf5ff26; border-radius: 8px; background: #e8fbff0c; color: #dcf0f3; padding: 6px 11px; font-size: 11px; }\n.small-button:hover:not(:disabled) { background: #e8fbff1c; border-color: #b6ecd956; }\n.rename-form { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }\n.rename-form input { flex: 1 1 100%; }\n.import-box { margin-top: 17px; border: 1px solid #ddf5ff1b; border-radius: 15px; background: #d5efff04; }\n.import-box > summary { display: flex; align-items: center; gap: 8px; list-style: none; cursor: pointer; padding: 13px 14px; font-size: 12px; color: #d8eaf0; user-select: none; }\n.import-box > summary::-webkit-details-marker { display: none; }\n.plus { color: #acead6; font-size: 18px; line-height: 1; }\n.chevron { margin-left: auto; color: #8daeb9; transform: rotate(0deg); }\n.import-box[open] .chevron { transform: rotate(180deg); }\n.import-form { padding: 0 14px 14px; }\n.file-pick { position: relative; display: flex; align-items: center; gap: 12px; padding: 15px 12px; border: 1px dashed #b7e4df42; border-radius: 12px; cursor: pointer; background: #aff2dd08; margin-bottom: 13px; }\n.file-pick:hover { background: #aff2dd13; }\n.file-pick svg { width: 25px; height: 25px; flex-shrink: 0; color: #b4e2d9; }\n.file-pick input { position: absolute; width: 1px; height: 1px; overflow: hidden; opacity: 0; }\n.pick-title { color: #d6efea; font-size: 12px; }\n.pick-description { color: #90adb6; font-size: 10px; margin-top: 3px; overflow-wrap: anywhere; }\n.file-preview { color: #b8e9d9; font-size: 10px; margin: -3px 0 12px; overflow-wrap: anywhere; }\n.fields { display: grid; grid-template-columns: 1.45fr 1fr; gap: 10px; margin-bottom: 14px; }\nlabel.field { display: block; font-size: 10px; color: #a8c1c9; }\nlabel.field span { display: block; margin-bottom: 6px; }\ninput { width: 100%; min-width: 0; border: 1px solid #e2f6ff22; border-radius: 9px; padding: 9px 10px; background: #04182231; color: #edf9f9; outline: none; font-size: 12px; }\ninput::placeholder { color: #7e9da8; }\ninput:focus { border-color: #a5ebd67a; background: #04182250; }\n.primary { width: 100%; display: block; padding: 10px 14px; background: linear-gradient(115deg, #b9f1df, #8fddcc); border: 1px solid #d5fff070; color: #163d38; font-size: 12px; font-weight: 650; border-radius: 10px; box-shadow: 0 3px 17px #7ddebc12, inset 0 1px 0 #ffffff66; }\n.primary:hover:not(:disabled) { background: linear-gradient(115deg, #d0ffef, #a6eddd); }\n.feedback { color: #c2eada; font-size: 11px; line-height: 1.6; overflow-wrap: anywhere; padding: 10px 12px; background: #9eeecb0d; border: 1px solid #9eeecb20; border-radius: 10px; margin: 14px 0 0; }\n.feedback.error { color: #ffd1cc; background: #ffb8a90b; border-color: #ffb8a92b; }\n.footer { margin-top: 17px; padding-top: 13px; border-top: 1px solid #d4eaff12; color: #8eaab5; font-size: 10px; line-height: 1.7; text-align: center; }\n.launcher { position: fixed; bottom: 22px; right: 22px; z-index: 2147483647; width: 57px; height: 57px; border-radius: 19px; color: #d2f5e9; display: grid; place-content: center; gap: 3px; font-size: 10px; user-select: none; touch-action: none; }\n.launcher svg { width: 19px; height: 19px; margin: auto; }\n.launcher:hover { background: #27483fe6; border-color: #c1ffe65e; }\n@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) { .panel, .launcher { background: #172b39f2; } }\n@media (max-width: 450px) { .panel { right: 10px; top: 10px; border-radius: 21px; } .header { padding: 20px 18px 16px; } .content { padding: 16px 18px 18px; } .launcher { right: 14px; bottom: 18px; } }\n@media (prefers-reduced-motion: reduce) { button { transition: none; } }\n"
  root.appendChild(style)
  const view = document.createElement('div')
  view.innerHTML = `
    <button class="launcher" id="launcher" aria-label="打开账号面板" title="点击打开，拖动调整位置">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/></svg><span>账号</span>
    </button>
    <section class="panel" id="panel" role="dialog" aria-label="游戏账号">
      <header class="header" id="drag-handle"><div><div class="eyebrow">本地账号</div><div class="heading">游戏账号</div></div><button id="minimize" class="icon-button" aria-label="最小化账号面板" title="最小化">−</button></header>
      <div class="content">
        <div class="state" id="state" data-phase="idle" role="status"><span class="dot"></span><span id="state-text">选择缓存账号，或导入 BIN 登录</span></div>
        <div class="current-account" id="account-content" hidden>
          <div class="current-label">当前账号</div><div class="account-name" id="account-name"></div>
          <p class="account-detail" id="account-detail">正在等待官方账号验证</p>
          <div class="current-actions"><button class="text-button" id="switch-account">切换账号</button><button class="text-button" id="export-bin">导出 BIN</button></div>
        </div>
        <section id="library" aria-label="已缓存账号">
          <div class="library-header"><h2 class="section-title">已缓存账号</h2><span class="count" id="cache-count">0 个账号</span></div>
          <p class="empty" id="cache-empty">正在读取本机缓存…</p><div class="saved-list" id="cached-accounts"></div>
        </section>
        <details class="import-box" id="import-box" open>
          <summary><span class="plus" aria-hidden="true">＋</span>导入新账号<span class="chevron" aria-hidden="true">⌄</span></summary>
          <form class="import-form" id="view-import">
            <label class="file-pick">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M12 18v-6m-3 3 3-3 3 3"/></svg>
              <div><div class="pick-title">选择 BIN 文件</div><div class="pick-description" id="pick-description">点击导入，支持 .bin，可一次多选批量导入</div></div>
              <input id="login-file" type="file" accept=".bin" multiple aria-label="选择 BIN 登录文件（可多选）">
            </label>
            <p class="file-preview" id="file-preview" hidden></p>
            <div class="fields">
              <label class="field"><span>账号名称</span><input id="account-label" type="text" maxlength="40" autocomplete="off" placeholder="给账号起个名字"></label>
              <label class="field"><span>区服编号（可选）</span><input id="server-id" type="number" inputmode="numeric" min="1" step="1" placeholder="自动读取"></label>
            </div>
            <button class="primary" id="import-submit" type="submit" disabled>保存并登录</button>
          </form>
        </details>
        <p class="feedback" id="feedback" role="status" hidden></p>
        <p class="feedback error" id="cache-warning" role="status" hidden></p>
        <div class="footer">账号仅缓存在当前浏览器 · 刷新后保留</div>
      </div>
    </section>`
  root.appendChild(view)
  document.body.appendChild(host)
  const $ = id => root.getElementById(id)
  let account = null, currentBin = null, currentId = null, currentName = ''
  let selectedAccount = null, fileRevision = 0, fileReading = false
  let records = [], cacheAvailable = false, busy = false, switching = false
  let phase = 'idle', suppressClick = false, resolveAccount
  const ready = new Promise(resolve => { resolveAccount = resolve })

  function status(message, nextPhase = 'loading') {
    phase = nextPhase
    $('state-text').textContent = message
    $('state').dataset.phase = phase
  }
  function feedback(message = '', error = false) {
    $('feedback').textContent = message
    $('feedback').classList.toggle('error', error)
    $('feedback').hidden = !message
  }
  function cacheWarning(message = '') {
    $('cache-warning').textContent = message
    $('cache-warning').hidden = !message
  }
  function syncButtons() {
    $('import-submit').disabled = busy || fileReading || !selectedAccount
    $('import-submit').textContent = account ? '保存并切换账号' : '保存并登录'
    for (const id of ['login-file', 'account-label', 'server-id']) $(id).disabled = busy
    for (const button of root.querySelectorAll('.cache-login')) {
      const current = Boolean(account && button.dataset.accountId === currentId)
      button.disabled = busy || (current && phase !== 'error')
      button.textContent = current ? (phase === 'error' ? '重新登录' : '当前账号') : account ? '切换登录' : '登录此账号'
    }
  }
  function renderLibrary() {
    $('cached-accounts').replaceChildren()
    $('cache-count').textContent = records.length + ' 个账号'
    $('cache-empty').hidden = records.length > 0
    $('cache-empty').textContent = cacheAvailable ? '还没有账号，导入一次即可保存到这里' : '缓存暂不可用，可导入 BIN 临时登录'
    for (const item of records) {
      const card = document.createElement('article')
      card.className = 'saved-account' + (item.id === currentId ? ' active' : '')
      card.dataset.accountId = item.id
      const top = document.createElement('div')
      top.className = 'saved-top'
      const label = document.createElement('span')
      label.className = 'saved-name'; label.textContent = item.name
      top.appendChild(label)
      if (item.id === currentId) {
        const badge = document.createElement('span')
        badge.className = 'active-badge'; badge.textContent = '当前'
        top.appendChild(badge)
      }
      const meta = document.createElement('div')
      meta.className = 'account-meta'
      meta.textContent = [item.serverId ? '区服 ' + item.serverId : '自动选择区服', '渠道 ' + (item.platformExt || 'mix')].join(' · ')
      const actions = document.createElement('div')
      actions.className = 'saved-actions'
      const rename = document.createElement('button')
      rename.type = 'button'; rename.className = 'text-button rename-button'; rename.textContent = '重命名'
      const login = document.createElement('button')
      login.type = 'button'; login.className = 'small-button cache-login'; login.dataset.accountId = item.id
      login.addEventListener('click', () => loginCached(item.id))
      const editor = document.createElement('form')
      editor.className = 'rename-form'; editor.hidden = true
      const input = document.createElement('input')
      input.type = 'text'; input.maxLength = 40; input.value = item.name
      input.setAttribute('aria-label', '账号新名称'); input.autocomplete = 'off'
      const save = document.createElement('button')
      save.type = 'submit'; save.className = 'small-button'; save.textContent = '保存名称'
      const cancel = document.createElement('button')
      cancel.type = 'button'; cancel.className = 'small-button'; cancel.textContent = '取消'
      editor.append(input, save, cancel)
      rename.addEventListener('click', () => { input.value = item.name; editor.hidden = false; input.focus(); input.select() })
      cancel.addEventListener('click', () => { editor.hidden = true; rename.focus() })
      editor.addEventListener('submit', async event => {
        event.preventDefault(); save.disabled = true
        try {
          const renamed = await Cache.rename(item.id, input.value)
          if (currentId === renamed.id) { currentName = renamed.name; $('account-name').textContent = currentName }
          await loadLibrary()
          feedback('账号名称已保存')
        } catch (error) { feedback(error.message || '重命名失败，请重试', true) }
        finally { save.disabled = false }
      })
      actions.append(rename, login)
      card.append(top, meta, editor, actions)
      $('cached-accounts').appendChild(card)
    }
    syncButtons()
  }
  async function loadLibrary() {
    try { records = await Cache.list(); cacheAvailable = true; cacheWarning() }
    catch (error) { cacheAvailable = false; cacheWarning(error.message + '；仍可临时导入登录') }
    renderLibrary()
  }
  function validate(input) {
    const result = Data.normalize(Bin.decode(input))
    if (!result.platform) result.platform = 'hortor'
    if (!result.platformExt) result.platformExt = 'mix'
    return result
  }
  function activate(candidate, encoded, record) {
    if (account) throw new Error('请从缓存列表选择账号进行切换')
    account = candidate; currentBin = encoded; currentId = record?.id || null
    currentName = record?.name || $('account-label').value.trim() || '临时账号'
    selectedAccount = null; fileRevision++
    $('login-file').value = ''; $('account-label').value = ''; $('server-id').value = ''
    $('pick-description').textContent = '点击导入，支持 .bin 文件'
    $('file-preview').hidden = true
    $('account-content').hidden = false
    $('account-name').textContent = currentName
    $('account-detail').textContent = '正在等待官方账号验证'
    $('import-box').open = false
    status('BIN 已载入，正在加载游戏')
    renderLibrary()
    resolveAccount(account)
  }
  function queueSwitch(id) {
    if (switching) return
    try {
      sessionStorage.setItem(NEXT_ACCOUNT, id)
      switching = true
      status('正在重新加载并切换账号')
      window.location.reload()
    } catch (_) {
      throw new Error('浏览器未允许保存切换状态，请刷新后从缓存列表登录')
    }
  }
  async function loginCached(id) {
    if (busy || switching) return
    busy = true; syncButtons(); feedback()
    try {
      const record = await Cache.get(id)
      if (!record) throw new Error('缓存账号不存在，请重新导入 BIN')
      const candidate = validate(record.bin)
      const encoded = Bin.encode(candidate)
      if (account) queueSwitch(id)
      else activate(candidate, encoded, record)
    } catch (error) { feedback(error.message || '缓存账号无法读取，请重新导入 BIN', true) }
    finally { busy = false; syncButtons() }
  }
  async function acceptAccount(input, label) {
    if (busy || switching) return
    busy = true; syncButtons(); feedback()
    try {
      const candidate = validate(input)
      const serverId = $('server-id').value.trim()
      const normalized = serverId ? Data.normalize({ ...candidate, serverId }) : candidate
      const encoded = Bin.encode(normalized)
      const labelName = String(label || $('account-label').value || '').trim()
      if (!labelName || labelName.length > 40) throw new Error('请填写 1 至 40 个字符的账号名称')
      let record, cacheError
      try { record = await Cache.save(normalized, encoded, labelName); await loadLibrary() }
      catch (error) { cacheError = error; cacheAvailable = false }
      if (account) {
        if (!record) throw new Error('未能保存缓存，请刷新后重新导入要切换的 BIN')
        queueSwitch(record.id)
      } else {
        activate(normalized, encoded, record)
        if (cacheError) cacheWarning('本次可正常登录，但账号缓存未保存：' + cacheError.message)
      }
    } catch (error) { feedback(error.message || 'BIN 无法读取', true) }
    finally { busy = false; syncButtons() }
  }

  $('view-import').addEventListener('submit', event => {
    event.preventDefault()
    if (!selectedAccount) { feedback('请先选择 BIN 文件', true); return }
    acceptAccount(Bin.encode(selectedAccount))
  })
  /** 批量导入：多选 .bin，逐个校验 + 写入缓存，不触发登录 */
  async function batchImport(files) {
    fileReading = true; syncButtons(); feedback('正在批量导入 ' + files.length + ' 个账号…')
    let ok = 0
    const failed = []
    for (const file of files) {
      try {
        if (!/\.bin$/i.test(file.name)) throw new Error('不是 .bin 文件')
        if (!file.size || file.size > Bin.maxSize) throw new Error('空文件或超过 2 MB')
        const candidate = validate(await file.arrayBuffer())
        const filenameServer = file.name.match(/(?:^|bin-)(\d+)服-([0-2])-\d{6,13}-.+\.bin$/i)
        if (!candidate.serverId && filenameServer) candidate.serverId = Number(filenameServer[1]) + Number(filenameServer[2]) * 1000000
        const label = file.name.replace(/\.bin$/i, '').slice(0, 40) || '账号' + (ok + 1)
        await Cache.save(candidate, Bin.encode(candidate), label)
        ok += 1
      } catch (error) { failed.push(file.name + '：' + (error.message || error)) }
    }
    await loadLibrary()
    $('login-file').value = ''
    fileReading = false; syncButtons()
    feedback(
      '批量导入完成：成功 ' + ok + ' 个' + (failed.length ? '，失败 ' + failed.length + ' 个（' + failed.slice(0, 3).join('；') + '）' : ''),
      ok === 0 && failed.length > 0
    )
  }

  $('login-file').addEventListener('change', async () => {
    const allFiles = Array.from($('login-file').files || [])
    if (allFiles.length > 1) { await batchImport(allFiles); return }
    const file = $('login-file').files[0]
    const revision = ++fileRevision
    selectedAccount = null; fileReading = Boolean(file)
    $('file-preview').hidden = true; $('account-label').value = ''; $('server-id').value = ''
    $('pick-description').textContent = file?.name || '点击导入，支持 .bin 文件'
    syncButtons(); feedback()
    if (!file) return
    try {
      if (!/\.bin$/i.test(file.name)) throw new Error('请选择 .bin 登录文件')
      if (!file.size || file.size > Bin.maxSize) throw new Error('BIN 文件为空或超过 2 MB，请检查文件')
      const candidate = validate(await file.arrayBuffer())
      if (revision !== fileRevision) return
      const filenameServer = file.name.match(/(?:^|bin-)(\d+)服-([0-2])-\d{6,13}-.+\.bin$/i)
      if (!candidate.serverId && filenameServer) candidate.serverId = Number(filenameServer[1]) + Number(filenameServer[2]) * 1000000
      selectedAccount = candidate
      $('account-label').value = file.name.replace(/\.bin$/i, '').slice(0, 40)
      $('server-id').value = candidate.serverId || ''
      $('file-preview').textContent = '读取成功 · 渠道 ' + candidate.platformExt + ' · 确认后保存到账号列表'
      $('file-preview').hidden = false
    } catch (error) { if (revision === fileRevision) feedback(error.message || 'BIN 文件无法读取', true) }
    finally { if (revision === fileRevision) { fileReading = false; syncButtons() } }
  })
  $('export-bin').addEventListener('click', () => {
    if (!currentBin) return
    const url = URL.createObjectURL(new Blob([currentBin], { type: 'application/octet-stream' }))
    const link = document.createElement('a')
    link.href = url; link.download = currentName.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_') + '.bin'
    link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
  })
  function open() { ensureOverlay(); $('panel').hidden = false; $('launcher').hidden = false; clampPosition($('panel')) }
  function minimize() { $('panel').hidden = true; $('launcher').hidden = false; $('launcher').focus() }
  $('minimize').addEventListener('click', minimize)
  $('launcher').addEventListener('click', () => { if (!suppressClick) open() })
  $('panel').addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); minimize() } })
  $('switch-account').addEventListener('click', () => { open(); $('library').scrollIntoView({ block: 'nearest' }); feedback('选择下方缓存账号即可切换，也可导入新的 BIN') })

  function clampPosition(element) {
    const box = element.getBoundingClientRect()
    element.style.left = Math.max(8, Math.min(box.left, innerWidth - box.width - 8)) + 'px'
    element.style.top = Math.max(8, Math.min(box.top, innerHeight - Math.min(box.height, innerHeight - 16) - 8)) + 'px'
    element.style.right = 'auto'
  }
  function draggable(handle, element) {
    let drag = null
    handle.addEventListener('pointerdown', event => {
      if (event.button !== 0 || event.target.closest('button') && handle !== element) return
      const box = element.getBoundingClientRect()
      drag = { x: event.clientX, y: event.clientY, left: box.left, top: box.top, moved: false }
      handle.setPointerCapture(event.pointerId)
    })
    handle.addEventListener('pointermove', event => {
      if (!drag) return
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y
      if (Math.abs(dx) + Math.abs(dy) > 5) drag.moved = true
      if (!drag.moved) return
      element.style.left = drag.left + dx + 'px'; element.style.top = drag.top + dy + 'px'; element.style.right = 'auto'
      clampPosition(element)
    })
    const end = () => {
      if (!drag) return
      if (drag.moved && handle === element) { suppressClick = true; setTimeout(() => { suppressClick = false }, 0) }
      drag = null
    }
    handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', end)
  }
  draggable($('drag-handle'), $('panel')); draggable($('launcher'), $('launcher'))
  window.addEventListener('resize', () => { for (const id of ['panel', 'launcher']) if (!$(id).hidden) clampPosition($(id)) })
  function ensureOverlay() {
    const fullscreen = document.fullscreenElement || document.webkitFullscreenElement
    const parent = fullscreen && fullscreen.tagName !== 'CANVAS' ? fullscreen : document.body
    if (host.parentNode !== parent) parent.appendChild(host)
    if (typeof host.showPopover === 'function') {
      host.setAttribute('popover', 'manual')
      if (host.matches(':popover-open')) host.hidePopover()
      try { host.showPopover() } catch (_) { host.removeAttribute('popover') }
    }
  }
  for (const type of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(type, () => { ensureOverlay(); clampPosition($('panel')); clampPosition($('launcher')) })

  const installed = new WeakSet()
  function installPlatform(requireGame) {
    const prototype = requireGame('platform-h5').PlatformH5.prototype
    if (installed.has(prototype)) return
    const delegate = window.o4e?.HttpDelegate?.prototype
    const signals = requireGame('GlobalSignal').GlobalSignal
    const statePrototype = requireGame('StateMachine').StateMachine.prototype
    if (!delegate || typeof delegate.sendAsync !== 'function') throw new Error('当前游戏版本缺少官方认证接口')
    prototype.login = function () {
      status(account ? '正在加载游戏' : '选择缓存账号或导入 BIN 后登录', account ? 'loading' : 'idle')
      if (!account) open()
      return ready.then(value => value.info)
    }
    const send = delegate.sendAsync
    // 沿用游戏认证流程，只补充用户选中的 BIN 账号参数。
    delegate.sendAsync = function (request) {
      const command = String(request?.cmd || '').toLowerCase().replace(/[_/]/g, '')
      if (account && /(?:authuser|serverlist)$/.test(command)) request.params = Data.authParams(account, request.params || {})
      return send.apply(this, arguments)
    }
    signals.EventLogin.on(function (_, role) {
      if (!role) return
      $('account-detail').textContent = [role.name, role.serverName, role.roleId ? 'ID ' + role.roleId : ''].filter(Boolean).join(' · ')
      status('账号验证通过，正在进入游戏')
      renderLibrary()
    })
    // 登录成功后保留面板（不再自动收起），需要收起时点右上角「−」
    signals.EventEnterGame.on(function () { status('游戏已登录', 'playing'); renderLibrary() })
    const transition = statePrototype.transition
    statePrototype.transition = function (next) {
      if (next === 'LoadingError') window.GameLogin.reportError(new Error('游戏登录或加载失败；如 BIN 已过期，请重新导入，也可切换其他账号'))
      return transition.apply(this, arguments)
    }
    installed.add(prototype)
  }
  window.GameLogin = {
    installPlatform, open, minimize, submit: acceptAccount,
    getStatus() { return { phase, hasAccount: Boolean(account), binReady: Boolean(currentBin), cachedAccounts: records.length, currentAccountId: currentId, cacheAvailable, switching } },
    exportBin() { return currentBin ? currentBin.slice() : null },
    reportError(error) {
      const message = error?.message || '游戏加载失败'
      if (phase === 'error' && $('state-text').textContent === message) return
      status(message, 'error'); feedback(message, true); renderLibrary(); open()
    }
  }
  ensureOverlay()
  ;(async () => {
    await loadLibrary()
    $('import-box').open = records.length === 0
    let next
    try { next = sessionStorage.getItem(NEXT_ACCOUNT); sessionStorage.removeItem(NEXT_ACCOUNT) } catch (_) {}
    if (next) await loginCached(next)
  })()
})()
