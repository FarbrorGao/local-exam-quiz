#!/usr/bin/env python3
"""
bundle.py — 生成 Obsidian 插件单文件 main.js

main.js 是 Obsidian 实际加载的文件，必须是单文件版（core 已内联）。
改完源码（core.js 或 main.src.js）后，在本目录运行：

    python3 bundle.py

脚本读取 core.js + main.src.js，组合生成新的 main.js，
写盘前先用 node --check 校验语法。改源码后必须重跑本脚本，否则
开发改动不会出现在 Obsidian 实际加载的 main.js 里。
"""
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "main.js"


def read_lines(name):
    return (ROOT / name).read_text(encoding="utf-8").splitlines()


def main():
    core = read_lines("core.js")
    src = read_lines("main.src.js")

    # core.js 的导出行 module.exports={...}; 替换为闭包内的 return {...};
    export = [l for l in core if l.startswith("module.exports=")]
    if len(export) != 1:
        sys.exit("core.js 应恰好有一行 module.exports=…")
    body = export[0][len("module.exports="):]
    if not body.endswith(";"):
        sys.exit("core.js 的 module.exports 行必须以分号结尾")
    core_src = [l for l in core if l != export[0]]

    # main.src.js 去掉 require('./core') 一行（第 1 行 require('obsidian') 保留）
    src_src = [l for l in src if not l.startswith("const C=require('./core')")]
    if "require('obsidian')" not in src_src[0]:
        sys.exit("main.src.js 第 1 行应为 require('obsidian')")

    out = "\n".join(
        [
            src_src[0],     # require('obsidian') 保持不变
            "const C=(()=>{",
            *core_src,      # core 源码（不含导出行）
            f"return {body[:-1]};",
            "",
            "})();",
            *src_src[1:],   # 插件主体其余部分
        ]
    ) + "\n"

    # 语法校验通过后才写盘
    f = tempfile.NamedTemporaryFile("w", suffix=".js", delete=False)
    try:
        f.write(out)
        f.close()
        try:
            r = subprocess.run(["node", "--check", f.name], capture_output=True, text=True)
        except FileNotFoundError:
            r = None
            print("警告：未找到 node，已跳过语法校验")
        if r is not None and r.returncode != 0:
            sys.exit("node --check 失败：\n" + r.stderr)
        OUT.write_text(out, encoding="utf-8")
    finally:
        Path(f.name).unlink(missing_ok=True)

    print(f"OK：已生成 {OUT.name}（{len(out.splitlines())} 行）")
    print("提醒：改源码后重跑 python3 bundle.py 才会生效")


if __name__ == "__main__":
    main()
