<template>
  <div class="home-page">
    <header>
      <div class="brand">
        <img src="/icons/xiaoyugan.png" width="40" height="40" alt="" /> XYZW
      </div>
      <nav>
        <router-link to="/changelog">更新日志</router-link><ThemeToggle />
      </nav>
    </header>
    <main>
      <section>
        <p class="eyebrow">咸鱼之王 · 游戏助手</p>
        <h1>管理多个账号，<br /><em>日常一目了然。</em></h1>
        <p class="summary">
          按分组整理账号，查看每日任务进度，集中安排批量任务。换设备时，可从备份恢复账号和配置。
        </p>
        <router-link to="/tokens" class="start"
          >进入账号管理 <n-icon size="22"><ArrowForward /></n-icon
        ></router-link>
      </section>
      <aside aria-label="功能概览">
        <svg class="orbit" viewBox="0 0 400 400" aria-hidden="true">
          <circle cx="200" cy="200" r="185" />
          <circle cx="200" cy="200" r="141" />
          <circle cx="200" cy="200" r="97" />
        </svg>
        <div v-for="feature in features" :key="feature.title" class="feature">
          <span
            ><n-icon size="24"><component :is="feature.icon" /></n-icon
          ></span>
          <div>
            <h2>{{ feature.title }}</h2>
            <p>{{ feature.detail }}</p>
          </div>
        </div>
      </aside>
    </main>
  </div>
</template>
<script setup>
import {
  ArrowForward,
  CalendarOutline,
  LayersOutline,
  PeopleOutline,
} from "@vicons/ionicons5";
const features = [
  {
    icon: PeopleOutline,
    title: "账号分组",
    detail: "筛选、排序，快速找到角色",
  },
  {
    icon: CalendarOutline,
    title: "每日任务",
    detail: "区分未完成、待领奖和已领奖",
  },
  {
    icon: LayersOutline,
    title: "批量日常",
    detail: "复用任务模板，设置执行时间",
  },
];
</script>
<style scoped>
.home-page {
  min-height: 100dvh;
  background: linear-gradient(
    145deg,
    var(--bg-primary) 20%,
    var(--bg-secondary)
  );
  padding: 0 6vw;
}
header,
main {
  width: 100%;
  max-width: 1120px;
  margin: auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
header {
  height: 88px;
}
.brand,
nav,
.start {
  display: inline-flex;
  gap: 12px;
  align-items: center;
}
.brand {
  font-size: 23px;
  font-weight: 800;
  letter-spacing: 0.05em;
}
nav a {
  color: var(--text-secondary);
  font-size: 15px;
}
nav a:hover {
  color: var(--primary-color);
}
main {
  min-height: calc(92dvh - 88px);
  gap: 5vw;
  padding: 50px 0 100px;
}
section {
  flex: 1.2;
}
.eyebrow {
  font-size: 16px;
  font-weight: 600;
  color: var(--primary-color);
  letter-spacing: 0.12em;
}
h1 {
  font-size: clamp(40px, 4.7vw, 66px);
  line-height: 1.23;
  letter-spacing: -0.035em;
  margin: 20px 0 24px;
  font-weight: 800;
}
em {
  font-style: normal;
  color: var(--primary-color);
}
.summary {
  font-size: 17px;
  line-height: 1.9;
  max-width: 455px;
  color: var(--text-secondary);
}
.start {
  margin-top: 36px;
  background: #405ad6;
  color: #fff;
  border-radius: 12px;
  padding: 15px 24px;
  gap: 22px;
  font-weight: 600;
  box-shadow: 0 6px 16px #405ad62b;
}
.start:hover {
  background: #3048c0;
}
aside {
  flex: 1;
  position: relative;
  isolation: isolate;
  display: grid;
  gap: 18px;
  padding: 50px 0;
  background: radial-gradient(
    closest-side,
    var(--primary-color-light),
    transparent
  );
}
.orbit {
  position: absolute;
  z-index: -1;
  inset: 0;
  width: 100%;
  height: 100%;
  transform: scale(1.2);
  fill: none;
  stroke: var(--primary-color);
  stroke-opacity: 0.2;
}
.feature {
  width: 82%;
  display: flex;
  align-items: center;
  gap: 18px;
  background: var(--bg-primary);
  border-radius: 18px;
  padding: 22px 24px;
  border: 1px solid var(--border-light);
  box-shadow: 0 12px 32px #1f35700d;
}
.feature:nth-of-type(2) {
  justify-self: end;
}
.feature span {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: 14px;
  background: var(--primary-color-light);
  color: var(--primary-color);
  flex-shrink: 0;
}
.feature:nth-of-type(2) span {
  background: #daf5ed;
  color: #107961;
}
.feature:last-child span {
  background: #fff0d9;
  color: #ad5e11;
}
h2 {
  font-size: 17px;
  font-weight: 650;
  margin-bottom: 4px;
}
.feature p {
  font-size: 14px;
  color: var(--text-secondary);
}
@media (max-width: 840px) {
  header {
    height: 68px;
  }
  main {
    display: block;
    max-width: 500px;
    padding: 54px 0;
  }
  .summary {
    font-size: 16px;
  }
  .brand {
    font-size: 19px;
    gap: 6px;
  }
  .brand img {
    width: 32px;
  }
  aside {
    margin-top: 50px;
    gap: 12px;
    padding: 0;
  }
  .feature {
    width: 100%;
    padding: 16px;
  }
  .orbit {
    display: none;
  }
  .start {
    margin-top: 24px;
  }
  h1 {
    font-size: clamp(32px, 9vw, 46px);
  }
}
</style>
