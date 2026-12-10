/**
 * 火山工程骨架模板（纯函数）。
 */

/** 生成最小可用的 .vprj 内容 */
export function projectFileTemplate(projectName: string, sourceFiles: string[] = ['src\\main.wsv']): string {
  const fileLines = sourceFiles
    .map((file, i) => `        file${i + 1}.file_name = "${file.replace(/\\/g, '\\\\')}"`)
    .join('\n');

  return `doc_format_version = 1
project_identifier = "wutao.vproject.pc.win.1"

root_filter
{
    files
    {
${fileLines}
        num_files = ${sourceFiles.length}
    }

    name = ${projectName}
    type = project
}

settings.project.auto_support_high_dpi = true
`;
}

/** 生成解决方案文件（.vsln）内容 */
export function solutionFileTemplate(solutionName: string, projects: string[]): string {
  const filters = projects
    .map(
      (p, i) => `        filter${i + 1}
        {
            build_order = ${i}
            project_file_name = "${p.replace(/\\/g, '\\\\')}"
            projects_dependent
            type = project
        }`,
    )
    .join('\n\n');

  return `doc_format_version = 1
name = ${solutionName}

root_filter
{
    child_filter
    {
${filters}

        num_child_filters = ${projects.length}
    }

    name = root
}
`;
}
