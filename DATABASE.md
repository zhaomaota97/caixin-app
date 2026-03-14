# 财新周刊 · Supabase 数据库文档

**项目地址**：`https://qcqfaxefljeobaowiuaa.supabase.co`  
**数据规模**：815 期期刊，约 28,000 篇文章  
**权限**：anon key 可直接读取两张表（RLS 策略为公开 SELECT）

---

## 连接信息

| 项目 | 值 |
|------|-----|
| Project URL | `https://qcqfaxefljeobaowiuaa.supabase.co` |
| Anon Key | 见 `index.html` 中 `SUPABASE_ANON` 变量 |
| REST API | `https://qcqfaxefljeobaowiuaa.supabase.co/rest/v1/` |

---

## 表结构

### `issues` — 期刊索引表

| 列名 | 类型 | 说明 |
|------|------|------|
| `cw_num` | `text` **PK** | 期刊编号，如 `"cw1196"` |
| `issue_num` | `integer` | 总期号，如 `1196` |
| `year` | `smallint` | 年份，如 `2026` |
| `year_issue_num` | `text` | 当年第几期，保留前导零，如 `"09"` |
| `publish_date` | `date` | 出版日期，如 `2026-03-02` |
| `title` | `text` | 封面标题（来自总索引） |
| `cover_image` | `text` | 封面图 URL |
| `cover_title` | `text` | 期刊内部封面导语 |
| `link` | `text` | `magazine.caixin.com` 版 URL |
| `url` | `text` | `weekly.caixin.com` 版 URL |
| `format` | `text` | 网页格式：`"new"` 或 `"old"` |

**示例查询：**
```sql
-- 查询最新 10 期
SELECT cw_num, year, year_issue_num, publish_date, title
FROM issues
ORDER BY issue_num DESC
LIMIT 10;
```

---

### `articles` — 文章表（目录条目 + 全文合一）

| 列名 | 类型 | 说明 |
|------|------|------|
| `article_id` | `text` **PK** | 文章 ID，如 `"102420110"`（来自原始 URL） |
| `cw_num` | `text` **FK→issues** | 所属期刊，如 `"cw1196"` |
| `section_name` | `text` | 栏目名，如 `"封面故事"` / `"财新观察"` |
| `section_order` | `smallint` | 该栏目在本期中的顺序（0 起） |
| `article_order` | `smallint` | 该文章在本栏目中的顺序（0 起） |
| `title` | `text` | 文章标题 |
| `subtitle` | `text` | 副标题 |
| `summary` | `text` | 摘要 |
| `author` | `text` | 目录中的作者字段 |
| `author_info` | `text` | 文章页详细作者信息 |
| `keywords` | `text` | 关键词 |
| `link` | `text` | 原始文章 URL |
| `lead_image_html` | `text` | 首图 HTML 片段（含 `<dt img>` 和 `<dd>` 说明） |
| `content_html` | `text` | 完整正文 HTML；未抓取时为 `NULL` |
| `word_count` | `integer` | 正文字数 |
| `extract_time` | `timestamptz` | 抓取时间 |
| `status` | `text` | 状态（见下方说明），默认 `pending` |
| `fetch_error` | `text` | 失败时的错误信息 |
| `fetch_error_time` | `timestamptz` | 失败时间 |

#### `status` 字段取值

| 值 | 含义 |
|----|------|
| `ok` | 全文已成功抓取，`content_html` 有内容 |
| `pending` | 仅有目录条目，全文尚未抓取 |
| `failed` | 抓取失败，见 `fetch_error` 字段 |
| `no_link` | 原始数据中无可用链接，无法抓取 |

#### 索引

| 索引名 | 列 | 用途 |
|--------|----|------|
| `articles_cw_num_idx` | `cw_num` | 按期查询文章 |
| `articles_section_idx` | `section_name` | 按栏目过滤 |
| `articles_status_idx` | `status` | 按状态过滤 |

**示例查询：**
```sql
-- 查询某期所有已抓取文章（按期刊原始顺序）
SELECT article_id, section_name, section_order, article_order, title, author
FROM articles
WHERE cw_num = 'cw1196' AND status = 'ok'
ORDER BY section_order, article_order;

-- 全文搜索（PostgreSQL ilike）
SELECT article_id, cw_num, title, summary
FROM articles
WHERE status = 'ok'
  AND (title ILIKE '%碳中和%' OR summary ILIKE '%碳中和%')
ORDER BY cw_num DESC
LIMIT 30;

-- 关联查询：文章 + 期刊信息
SELECT a.title, a.author, i.year, i.year_issue_num, i.publish_date
FROM articles a
JOIN issues i ON a.cw_num = i.cw_num
WHERE a.article_id = '102420110';

-- 统计各状态数量
SELECT status, COUNT(*) FROM articles GROUP BY status;
```

---

## 关系图

```
issues (cw_num PK)
   └─── articles (cw_num FK, article_id PK)
```

---

## 注意事项

- `content_html` 包含财新原始 HTML，其中 `<cximg>` 标签为自定义图片容器，`<p class="aitt">` 为广告段落
- `article_id` 来源于原始 URL 路径中的数字串（9位以上），如 `https://weekly.caixin.com/2026-03-01/102420110.html`
- `year_issue_num` 是字符串类型（保留 `"09"` 前导零），排序时需注意
- `lead_image_html` 结构为 `<dl><dt><img></dt><dd>图注</dd></dl>`
