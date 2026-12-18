const fields = [
  [0, 59, "分钟"],
  [0, 23, "小时"],
  [1, 31, "日期"],
  [1, 12, "月份"],
  [0, 7, "星期"],
];

// 输入可能来自旧备份，先校验边界和步长，再展开数字，避免无界循环。
function parseField(field, min, max, name) {
  const values = new Set();
  const specials = [];
  const fail = (reason) => ({ valid: false, message: `${name}字段${reason}` });
  if (!field || typeof field !== "string") return fail("不能为空");
  const isDate = min === 1 && max === 31;
  const isWeekday = min === 0 && max === 7;
  if (field === "?" && (isDate || isWeekday))
    return { valid: true, values: [], specials };
  for (const token of field.split(",")) {
    if (isDate && token === "L") {
      specials.push((date, last) => date.getDate() === last);
      continue;
    }
    if (isDate && /^\d+W$/.test(token)) {
      const day = Number(token.slice(0, -1));
      if (day < 1 || day > 31) return fail("工作日格式错误");
      specials.push(
        (date) =>
          date.getDate() ===
          getNearestWeekday(date.getFullYear(), date.getMonth() + 1, day),
      );
      continue;
    }
    const weekday = isWeekday && /^(\d+)(?:L|#([1-5]))$/.exec(token);
    if (weekday && Number(weekday[1]) <= 7) {
      const target = Number(weekday[1]) % 7;
      const nth = Number(weekday[2]);
      specials.push(
        (date, last) =>
          date.getDay() === target &&
          (nth
            ? Math.ceil(date.getDate() / 7) === nth
            : date.getDate() + 7 > last),
      );
      continue;
    }
    const match = /^(\*|\d+)(?:-(\d+))?(?:\/(\d+))?$/.exec(token);
    if (!match || (match[1] === "*" && match[2])) return fail("格式错误");
    const [, first, last, stride] = match;
    const start = first === "*" ? min : Number(first);
    const end = last ? Number(last) : first === "*" || stride ? max : start;
    const step = Number(stride ?? 1);
    if (!Number.isSafeInteger(step) || step < 1)
      return fail("步长必须是正整数");
    if (start < min || end > max || start > end)
      return fail(`范围必须在${min}-${max}之间，且开始值小于等于结束值`);
    for (let i = start; i <= end; i += step) values.add(i);
  }
  return { valid: true, values: [...values].sort((a, b) => a - b), specials };
}

export function parseCronField(field, min, max) {
  return parseField(field, min, max).values ?? [];
}

export function validateCronField(field, min, max, fieldName) {
  const result = parseField(field, min, max, fieldName);
  return result.valid ? { valid: true } : result;
}

const getNearestWeekday = (year, month, targetDay) => {
  const lastDayOfMonth = new Date(year, month, 0).getDate();
  const day = Math.min(targetDay, lastDayOfMonth);

  const date = new Date(year, month - 1, day);
  const dayOfWeek = date.getDay();

  // 如果是周六 (6)，尝试前一天 (周五)
  if (dayOfWeek === 6) {
    if (day > 1) return day - 1;
    // 如果是1号周六，只能往后推到3号周一
    return day + 2;
  }

  // 如果是周日 (0)，尝试后一天 (周一)
  if (dayOfWeek === 0) {
    if (day < lastDayOfMonth) return day + 1;
    // 如果是最后一天周日，只能往前推到前一个周五
    return day - 2;
  }

  return day;
};

// 预览、倒计时、触发共用同一个日期谓词。日期与星期都指定时取并集。
function compileCron(expression) {
  if (typeof expression !== "string" || !expression.trim())
    return { valid: false, message: "Cron表达式不能为空" };
  const parts = expression.trim().split(/\s+/);
  if (parts.length !== fields.length)
    return {
      valid: false,
      message: "Cron表达式必须包含5个字段：分 时 日 月 周",
    };
  const parsed = fields.map((field, i) => parseField(parts[i], ...field));
  const invalid = parsed.find((field) => !field.valid);
  if (invalid) return invalid;
  const [minutes, hours, days, months, weekdays] = parsed;
  const anyDate = ["*", "?"].includes(parts[2]);
  const anyWeekday = ["*", "?"].includes(parts[4]);
  const matchesDate = (date) => {
    if (!months.values.includes(date.getMonth() + 1)) return false;
    if (anyDate && anyWeekday) return true;
    const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    if (
      !anyDate &&
      (days.values.includes(date.getDate()) ||
        days.specials.some((test) => test(date, last)))
    )
      return true;
    return (
      !anyWeekday &&
      (weekdays.values.includes(date.getDay()) ||
        (date.getDay() === 0 && weekdays.values.includes(7)) ||
        weekdays.specials.some((test) => test(date, last)))
    );
  };
  return {
    valid: true,
    message: "Cron表达式格式正确",
    minutes: minutes.values,
    hours: hours.values,
    matchesDate,
  };
}

export function validateCronExpression(expression) {
  const { valid, message } = compileCron(expression);
  return { valid, message };
}

export function matchesCronExpression(expression, now = new Date()) {
  const cron = compileCron(expression);
  return (
    cron.valid &&
    cron.minutes.includes(now.getMinutes()) &&
    cron.hours.includes(now.getHours()) &&
    cron.matchesDate(now)
  );
}

// 按日跳过不匹配的日期，只有匹配日才枚举允许的时分。闰日最长可能相隔八年。
function nextRuns(cron, count, after) {
  const runs = [];
  if (!cron.valid || !Number.isSafeInteger(count) || count <= 0) return runs;
  const day = new Date(after);
  day.setHours(0, 0, 0, 0);
  let lastYear = day.getFullYear() + 8;
  for (; day.getFullYear() <= lastYear; day.setDate(day.getDate() + 1)) {
    if (!cron.matchesDate(day)) continue;
    for (const hour of cron.hours) {
      for (const minute of cron.minutes) {
        const candidate = new Date(day);
        candidate.setHours(hour, minute, 0, 0);
        // 跳过夏令时切换中不存在的本地时刻。
        if (
          candidate <= after ||
          candidate.getHours() !== hour ||
          candidate.getMinutes() !== minute
        )
          continue;
        runs.push(candidate);
        if (runs.length === count) return runs;
        lastYear = day.getFullYear() + 8;
      }
    }
  }
  return runs;
}

export function calculateNextRuns(
  minute,
  hour,
  day,
  month,
  weekday,
  count = 5,
  after = new Date(),
) {
  const cron = compileCron([minute, hour, day, month, weekday].join(" "));
  return nextRuns(cron, count, after).map((date) =>
    date.toLocaleString("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }),
  );
}

export function normalizeDailyTime(value) {
  if (typeof value !== "string" || !/^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(value))
    return null;
  return value.padStart(5, "0");
}

export function calculateNextExecutionTime(task, after = new Date()) {
  if (task.runType === "cron")
    return nextRuns(compileCron(task.cronExpression), 1, after)[0] ?? null;
  const time = normalizeDailyTime(task.runTime);
  if (task.runType !== "daily" || !time) return null;
  const [hour, minute] = time.split(":").map(Number);
  return (
    nextRuns(
      {
        valid: true,
        hours: [hour],
        minutes: [minute],
        matchesDate: () => true,
      },
      1,
      after,
    )[0] ?? null
  );
}

export const formatTimeDifference = (ms) => {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  const remainingHours = hours % 24;
  const remainingMinutes = minutes % 60;
  const remainingSeconds = seconds % 60;

  let result = "";
  if (days > 0) result += `${days}天`;
  if (remainingHours > 0 || days > 0) result += `${remainingHours}小时`;
  if (remainingMinutes > 0 || remainingHours > 0 || days > 0)
    result += `${remainingMinutes}分`;
  result += `${remainingSeconds}秒`;

  return result;
};
