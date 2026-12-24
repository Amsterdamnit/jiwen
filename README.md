<div align="center">
  <img src="public/jiwen-icon.png" width="96" height="96" alt="几文图标" />
  <h1>几文 · JiWen</h1>
  <p><strong>看见物品的时间，也看清每一笔日常。</strong></p>
  <p>本地优先的个人物品、订阅与简易记账管理工具。</p>
  <p>
    <a href="README.md">简体中文</a> ·
    <a href="README.en.md">English</a>
  </p>
  <p>
    <a href="CHANGELOG.md">更新日志</a> ·
    <a href="docs/PRIVACY.md">数据与隐私</a>
  </p>
</div>

> 无需账号，没有后端。你的物品、费用、账目和备注保存在当前设备中，并可随时导出。

## 关于几文

几文是在开源项目「知物」基础上二次开发的个人自用版本，采用克莱因蓝（`#002FA7`）主题，并在物品价值追踪之外加入了简易记账与事件分组。

- **物品价值**：记录购入平台、购入金额、开始日期、卖出时间与卖出价格，自动计算日均持有成本，卖出后日均冻结。
- **订阅管理**：统一管理月付、年付、一次购买和免费服务。
- **简易记账**：记录收入/支出、金额、分类、日期与备注，按月汇总与分类占比。
- **事件分类**：如「游戏消费」「运动消费」等，组内物品单独统计，不计入总览；分组头部显示购入与卖出合计，支持归档，归档后不再出现在事件候选标签中。
- **本地优先**：数据保存在 IndexedDB（数据库名 `jiwen-db`），不上传个人记录。
- **数据自主**：支持 JSON 备份恢复与 CSV 导出。

## 本地运行

需要 Node.js 22 或更高版本。

```bash
npm ci
npm run dev
```

运行完整质量检查：

```bash
npm run check
```

构建 Web/PWA：

```bash
npm run build
```

同步 Android 工程：

```bash
npm run android:sync
```

构建调试 APK（需已配置 JDK 21 与 Android SDK 36）：

```bash
cd android && ./gradlew assembleDebug
```

产物位于 `android/app/build/outputs/apk/debug/app-debug.apk`。

## 技术实现

- React、TypeScript、Vite
- IndexedDB + `idb`
- Vitest、Testing Library、Playwright
- Vite PWA
- Capacitor Android

## 数据与隐私

几文不要求注册账号，也没有远程业务后端。应用数据默认仅存储在浏览器或 Android WebView 的本地数据库中。卸载应用、清除站点数据或更换设备前，请先导出 JSON 备份。

完整说明见[数据与隐私](docs/PRIVACY.md)。

## 许可证与致谢

几文基于 [GodIceman/zhiwu](https://github.com/GodIceman/zhiwu) 二次开发，原项目及本项目均使用 [MIT License](LICENSE) 开源。
