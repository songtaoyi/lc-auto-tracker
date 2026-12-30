<!-- ai-review-meta: source-sha256:1a31ae19f4a7d18c -->
你好！我是你的算法面试官。针对你提交的 SQL 版本解法（使用 `NOT EXISTS` 处理 15. Customer Who Visited but Did Not Make Any Transactions），我的精炼分析如下：

### 1. 时间复杂度
* **Big-O**: $O(V + T \log T)$ 或 $O(V + T)$（取决于底层连接实现）
* **一句话推导**: 遍历 `Visits` 表（大小 $V$），对每个访问利用索引或反向查找在 `Transactions` 表（大小 $T$）中做存在性校验，最后对结果集进行分组聚合。

### 2. 空间复杂度
* **Big-O**: $O(U)$ （其中 $U$ 为满足条件的不重复 `customer_id` 数量）
* **空间类型区分**: 额外辅助空间主要消耗在哈希聚合（`GROUP BY`）的内存缓冲区中，无递归栈或深拷贝开销。

### 3. 最优性判断
* **是否最优**: **是**。
* **原因**: 在关系型数据库中，找出“存在于 A 表但不存在于 B 表”的经典最优范式就是 `LEFT JOIN ... WHERE ... IS NULL` 或 `NOT EXISTS`。配合适当的索引（`Transactions(visit_id)`），该查询已达到关系代数层面的理论最优。

### 4. 工程与常数项体检
* **连接与子查询选择**: `NOT EXISTS` 在语义上比 `NOT IN` 更安全（能正确处理 `NULL` 值问题），且通常优化器会将其转化为高效的 `Anti Join`。
* **SELECT 1**: 子查询中使用 `SELECT 1` 是标准规范，避免了无谓的列检索，常数项极佳。
* **索引依赖**: 高效运行强依赖于 `Transactions.visit_id` 字段上存在索引，否则会退化为 $O(V \times T)$ 的全表扫描。

---

### 5. 30秒面试口述话术
> “面试官您好，这道题我采用了 `NOT EXISTS` 的反向关联方案。核心思路是通过子查询检查 `Visits` 中的 `visit_id` 是否在 `Transactions` 表中出现过，过滤掉有交易的记录，最后按 `customer_id` 分组统计。
> 
> 时间复杂度主要由扫描访问表和反向存在性校验决定，空间复杂度为结果集聚类所需的 $O(U)$。这种写法语义清晰、能完美规避 `NULL` 值陷阱，配合 `visit_id` 索引已达到数据库查询的最优性能。”
