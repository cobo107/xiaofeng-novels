# 萧风书房 · 原创小说与有声书总站

线上访问：`https://cobo107.github.io/xiaofeng-novels/`

## 架构说明

- **轻量主站**：本仓库仅存放网页、书架清单（`data/books.json`）、每部作品元数据（`books/<slug>/book.json`）、封面图及轻量电子书文本，避免触碰 GitHub Pages 单仓库 1 GB 容量建议上限。
- **音频分仓托管**：每部完整配乐有声书的 MP3 独立存放于各自的音频仓库（如《潮落旧檐》位于 `cobo107/chaoluo-jiuyan`），主站通过 `audioBaseUrl` 同域直连播放，无跨域问题。

## 后续上架新小说 / 新有声书步骤

1. 在 `books/<新作品英文名>/` 下放置 `cover.jpg` 和 `book.json`（如需网页分章阅读，可把章节 `.md` 放进同目录并在 `book.json` 里填写 `readerChapters`）。
2. 若有完整有声书 MP3，新建一个公开音频仓库（如 `cobo107/<slug>-audio`）开启 GitHub Pages，把它的 Pages 网址填进 `book.json` 的 `audioBaseUrl`。
3. 在 `data/books.json` 的 `books` 数组中追加一条作品卡片记录。
4. `git add . && git commit -m "上架新作品" && git push`，约 1 分钟后自动生效。
