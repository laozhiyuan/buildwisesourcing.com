# BuildWise · Cloudflare 上线

采用本地后台编辑、导出公开网页、GitHub 自动部署的方式。无需购买云服务器。公开网站用邮箱和社交平台联系；后台保留在自己的电脑上。

## 第一次更新

1. 先把现有 GitHub 仓库 `laozhiyuan/buildwisesourcing.com` 设为私有。仓库中原来包含后台数据库和首次登录信息；仅在新提交中删除文件，不能清除旧版本里的记录。之后在本地后台更换密码。Cloudflare 的 GitHub 应用需要继续有权读取此仓库。
2. 打开生成的 `cloudflare-upload` 文件夹。将其**里面的文件和文件夹**上传至仓库根目录并提交，包括 `dist`、`cloudflare`、`wrangler.jsonc` 和 `package.json`。不要再把整个本地工作室程序或完整备份上传。不要把这些文件包在额外的 `1.0` 或 `cloudflare-upload` 目录里。
3. Cloudflare → Workers & Pages → `buildwisesourcing-com` → Settings → Build，检查：

| 设置 | 填写内容 |
| --- | --- |
| 仓库 | `laozhiyuan/buildwisesourcing.com` |
| 根目录 / Root directory | 仓库根目录（通常留空或 `/`） |
| 构建命令 / Build command | 留空 |
| 部署命令 / Deploy command | `npx wrangler@4.169.1 deploy` |

4. 对刚提交的版本重新部署。新配置从 `dist` 发布公开资源；Worker 只负责选择对应语言的项目与政策页面。日志应包含 Worker 脚本和 `dist` 内的网页，不应再显示 `Output Directory: .`。
5. 在 workers.dev 地址核对：四宫格首页主图、Janechoi 排第一的社交账号、四个项目文章、FAQ 和两页政策。通过后再检查正式域名是否绑定同一个 Worker。

> 请保留此项目现有的域名绑定。配置文件沿用 Worker 名称 `buildwisesourcing-com`，不创建第二个网站。

## 以后更新

1. 在本地启动网站，登录 `http://127.0.0.1:3000/admin`。
2. 修改页面并“发布”；保存项目、联系方式及图片。草稿不会导出。
3. 双击本地 `生成Cloudflare上线包.cmd`，会更新 `dist` 和 `cloudflare-upload`，并生成一个只含公开内容的 ZIP。
4. 将新的 `cloudflare-upload` 内容提交至同一仓库。需要删除项目时，仓库中的旧 `dist` 也要同步删除或替换，避免留下旧页面。可用 Git 工具同步整个文件夹，保留新包里的 `dist/.assetsignore`。
5. 等待 Cloudflare 部署成功，刷新网站核对。

Cloudflare 构建环境拿不到本地数据库，因此不要在那里运行 `export:cloudflare`；要先在自己的电脑上生成并提交 `dist`。

## 文件用途

- `dist/`：五语已发布页面、项目文章、公开图片、样式和脚本。
- `cloudflare/worker.mjs`：支持原有项目、政策及语言网址，拒绝后台和内部文件路径。
- `wrangler.jsonc`：只发布 `dist/`，不发布项目根目录。
- 本地 `data/`、`admin/`、数据库、密码、草稿、询盘及整站备份：不属于上线包。

只有线上静态网站会更新，线上不提供后台登录及表单收集；客户继续通过邮箱与社交平台联系。本地后台功能继续保留。
