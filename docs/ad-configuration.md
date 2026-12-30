# 买家页底部配置

每个买家卡密页共用一个 Footer，根据卡密所属商家的权益选择内容。

- 免费商家使用超管在管理后台保存的平台广告。平台开关关闭时隐藏。
- 付费商家默认隐藏，可在用户中心自行开启并填写内容。关闭后保留内容。降回免费时关闭自定义开关，再升级时仍需商家自己开启。
- 未配置内容时隐藏。底部内容为纯文本，最多 500 个字符。

平台默认值保存在数据库。部署到已有数据库后应用迁移，再通过超管后台设置平台广告。新配置默认为关闭且内容为空。

## 接口

| 接口 | 权限与用途 |
| --- | --- |
| `GET /api/admin/footer-settings`、`PATCH /api/admin/footer-settings` | 超管读取或修改平台默认值 |
| `PATCH /api/admin/users/{username}` | 超管通过 `isPaid` 布尔字段切换商家的付费状态 |
| `GET /api/user/footer-settings`、`PATCH /api/user/footer-settings` | 付费商家读取或修改当前账号的配置 |
| `GET /api/public/user-ads-setting?cardKey=...` | 返回卡密所属商家最终可显示的 `data.footerContent`，隐藏时为 `null` |

底部配置的写入请求提交 `{ "enabled": true, "content": "要展示的文字" }`，关闭时提交 `enabled: false` 并保留内容。旧版公开接口返回的 `showFooter`、`showAds` 仅用于兼容。
