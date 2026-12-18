import html2canvas from "html2canvas";
import { ref, shallowRef } from "vue";
import { downloadCanvasAsImage } from "../../utils/imageExport.js";

export function useRankImageExport(
  message,
  render = html2canvas,
  download = downloadCanvasAsImage,
) {
  const table = shallowRef(null);
  const exporting = ref(false);

  async function exportImage(filename) {
    if (exporting.value) return;
    const target = table.value;
    if (!target) {
      message.error("没有可导出的榜单");
      return;
    }
    exporting.value = true;
    try {
      const width = target.scrollWidth;
      const canvas = await render(target, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#ffffff",
        logging: false,
        width,
        // 在克隆表格中展开滚动区域，让截图高度按实际内容计算。
        onclone(_document, clone) {
          Object.assign(clone.style, {
            flex: "none",
            height: "auto",
            width: `${width}px`,
            overflow: "visible",
          });
          clone.scrollTop = 0;
          clone.scrollLeft = 0;
          const header = clone.querySelector(".table-header");
          if (header) header.style.position = "static";
        },
      });
      download(canvas, filename);
      message.success("榜单图片已生成");
    } catch {
      message.error("导出图片失败，请重试");
    } finally {
      exporting.value = false;
    }
  }

  return { table, exporting, exportImage };
}
