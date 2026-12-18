// 兼容原来的本地时间格式（例如 2026_9_4_9_5），不能直接按字符串排序。
function minuteOrder(value) {
  if (!/^\d{4}(?:_\d{1,2}){4}$/.test(value)) return -1;
  return value.split("_").reduce((time, part) => time * 100 + Number(part), 0);
}

export const scheduleKey = (id) => `lastTaskExecution_${id}`;

// 同一对象仓库的读写事务会串行运行。只在 get 成功后检查计划和写入标记，
// 此时已获得事务的独占访问权。事务完成前不启动任务。
function claimWithDatabase(indexedDB, key, minute, claim) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("xyzw_schedule_claims", 1);
    let blocked = false;
    open.onblocked = () => {
      blocked = true;
      reject(new Error("定时任务去重数据库被占用"));
    };
    open.onerror = () => reject(open.error);
    open.onupgradeneeded = () => open.result.createObjectStore("minutes");
    open.onsuccess = () => {
      const db = open.result;
      try {
        if (blocked) return;
        const tx = db.transaction("minutes", "readwrite");
        const store = tx.objectStore("minutes");
        const previous = store.get(key);
        let claimed = false;
        let failure;
        tx.oncomplete = () => resolve(claimed);
        tx.onabort = () =>
          reject(failure ?? tx.error ?? new Error("定时任务去重事务中断"));
        previous.onsuccess = () => {
          try {
            claimed = claim(previous.result);
            if (claimed) store.put(minute, key);
          } catch (error) {
            failure = error;
            tx.abort();
          }
        };
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

export function claimScheduleMinute(
  { storage, id, minute, signal, isCurrent },
  platform = globalThis,
) {
  const key = scheduleKey(id);
  const order = minuteOrder(minute);
  function claim(previous) {
    if (signal.aborted || !isCurrent()) return false;
    if (
      minuteOrder(previous) >= order ||
      minuteOrder(storage.getItem(key)) >= order
    )
      return false;
    storage.setItem(key, minute);
    return true;
  }

  // 锁以计划为单位，迟到的旧分钟不能回写覆盖新分钟。执行任务不占锁。
  const locks = platform.navigator?.locks;
  if (locks?.request) return locks.request(key, { signal }, () => claim());
  if (platform.indexedDB)
    return claimWithDatabase(platform.indexedDB, key, minute, claim);
  // 非浏览器下的内存队列在一个 JS 线程中同步检查和写入。
  if (!platform.window) return claim();
  throw new Error("浏览器无法跨页去重，已跳过本次自动任务");
}
