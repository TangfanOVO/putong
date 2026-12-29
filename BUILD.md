# 从源码构建扑通

以下命令在仓库根目录运行。构建脚本使用 Python 3.9 或更新版本的标准库。网页和桌面端共用同一份离线场景。

## 共用播放器

```sh
python3 web/build.py
```

打开 `dist/scene.html` 即可调试。修改着色器、交互、音效或动效后重新运行此命令。浏览器支持 WebGL 2 时直接渲染蒙皮网格，否则使用预渲染动作帧。

运行 `python3 web/build.py --site` 还会生成 `dist/site`。把其中的 `index.html`、`.nojekyll` 和 `assets` 放到 `gh-pages` 分支根目录即可发布在线试玩页。独立 HTML 仍可离线打开。

`web/assets/rig.gz` 是播放器用的压缩几何和骨架动画数据，二进制字段见 `web/play.js` 的 unpackScene 函数。`motions.bin` 保存连续短跳和转身。动作索引、取景和骨架信息在 `scene.json`。重新构建不依赖 Blender。

`web/pup.js` 在同一套骨架上生成雪团的网格、毛色和表情，`web/partners.js` 负责切换海豹。雪团的备用帧图使用 `harp-` 前缀。构建两种海豹不需要额外下载模型。

在线版首屏内嵌 `entry.webp`、`coat.webp` 和 `compact.py` 从同一只海豹生成的轻量模型。WebGL 2 可用时，首个 HTML 就能播放全部 17 个动作。精细模型在后台载入，失败时继续使用轻量模型。省流量模式会跳过精细模型。试玩按钮单独使用 `controls.webp`。逐帧浏览和没有 WebGL 2 的设备仍会读取完整帧图。

跟随时的扭头和侧身由 `web/steering.js` 驱动，`web/play.js` 在骨架蒙皮后沿前胸到头部平滑弯曲。需要 WebGL 2。预渲染模式保留原有 16 个方向。

构建后，可在下方动作 GIF 使用的 Chrome 和 Playwright 环境里运行 `node web/check-steering.cjs`。测试模拟 WebView2 的输入，检查两种海豹、三种尺寸、不同帧率下的转向和急停。它不会接管鼠标，也不会安装桌面应用。

以下步骤仅用于重新生成斑海豹花纹、动作预览和分享图。花纹生成需要 `cwebp`，其余两张图沿用下文动作 GIF 的 Chrome 环境。

```sh
python3 web/bake_coat.py
python3 web/build.py
node web/gallery.cjs dist/scene.html web/assets site
python3 web/build.py --site
```

## macOS

在装有 Xcode 命令行工具、macOS 14 或更新版本的 Apple 芯片 Mac 上运行。

```sh
bash Mac/build.sh
dist/扑通.app/Contents/MacOS/Putong --self-test
```

脚本编译 Swift，加入播放器、图标和许可，做本地签名，生成 `dist/扑通.app` 与 `dist/扑通·Mac.zip`。自测期间不会接收真实鼠标输入。

## Windows x64

在有 .NET Framework 4.8、Edge WebView2 运行时和 Python 的 Windows 系统上运行。以下是 PowerShell 命令。准备脚本先核对 NuGet 包的 SHA-256，再提取绑定库、加载器以及对应的许可文本。

```powershell
python web/build.py
$pkg = 'microsoft.web.webview2.1.0.3650.58.nupkg'
Invoke-WebRequest "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.3650.58/$pkg" -OutFile $pkg
python Windows/package.py build-win --prepare $pkg
.\build-win\build.cmd
python Windows/package.py build-win
```

发布文件为 `dist\Putong-Windows-x64.exe`。自测请从这个目录运行，确认旁边没有 DLL。测试时保持当前桌面窗口位置不变，以便比较海豹出现前后的系统鼠标命中结果。

```powershell
$p = Start-Process -FilePath .\dist\Putong-Windows-x64.exe -ArgumentList '--self-test' -Wait -PassThru
$p.ExitCode
Get-Content .\dist\self-test.txt -Tail 10
```

退出码应为 0，日志最后一行应为 PASS。自测包括按键组合、拖动、滚动、睡眠、像素透明度和两次系统命中检测。自测还会在独立的隐藏 WebView 中分别打开斑海豹和雪团的离线试玩入口，检查品种、试玩页和动作表，并模拟系统无法打开文件或浏览器的情况。测试不会启动默认浏览器或点击其他程序。验收数据保存在 dist 下，分发时只需复制 exe。

## 动作 GIF

需要 Node.js、playwright-core、Chrome 和 FFmpeg。在 macOS 上渲染时使用苹方。下面的帧序列来自实时 3D 模型。

```sh
npm install --prefix build-reel playwright-core
export NODE_PATH="$PWD/build-reel/node_modules"
export CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
node web/gallery.cjs dist/scene.html build-reel/frames
ffmpeg -framerate 20 -i build-reel/frames/%04d.png -filter_complex '[0:v]fps=15,scale=360:-2:flags=lanczos,split[v][p];[p]palettegen=max_colors=128:stats_mode=full:reserve_transparent=1[pal];[v][pal]paletteuse=dither=none:diff_mode=rectangle' -loop 0 -final_delay 7 dist/Putong-actions.gif
```

## 发布可从菜单更新的版本

1. 同步递增 Mac 的 Info.plist 短版本和构建号、Windows 的 Updates.cs 中的 AssemblyVersion 和 Putong.manifest 版本。用三段数字标签，例如 `v1.3.0`，Windows 的第四段填 0。
2. 构建并在两端自测。把 `Putong-macOS-arm64.zip`、`Putong-Windows-x64.exe`、`Putong-Playground.html`、`Putong-actions.gif` 和 `Putong-actions-HD.gif` 放到同一个分发目录。执行 `python3 release.py 分发目录 发行说明.md` 生成 `Putong-update.json` 与 `SHA256SUMS`。把这七个文件上传到同一 Release 草稿，确认 GitHub API 返回的 size 和 digest 与本地一致。
3. 发布说明第一段用纯文字概述变化，最多 320 字。用空行分开下载链接和致谢。先备齐两个包，再设为最新正式版。已发布的版本请勿覆盖，修复时递增版本。

两端通过 `https://github.com/TangfanOVO/putong/releases/latest/download/Putong-update.json` 查询更新，只使用固定仓库、数字版本和对应的文件名。下载后比对清单中的 SHA-256，信任来源是这个 GitHub 仓库及其发布权限。Mac 还检查应用标识、本地代码签名和包内版本。Windows 检查程序集版本及产品名。

## 仓库封面

使用生成分享图时的同一套环境，执行下面的命令。三只海豹各演示一组动作，首尾衔接。

```sh
node web/gallery.cjs dist/scene.html build-reel/banner banner
ffmpeg -framerate 15 -i build-reel/banner/%04d.png -filter_complex '[0:v]split[v][p];[p]palettegen=max_colors=160:stats_mode=full[pal];[v][pal]paletteuse=dither=none:diff_mode=rectangle' -loop 0 -final_delay 7 docs/preview.gif
```
