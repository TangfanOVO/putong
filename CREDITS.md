# 原作与致谢

扑通的原作参考是 [Bitan Paul](https://buymeacoffee.com/bitanpaul) 的 [Cat cursor](https://www.catcursor.space/)。可以在[原作的 Playground](https://cat-cursor-xi.vercel.app/) 逗逗小猫。

让小动物跟着鼠标走、点按时伸爪、拖动玩球、滚动时打滚、晃晕和打盹，以及试玩页的动作栏、逐帧查看与骨架展示，都参考了 Cat cursor。谢谢 Bitan 做了这只小猫。

扑通是独立制作的海豹版本。斑海豹和竖琴海豹幼崽「雪团」共用一套骨架、动作和音效，各有自己的体型、毛色和表情。跟随时用肚子弹跳，左右鳍拍地，拖动时用头顶彩球。与原作作者没有隶属或代言关系。

本仓库的 [MIT 许可](LICENSE) 适用于扑通作者发布的内容。Cat cursor 的名称、程序、美术、动画和代码归原作者所有，未包含在本项目的授权中。

## 第三方组件

Windows 使用 Microsoft Edge WebView2。发布程序包含 [Microsoft.Web.WebView2 1.0.3650.58](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.3650.58) 的 .NET 和 x64 加载组件。原始许可及声明随程序分发，见 [WebView2 LICENSE](Windows/WebView2-LICENSE.txt) 和 [WebView2 NOTICE](Windows/WebView2-NOTICE.txt)。运行时由系统提供。

macOS 端使用系统的 AppKit、WebKit 和 Network 框架。
