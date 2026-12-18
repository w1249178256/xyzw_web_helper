import { isSameGameValue } from "../../utils/gameValue.js";
import { HERO_DICT } from "../../utils/HeroList.js";

// 详情和汇总用同一套孔位及红淬判定，缺项只影响对应装备。
export function equipmentSlots(equipment) {
  return Object.values(equipment ?? {}).map((item) =>
    Object.values(item?.quenches ?? {})
      .filter(Boolean)
      .map((slot) => isSameGameValue(slot.colorId, 6)),
  );
}

export function getHeroInfo(heroes) {
  const heroList = [];
  let redCount = 0;
  let holeCount = 0;
  if (heroes && typeof heroes === "object") {
    Object.values(heroes).forEach((hero, index) => {
      if (!hero || typeof hero !== "object") return;
      const info = HERO_DICT[hero.heroId];
      const slots = equipmentSlots(hero.equipment).flat();
      const red = slots.filter(Boolean).length;
      redCount += red;
      holeCount += slots.length;
      heroList.push({
        heroId: hero.heroId || `unknown_${index}`,
        artifactId: hero.artifactId || "",
        power: hero.power || 0,
        star: hero.star || 0,
        equipment: hero.equipment,
        heroName: hero.heroName || info?.name || `未知武将_${index}`,
        heroAvate: hero.heroAvate || info?.avatar || "",
        level: hero.level || 0,
        hole: slots.length,
        red,
        HolyBeast: hero.hB?.active === true,
        HBlevel: hero.hB?.order || 0,
        skillList: hero.skillList || [],
        attributeList: hero.attributeList || [],
        battleTeamSlot: hero.battleTeamSlot,
      });
    });
  }
  heroList.sort((a, b) => a.battleTeamSlot - b.battleTeamSlot);
  return { redCount, holeCount, heroList };
}
