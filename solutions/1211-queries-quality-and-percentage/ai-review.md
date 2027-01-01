<!-- ai-review-meta: source-sha256:33e12b28e4b30552 -->
你好！我是算法面试官。针对你提供的这道 SQL 类型的 LeetCode 题目（Queries Quality and Percentage），我从专业面试的角度为你进行精炼分析：

### 1. 时间复杂度
* **复杂度**：$\mathcal{O}(N \log N)$ 或 $\mathcal{O}(N)$（取决于数据库引擎对 `GROUP BY` 的实现方式，通常为哈希或排序聚合）。
* **推导**：需要对表 `Queries` 进行一次全表扫描（若有索引则按索引访问），并基于 `query_name` 进行分组聚合计算，主要耗时在分组和聚合运算上。

### 2. 空间复杂度
* **辅助空间**：$\mathcal{O}(K)$，其中 $K$ 为不重复的 `query_name` 的数量。
* **输出空间**：$\mathcal{O}(K)$，用于存储分组聚合后的结果集。

### 3. 最优性判断
* **已达理论最优**。
* **原因**：计算每个查询的平均质量和低质量占比，必然需要遍历涉及的行数据并按 `query_name` 聚合。在关系型数据库中，单次 `GROUP BY` 配合聚合函数的解法已是标准的最优解。

### 4. 工程与常数项体检
* **数值精度与防除零**：
  * 使用 `1.0 * rating` 确保了除法运算为浮点数除法，避免整型截断。
  * 巧妙使用了 `NULLIF(position, 0)` 和 `NULLIF(COUNT(*), 0)`，有效防止了潜在的除以零（Division by Zero）运行时异常，工程鲁棒性良好。
* **过滤条件**：`WHERE query_name IS NOT NULL` 过滤了空值，保证了分组键的有效性（虽然 SQL 的 `GROUP BY` 本身会忽略 `NULL`，但显式过滤有助于优化器利用索引）。

### 5. 30秒面试口述话术
> “这道题的核心是通过 `GROUP BY query_name` 进行分组统计。
> 在计算质量（quality）时，利用 `1.0 * rating` 确保浮点精度，并用 `NULLIF` 防止除零；
> 在计算低质量占比（poor_query_percentage）时，通过 `CASE WHEN` 条件计数，再乘以 100.0 并除以总数。
> 时间复杂度取决于聚合所需的 $\mathcal{O}(N)$ 或 $\mathcal{O}(N \log N)$，空间复杂度为 $\mathcal{O}(K)$ 存储分组结果。逻辑严密，且考虑了除零等边界情况。”
