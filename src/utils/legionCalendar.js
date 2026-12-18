// 每月第四个周日一定在 22 到 28 日之间，时间按本地分钟计算，含结束分钟。
export function isNowInLegionWarTime(now = new Date()) {
  const minute = now.getHours() * 60 + now.getMinutes();
  if (minute < 19 * 60 + 55) return false;
  if (now.getDay() === 6) return minute <= 21 * 60;
  return (
    now.getDay() === 0 &&
    now.getDate() >= 22 &&
    now.getDate() <= 28 &&
    minute <= 21 * 60 + 30
  );
}
// 地图只在前四个周六和月赛期间开放。
export function isLegionWarAccessible(now = new Date()) {
  return now.getDate() <= 28 && isNowInLegionWarTime(now);
}
