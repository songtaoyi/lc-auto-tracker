<!-- ai-review-meta: source-sha256:31dd41aac82d747b -->
你好！我是算法面试官。针对你提交的 SQL 题解（LeetCode 1581: Customer Who Visited But Did Not Make Any Transactions），以下是我的专业评估与精炼分析：

### 1. 时间复杂度
* **$O(N + M)$**（其中 $N$ 为 `Visits` 表行数，$M$ 为 `Transactions` 表行数）
* **推导**：外层对 `Visits` 表进行全表扫描，对于每一行，子查询通过主键/索引关联 `Transactions` 表进行存在性检验（`NOT EXISTS`），整体开销与两表的数据量呈线性关系。

### 2. 空间复杂度
* **额外辅助空间**：$O(1)$ 或取决于数据库执行引擎的 Join Buffer。
* **输出空间**：$O(K)$（$K$ 为满足条件的不同客户数，由查询结果集大小决定）。

### 3. 最优性判断
* **已达理论最优**。
* **评语**：使用 `NOT EXISTS`（或 `LEFT JOIN` + `IS NULL`）是该类“求差集/反向过滤”问题的标准最优解法，能够很好地利用数据库索引。

### 4. 工程与常数项体检
* **连接效率**：`NOT EXISTS` 在大多数主流 SQL 优化器中表现优异，通常会被优化为 Anti-Join，执行效率高。
* **计数统计**：`COUNT(customer_id)` 仅统计非 NULL 的 `customer_id`。在此场景下，等价于 `COUNT(*)`，但由于业务语义明确，写法合规。
* **边界处理**：完美处理了“访问过多次但从未交易”以及“单次访问无交易”的边界情况。

### 5. 30秒面试口述话术
> “这道题的核心思路是找出所有‘存在于 Visits 表中，但在 Transactions 表中找不到对应 visit_id’的记录，然后按 `customer_id` 聚合统计。我采用了 `NOT EXISTS` 子查询来实现高效的 Anti-Join。时间复杂度是 $O(N + M)$，空间复杂度主要由最终结果集决定。该解法逻辑清晰，能有效利用索引，已达到该问题的时间空间理论最优。”
