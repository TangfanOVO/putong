# 扑通 · 斑海豹光标

一只追着鼠标跑的胖海豹。它用肚子一弹一弹地赶路，拖东西的时候用脑袋顶球。你停下来，它就趴下睡了。

**原作致谢**　灵感来自 [Bitan Paul](https://buymeacoffee.com/bitanpaul) 的 [Cat cursor](https://www.catcursor.space/)。小动物跟随鼠标、点按伸爪、拖动玩球和试玩页的动作展示都参考了它。推荐去[原作试玩页](https://cat-cursor-xi.vercel.app/)逗逗小猫。

[下载 Windows 单文件版](https://github.com/TangfanOVO/putong/releases/latest/download/Putong-Windows-x64.exe)　·　[下载 Mac 版](https://github.com/TangfanOVO/putong/releases/latest/download/Putong-macOS-arm64.zip)　·　[下载离线试玩页](https://github.com/TangfanOVO/putong/releases/latest/download/Putong-Playground.html)

![一只斑海豹依次演示 17 个动作](docs/putong.gif)

[保存分享 GIF](https://github.com/TangfanOVO/putong/releases/latest/download/Putong-actions.gif)　·　[保存高清 GIF](https://github.com/TangfanOVO/putong/releases/latest/download/Putong-actions-HD.gif)　·　[全部版本](https://github.com/TangfanOVO/putong/releases)

## 怎么用

- **Windows 10 / 11 x64**　只下载一个 exe，双击运行。右键点系统托盘里的海豹可以调大小、音效、暂停或退出。图标收起来了就点任务栏的小箭头。需要 .NET Framework 4.8 和 [Edge WebView2 运行时](https://developer.microsoft.com/microsoft-edge/webview2/)。缺少 WebView2 时会提示。
- **Apple 芯片 Mac，macOS 14 或更新版本**　解压 zip，打开「扑通.app」。点菜单栏里的小海豹调设置或退出。
- **只想试试看**　下载 HTML 后用浏览器打开。可以旋转海豹、逐帧看动作、看骨架，还能导出透明帧表。关掉页面就结束试玩。

Windows 版本没有发行签名，Mac 版仅作本地签名，未做 Apple 公证。系统可能显示安全提示。发布页附有 SHA256SUMS，源码和[本地构建步骤](BUILD.md)也在这里。

## 一起玩

| 操作 | 海豹会做什么 |
| --- | --- |
| 移动鼠标 | 面向前进方向，肚子发力短跳，远了会急蹦 |
| 左键 / 右键 | 拍自己的左鳍 / 右鳍，背对你时也保持朝向 |
| 中键、左右键同按或双击左键 | 双鳍连拍 |
| 按住左键拖动 | 用头顶彩球 |
| 滚动 / 快速来回滚 | 打滚 / 转晕倒下 |
| 轻晃 / 猛晃鼠标 | 蹭蹭转圈 / 眼冒金星 |
| 停一会儿 | 发呆、趴下、睡着，头上会飘出 Zzz |

Mac 触控板可以用双指点按当右键，双指滑动当滚轮。菜单里的「做个动作」还能让它思考、伸懒腰、坐起来或叫一声。

## 桌面上发生了什么

扑通保留系统指针，透明窗口跟着它移动。它只用鼠标位置、按键和滚动驱动动作，不记录输入轨迹，不读取键盘、屏幕或被拖动的内容。暂停跟随会停止接收鼠标事件。没有开机启动项。

本地试玩页和桌面版通过本机回环地址 `127.0.0.1:48756` 交换进入和离开状态，避免两只海豹重叠。浏览器若禁止本机连接，可以手动暂停桌面版。

Windows 首次启动会自动释放随程序打包的组件和离线场景。默认存放在 `%LOCALAPPDATA%\Putong`。把 exe 放进名为「扑通」的可写文件夹，运行文件、偏好和缓存就会放进旁边的「数据」目录。分给朋友时发 exe 即可。

## 源码与许可

[Mac](Mac) 和 [Windows](Windows) 共用 [WebGL 播放器](web)、17 套动作和本地合成的音效。仓库带有可直接构建的运行资源，Blender 工程、原始网格和制作草稿留在本地。

扑通采用 [MIT 许可](LICENSE)。感谢原作作者及第三方组件提供者，详见[原作与致谢](CREDITS.md)。本项目独立制作，与 Cat cursor 作者没有隶属或代言关系。
