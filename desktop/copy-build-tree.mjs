import fs from "node:fs/promises";
import path from "node:path";

// Apply the same exclusions to build inputs and to the packaged output.
export function copyBuildTree(source, destination) {
  return fs.cp(source, destination, {
    recursive: true,
    async filter(file) {
      const name = path.basename(file);
      if (
        /^(?:\.env(?:\..*)?|xyzw_data|accounts_backup\.json|.*\.(?:token|bin))$/i.test(
          name,
        )
      )
        return false;
      return !(await fs.lstat(file)).isSymbolicLink();
    },
  });
}
