# 大乐透随机一注 · PWA

在线地址：<https://bucolicmen-ops.github.io/dlt-random/>

这是一个无框架、无后端的静态 PWA。打开页面或点「再抽一注」时，浏览器会重新读取公开开奖镜像的**最新 20 期**，并在本机完成建池和抽取：

1. 前区按升序取第 1～5 位，后区按升序取第 1～2 位，形成 7 个位置池；
2. 每个位置只保留 20 期中出现 ≥ 2 次的号码，只出现 1 次的剔除；
3. 7 个池各等概率抽 1 个数字；
4. 若前区或后区内部出现重复号码，整组作废并重新抽取；
5. 前区、后区分别按升序展示，格式为 `XX XX XX XX XX   XX XX`。

## 在 iPhone 上安装

1. 用 **Safari** 打开在线地址；
2. 点底部分享按钮 → 「添加到主屏幕」；
3. 以后点主屏幕上的「大乐透随机」图标即可。

不需要安装 Scriptable，也不需要登录。桌面浏览器也可以直接使用同一地址。

## 数据来源与限制

官方接口 `webapi.sporttery.cn` 不向普通网页返回 CORS 响应头，浏览器不能直接读取；本 PWA 也不使用后端代理，因此改用允许跨域读取的公开镜像：

- [dorgunsheep-cloud/dlt-pages](https://github.com/dorgunsheep-cloud/dlt-pages) 的公告核对数据（主选，195 KB）；
- [musketeer0/lottery-data](https://github.com/musketeer0/lottery-data) 的近期开奖数据（主选，14 KB）；
- [terry2010/china-lottery-caipiao-data](https://github.com/terry2010/china-lottery-caipiao-data) 的全量数据（仅当两个主源都失败时加载，1.9 MB）。

页面每次会读取前两个镜像，取最新一期较新的一个，并核对相同期号的号码是否一致。当前已核对第 26128～26147 期与官方接口一致。

**限制：**这些是第三方公开镜像，按日更新，不是实时开奖接口。刚开奖后可能短暂仍是上一期；页面会明确显示「数据截至第 xxxxx 期」。开奖号码以[中国体彩网](https://www.lottery.gov.cn/kj/kjlb.html?dlt)为准。

## 本地测试

```bash
node --test tests/core.test.cjs
python3 -m http.server 8080
# 打开 http://localhost:8080/
```

已用无头 Chrome 实测：320 / 375 / 390 / 768px 宽度无横向溢出；点击「再抽一注」会重新读取两个镜像并得到新号码；Service Worker 可正常注册。
