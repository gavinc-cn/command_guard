# opencode-command-guard

OpenCode 插件：当 OpenCode 执行 `ssh` 或 `python` 命令时，自动判断命令是否为只读操作。

- 只读命令 → 自动 `allow`
- 非只读或无法判断 → `ask`

## 安装

1. 克隆本仓库到 OpenCode 全局插件目录：

```bash
mkdir -p ~/.config/opencode/plugin
ln -s "$(pwd)" ~/.config/opencode/plugin/opencode-command-guard
```

2. 编译插件：

```bash
npm install
npm run build
```

3. 在 `~/.config/opencode/opencode.json` 中引用：

```json
{
  "plugins": [
    "file:///Users/<name>/.config/opencode/plugin/opencode-command-guard/dist/index.js"
  ]
}
```

## 配置

复制 `opencode.json.example` 为 `~/.config/opencode/plugin/opencode-command-guard/config.json` 并按需修改。

## 规则说明

- `ssh host cat file` → allow
- `ssh host` / `ssh host rm file` → ask
- `python --version` → allow
- `python -c "print(1+1)"` → allow
- `python -c "open('f','w')"` → ask
- `python script.py` → LLM 兜底判断

## 开发

```bash
npm test
npm run build
```
