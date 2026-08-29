# 山东技师学院学生论坛

山技学生的网上聚集地：年级班级交流、社团活动、失物招领、二手交易、表白墙树洞、学习资料共享。

技术栈：**Next.js 16 + Tailwind CSS 4 + Supabase（数据库 / 认证 / 存储）+ TanStack Query + sonner + lucide-react**，部署到 Vercel。

---

## 一、上线五步走（约 15 分钟）

### 1. 创建 Supabase 项目

1. 打开 [supabase.com](https://supabase.com) → 注册/登录 → **New project**
2. 名称随意（如 `sdjs-forum`），密码记好，区域选 Singapore 或 Tokyo（国内访问快）
3. 等待项目初始化完成

### 2. 执行数据库脚本

1. Supabase 左侧菜单 → **SQL Editor** → New query
2. 把 [`supabase/schema.sql`](supabase/schema.sql) 全文粘贴进去 → **Run**
3. 执行成功后自动获得：全部数据表 + 行级安全（RLS）+ 性能索引 + 7 个默认板块 + 敏感词示例 + 图片存储桶

### 3. 关闭邮箱确认（重要！）

本论坛注册只需「用户名 + 密码」，不走邮箱验证：

1. Supabase 左侧菜单 → **Authentication** → Providers → Email
2. 把 **Confirm email** 开关**关掉** → Save

> 不关的话，注册后需要手动到 Authentication → Users 里把用户标记为 Confirmed 才能登录。

### 4. 配置环境变量

1. Supabase → **Project Settings** → **API**，复制 `Project URL` 和 `anon public` 密钥
2. 在本项目根目录：复制 `.env.local.example` 为 `.env.local`，填入：

```bash
NEXT_PUBLIC_SUPABASE_URL=https://你的项目ID.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=你的anon密钥
```

本地运行：

```bash
npm install
npm run dev
```

打开 http://localhost:3000 就能看到论坛了。

### 5. 部署到 Vercel

1. 把本项目推到 GitHub 仓库
2. [vercel.com](https://vercel.com) → Add New Project → 导入该仓库
3. 在 **Environment Variables** 里添加上面两个环境变量 → Deploy
4. 绑定自己的域名（可选）

> 之后每次 `git push`，Vercel 自动重新部署。

---

## 二、开通管理员

1. 在网站上注册第一个账号（用户名 + 密码，立即可用）
2. Supabase SQL Editor 执行（换成你的用户名）：

```sql
update public.profiles set role = 'admin' where username = '你的用户名';
```

3. 刷新网站，右上角头像菜单出现「管理后台」：
   - **总览**：注册数 / 帖子数 / 待审核 / 待处理举报
   - **帖子管理**：置顶、加精华、删除、恢复、处理敏感词拦截的待审内容
   - **举报处理**：查看、删除被举报内容、忽略
   - **用户管理**：封禁 / 解封 / 任命版主
   - **板块管理**：增删改板块（含失物招领 / 二手 / 树洞等类型）
   - **话题发布**：每周话题挑战，进行中的话题会出现在首页横幅
   - **敏感词库**：`转审核`（进待审队列）/ `直接拦截` 两级

---

## 三、功能清单

| 模块 | 说明 |
| --- | --- |
| 账号 | 用户名 + 密码注册即用（RHF + zod 表单校验）；可设匿名昵称；改资料 / 头像 / 密码 |
| 发帖 | 多图上传（自动压缩）、投票组件、失物招领 / 二手市场结构化表单、树洞强制匿名、草稿自动保存 |
| 互动 | 回帖 + 二级评论、👍😂😮😢🤝 五种反应、收藏、@提及通知 |
| 活跃度 | 每日签到（连续 7 天额外 +50 积分）、经验等级 + 称号、今日热帖榜、今日之星 |
| 玩法 | 随便看看（随机漫游）、树洞盲盒（随机历史匿名帖）、每周话题挑战 |
| 社交 | 站内私信（8 秒轮询）、通知中心（回复 / 反应 / @ / 私信 / 系统）、拉黑 |
| 安全 | 举报、两级敏感词过滤、三级权限（用户 / 版主 / 管理员）、全表 RLS |
| 体验 | 深色模式（next-themes）、搜索（标题 + 正文）、手机端底部导航、图片懒加载 |

### 性能设计

- **TanStack Query** 统一管理数据请求：30 秒缓存，页面切换不再白屏重复请求；帖子列表无限加载（每页 20 条，绝不一次拉全量）
- **next/image** 全站图片优化 + Supabase 图床域名白名单；上传前 `browser-image-compression` 压缩（最长边 1600px）
- **骨架屏**（shimmer）替代空白/转圈；弹窗类组件（举报框）`next/dynamic` 懒加载
- 数据库为高频路径建了**复合索引**（板块列表、热帖排序、评论树、未读私信等）
- 动效只使用 `opacity / transform`（150ms），无重绘抖动

### 匿名机制说明

匿名帖 / 匿名评论 / 树洞在**前台一律只显示匿名昵称**；数据库仍记录真实 `user_id`（设计意图：出现网暴骚扰时，管理员可在后台追溯）。

---

## 四、目录结构

```
src/
├── app/                  # 页面（App Router）
│   ├── page.tsx          # 首页（信息流 + 热帖榜 + 签到 + 今日之星）
│   ├── login/ register/  # 注册登录（RHF + zod）
│   ├── new/              # 发帖（结构化表单 / 投票 / 草稿）
│   ├── post/[id]/        # 帖子详情（评论 / 反应 / 投票）
│   ├── board/[id]/       # 板块
│   ├── topic/[id]/       # 话题挑战
│   ├── u/[id]/ profile/  # 他人主页 / 我的主页
│   ├── messages/ notifications/ search/
│   └── admin/            # 管理后台（7 个子页面）
├── components/           # 帖子卡片 / 评论区 / 反应条 / 投票 / 上传等
├── lib/                  # Supabase 客户端 / 类型 / 查询 / 会话 / 等级体系
supabase/schema.sql       # 一键建库脚本（表 + RLS + 索引 + 触发器 + 种子数据）
```

### 经验值规则（数据库触发器自动执行）

发帖 +5 · 评论 +2 · 内容被反应帖主 +1 · 签到 +10（连续 7 的倍数再 +50）
等级阈值：50/150/300/600/1000/1600/2500/4000/6000，对应 10 级称号。

---

## 五、常见问题

**注册后无法登录 / 登录了看不到自己的数据？** 按顺序排查：
1. Supabase → Authentication → Providers → Email → **Confirm email 必须关闭**（第 3 步）。
2. 确认 `schema.sql` 完整执行过：在 SQL Editor 跑下面的自检语句，若任何一行报错"不存在"，重新完整执行 schema.sql：

```sql
-- 一键自检：每条都应返回结果而不报错
select count(*) from public.profiles;          -- 资料表
select count(*) from public.boards;            -- 板块（应有 7 行种子数据）
select proname from pg_proc where proname = 'handle_new_user';   -- 注册触发器函数
select * from storage.buckets where id = 'post-images';          -- 图片桶
```

3. 老用户补救：如果注册时触发器还没生效（profiles 缺行），新版前端会在登录时**自动补建资料**，重新登录一次即可；若仍异常，在 SQL Editor 执行：
   `insert into public.profiles (id, username) select id, split_part(email, '@', 1) from auth.users on conflict do nothing;`

**图片上传失败？** schema.sql 已自动创建 `post-images` 存储桶。若手动删过，去 Storage → New bucket，名称 `post-images`，勾选 Public。

**列表一直转圈或提示加载失败？** 看错误提示文案：提示"数据表还没建"→ 执行 schema.sql；提示"网络超时"→ 检查网络或去 Supabase 控制台 Restore 被暂停的项目。页面上的「重试」按钮可直接重发请求。

**想改板块/等级/积分规则？** 板块在后台管理页可改；等级阈值改 `supabase/schema.sql` 里的 `level_from_exp` 函数和 `src/lib/constants.ts` 的 `LEVELS`。

**忘记管理员密码？** Supabase → Authentication → Users → 找到该用户 → Reset password，或在 SQL 里重新提权另一个账号。

---

## 六、本地开发 vs 生产

- 本地开发：`npm run dev` —— 会显示 Next.js 开发工具栏、按需编译路由，**首次打开每个页面有短暂等待属正常现象**。
- 本地生产验证：`npm run build && npm start` —— 无开发工具栏，路由即点即开，与 Vercel 线上行为一致。
- 线上部署：Vercel 导入仓库后自动执行 `next build` 生产构建，线上**不会出现**开发工具栏；若线上出现"Compiling..."，说明访问的是本地地址而非 Vercel 域名。
