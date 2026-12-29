# 扑通 · 海豹光标

[![扑通的 17 个小动作，点图在线逗豹](docs/preview.gif)](https://tangfanovo.github.io/putong/)

圆滚滚的斑海豹和白绒绒的竖琴海豹「雪团」，都能跟着鼠标走。它们用肚子一弹一弹地赶路，拖东西的时候用脑袋顶球。你停下来，雪团偶尔会吐一下舌尖，再趴下睡觉。

**[直接试玩雪团](https://tangfanovo.github.io/putong/?pet=harp#play)**　·　**[在线逗豹](https://tangfanovo.github.io/putong/)**　·　[直接进试玩场](https://tangfanovo.github.io/putong/#play)　·　[逐帧看动作](https://tangfanovo.github.io/putong/#sheet/idle)

[下载 Windows 单文件版](https://github.com/TangfanOVO/putong/releases/latest/download/Putong-Windows-x64.exe)　·　[下载 Mac 版](https://github.com/TangfanOVO/putong/releases/latest/download/Putong-macOS-arm64.zip)　·　[下载离线试玩页](https://github.com/TangfanOVO/putong/releases/latest/download/Putong-Playground.html)　·　[全部版本](https://github.com/TangfanOVO/putong/releases)

## 怎么用

- **Windows 10 / 11 x64**　只下载一个 exe，双击运行。右键点系统托盘里的海豹可以调大小、音效、暂停或退出。图标收起来了就点任务栏的小箭头。需要 .NET Framework 4.8 和 [Edge WebView2 运行时](https://developer.microsoft.com/microsoft-edge/webview2/)。缺少 WebView2 时会提示。
- **Apple 芯片 Mac，macOS 14 或更新版本**　解压 zip，打开「扑通.app」。点菜单栏里的小海豹调设置或退出。
- **只想试试看**　下载 HTML 后用浏览器打开。可以旋转海豹、逐帧看动作、看骨架，还能导出透明帧表。关掉页面就结束试玩。

Windows 版本没有发行签名，Mac 版仅作本地签名，未做 Apple 公证。系统可能显示安全提示。发布页附有 SHA256SUMS，源码和[本地构建步骤](BUILD.md)也在这里。

## 一起玩

| 操作 | 海豹会做什么 |
| --- | --- |
| 在身边慢慢挪动鼠标 | 肚皮贴地，抬头、低头、左右扭头跟着看。画个小圈也能跟上，稍远才挪身转向 |
| 把鼠标移远 | 面向前进方向，肚子发力短跳，远了会急蹦 |
| 左键 / 右键 | 拍自己的左鳍 / 右鳍，背对你时也保持朝向 |
| 中键、左右键同按或双击左键 | 双鳍连拍 |
| 按住左键拖动 | 用头顶彩球 |
| 滚轮或双指滑动 | 侧身打滚，反向滚动会往另一侧翻 |
| 轻晃 / 猛晃鼠标 | 蹭蹭转圈 / 转晕倒下 |
| 快速画圈 | 跟着顺时针或逆时针转晕，头顶冒星星 |
| 停一会儿 | 挺胸或侧身撑住一只前鳍，拍两下肚皮，再趴下睡觉，头上会飘出 Zzz |

Mac 触控板可以用双指点按当右键，双指滑动当滚轮。在试玩页点「待机」可以轮流看两种拍肚皮动作，桌面版可以在「做个动作」里分别点播。扭头和拍肚皮需要 WebGL 2，开启「减少动态效果」会关闭自动待机动画。

**Windows 游戏兼容**　默认在前台窗口全屏，或按键时游戏隐藏、锁住指针的情况下开启。游戏隐藏指针或把它锁在一点时，海豹从指针消失前的位置按鼠标相对位移移动，范围限于游戏所在屏幕。指针恢复后会重新跟随它。游戏内的镜头灵敏度可能不同，若没有相对位移数据，海豹会留在原处。按住左键转视角不会顶球，连续左击仍拍左鳍，按住一键再点另一键时按新按下的键拍鳍。中键仍可双鳍连拍。普通窗口里保留拖动顶球和双击双鳍连拍。窗口游戏若没被识别，在托盘右键点海豹，选「游戏兼容 → 始终开启」，玩完切回「自动」。也可以选「关闭」保留桌面动作。

**切换海豹**　在 Mac 菜单栏点海豹，或在 Windows 系统托盘右键点海豹，选择「品种 → 竖琴海豹 · 雪团」。桌面版会记住你的选择。网页上点右上角的头像就能切换。

[![雪团的 17 个动作](docs/snow.gif)](https://tangfanovo.github.io/putong/?pet=harp#play)

## 更新扑通

从 1.2.1 起，点 Mac 菜单栏或右键点 Windows 托盘里的海豹，选择「有更新」就能看到这一版的新变化。选「更新并重启」后，扑通会下载对应系统的安装包，对照发布清单验证文件大小、SHA-256 和包内版本，在原位置替换并重新打开，保留品种、大小和音量。需要应用所在文件夹可写。

选「稍后」会保留菜单提示。「忽略此版本」只跳过这一次，下个版本照常提醒。随时可以用「检查更新」找回忽略的版本。

默认启动时和此后每 24 小时向 GitHub 查询一次最新正式版。只查询发布信息，不上传鼠标轨迹或设置。可取消勾选「自动检查更新」。离线仍可使用桌面海豹。

## 桌面上发生了什么

扑通保留系统指针，透明窗口跟着它移动。它只用鼠标位置、按键和滚动驱动动作，不记录输入轨迹，不读取键盘、屏幕或被拖动的内容。暂停跟随会停止接收鼠标事件。没有开机启动项。

本地试玩页和桌面版通过本机回环地址 `127.0.0.1:48756` 交换进入和离开状态，避免两只海豹重叠。浏览器若禁止本机连接，可以手动暂停桌面版。

Windows 首次启动会自动释放随程序打包的组件和离线场景。默认存放在 `%LOCALAPPDATA%\Putong`。把 exe 放进名为「扑通」的可写文件夹，运行文件、偏好和缓存就会放进旁边的「数据」目录。分给朋友时发 exe 即可。

## 原作与致谢

扑通的灵感来自 [Bitan Paul](https://buymeacoffee.com/bitanpaul) 的 [Cat cursor](https://www.catcursor.space/)。小动物跟随鼠标、点按伸爪、拖动玩球和试玩页的动作展示都参考了它。推荐去[原作试玩页](https://cat-cursor-xi.vercel.app/)逗逗小猫。

## 源码与许可

[Mac](Mac) 和 [Windows](Windows) 共用 [WebGL 播放器](web)、17 套动作和本地合成的音效。仓库带有可直接构建的运行资源，Blender 工程、原始网格和制作草稿留在本地。

扑通采用 [MIT 许可](LICENSE)。感谢原作作者及第三方组件提供者，详见[原作与致谢](CREDITS.md)。本项目独立制作，与 Cat cursor 作者没有隶属或代言关系。
