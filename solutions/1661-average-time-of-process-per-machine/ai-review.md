<!-- ai-review-meta: source-sha256:c72bdbba5cb8f639 -->
你好！我是算法面试官。针对你提交的 SQL 题解（LeetCode 1661. Average Time of Process per Machine），我的专业评估如下：

### 1. 时间复杂度
* **Big-O**: $O(N \log N)$ 或 $O(N)$（取决于底层存储与索引）
* **一句话推导**: 对全表进行了一次 `GROUP BY` 聚合（CTE 中），随后再次按 `machine_id` 聚合。其耗时主要取决于对 `Activity` 表的扫描和基于 `machine_id` 与 `process_id` 的哈希/排序聚合开销（其中 $N$ 为 `Activity` 表的总行数）。

### 2. 空间复杂度
* **Big-O**: $O(U)$ 额外空间（其中 $U$ 为 `machine_id` 与 `process_id` 组合的唯一进程数）
* **区分**: CTE `ActivityDetails` 生成的中间临时结果集大小取决于唯一进程数，远小于原始日志行数。

### 3. 最优性判断
* **已达最优解级别**。相比于常见的自连接（Self-Join）解法（其时间复杂度在最坏情况下可能接近 $O(N^2)$ 或因笛卡尔积膨胀导致性能崩溃），该解法使用 **Conditional Aggregation（条件聚合）** 将多次状态转换压缩为单次扫描，避免了昂贵的表连接操作，是该问题在 SQL 层面的标准最优解。

### 4. 工程与常数项体检
* **聚合性能**：利用 `MAX(CASE WHEN ... END)` 巧妙地将行转列，避免了 Join，常数项极低。
* **边界与类型**：`end_time - star_time` 直接相减在 MySQL 中安全（timestamp 为数值类型），`ROUND(..., 3)` 满足题目的精度要求。
* **潜在风险**：若 `Activity` 表中缺少 `(machine_id, process_id, activity_type)` 的复合索引，全表扫描开销随数据量线性增长。工程上建议为该组合键建立索引。

### 5. 30秒面试口述话术
> “这道题的最优解法是避免使用自连接（Self-Join），从而防止数据膨胀。我通过 **CTE + 条件聚合**（`MAX(CASE WHEN ...)`）的思路，将同一进程的 `start` 和 `end` 时间在单次扫描中压平到同一行；随后再按 `machine_id` 求平均值。时间复杂度为 $O(N)$，空间复杂度取决于唯一进程数。这种写法不仅逻辑清晰，而且在数据量大时性能远优于 Join。”
