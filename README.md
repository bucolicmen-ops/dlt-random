# 随手一注 · 大乐透 / 双色球 PWA

在线地址：<https://bucolicmen-ops.github.io/dlt-random/>

这是一个无框架、无后端的静态 PWA。支持 **超级大乐透** 和 **双色球**；只有点击「再抽一注」时，浏览器才会读取公开开奖镜像的**最新 20 期**，并在本机完成建池和抽取。

打开页面、切换彩种、重新进入页面都不会自动读取开奖数据或生成号码。切换彩种会回到等待状态，需要再次点击「再抽一注」。

## 规则

两种彩票使用完全相同的处理规则：

1. 按开奖号码升序分位，每个位置独立成一个池；
2. 每个位置只保留 20 期中出现 ≥ 2 次的号码，只出现 1 次的剔除；
3. 每个池等概率抽 1 个数字；
4. 若大乐透前区 5 码或后区 2 码、双色球红球 6 码内部出现重复，整组作废并重抽；
5. 最终前区和红球、后区和蓝球都按升序展示。

各彩种的位置池：

- **大乐透**：前区第 1～5 位 + 后区第 1～2 位，共 7 个池；格式 `XX XX XX XX XX   XX XX`。
- **双色球**：红球第 1～6 位 + 蓝球，共 7 个池；格式 `XX XX XX XX XX XX   XX`。

## 在 iPhone 上安装

1. 用 **Safari** 打开在线地址；
2. 点底部分享按钮 → 「添加到主屏幕」；
3. 以后点主屏幕上的「随手一注」图标，在顶部选择「大乐透」或「双色球」。

不需要安装 Scriptable，也不需要登录。页面会记住上次选择的彩种；也支持 `?game=dlt` 和 `?game=ssq` 直达链接。桌面浏览器可以直接使用同一地址。

## 数据来源与限制

官方接口不向普通网页返回 CORS 响应头，浏览器不能直接读取；本 PWA 不使用后端代理，因此改用允许跨域读取的公开镜像。

- **大乐透**：优先读取 [dorgunsheep-cloud/dlt-pages](https://github.com/dorgunsheep-cloud/dlt-pages) 的公告核对数据（195 KB）和 [musketeer0/lottery-data](https://github.com/musketeer0/lottery-data)（14 KB）；两者都失败时加载 [terry2010/china-lottery-caipiao-data](https://github.com/terry2010/china-lottery-caipiao-data) 的全量 DLT 数据（1.9 MB）。
- **双色球**：优先读取 [xbsheng/lottery](https://github.com/xbsheng/lottery) 的近期数据（535 KB）和 terry2010 的全量 SSQ 数据（2.3 MB）；两者都失败时加载 musketeer0 的备源。

页面每次读取一个彩种的两个主镜像，取最新一期较新的一个，并核对相同期号的号码是否一致。2026-12-26 已核对：大乐透第 26128～26147 期、双色球第 2026129～2026148 期，与官方接口一致。

**限制：**这些是第三方公开镜像，按日更新，不是实时开奖接口。刚开奖后可能短暂仍是上一期；页面会明确显示「数据截至第 xxxxx 期」。开奖号码以[中国体彩网](https://www.lottery.gov.cn/kj/kjlb.html?dlt)和[中国福利彩票](https://www.cwl.gov.cn/ygkj/wqkjgg/ssq/)为准。

## 本地测试

```bash
node --test tests/core.test.cjs
python3 -m http.server 8080
# 打开 http://localhost:8080/
```

测试覆盖：两个彩种的 20 期选择、7 个位置池、只保留出现 ≥ 2 次的号码、重复时整组重抽、号码范围、排序与输出格式。
