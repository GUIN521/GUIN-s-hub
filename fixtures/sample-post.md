# 夹具示例：Markdown 渲染自检

> 本文件为 **开发夹具**（非数据库内容），用于 P3 验证文章模板与 Markdown 安全渲染。
>
> P6 起真实文章来自 Supabase。

## 0x01 文本与强调

支持 **粗体**、*斜体*、`行内代码` 与 [链接](https://example.com)。

### 列表

- 无序项一
- 无序项二

1. 有序项一
2. 有序项二

#### 四级标题与分隔线

---

## 0x02 代码高亮

```python
import requests
url = "http://target/login"
payload = {'user': 'admin'}
r = requests.post(url, data=payload)  # 探测
```

## 0x03 表格

| 步骤 | 工具 | 结果 |
|---|---|---|
| 信息收集 | dirsearch | 发现 /backup |
| 利用 | 手工 | 拿旗 |

## 0x04 安全自检

以下脚本应被 DOMPurify 清除，不得执行：

<script>window.__xss = 1;</script>
<img src=x onerror="window.__xss = 1">

渲染后 `window.__xss` 必须为 undefined。
