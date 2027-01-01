<!-- ai-review-meta: source-sha256:95d808a239bde9df -->
你好！我是算法面试官。针对你提供的这道 SQL 题（LeetCode 23. Number of Unique Subjects Taught by Each Teacher），以下是我的专业评审与分析：

---

### 1. 时间复杂度：$O(N \log N)$ 或 $O(N)$
* **推导**：依赖底层数据库引擎的执行计划。通常 `GROUP BY` 需要基于 `teacher_id` 和 `subject_id` 进行哈希聚合（Hash Aggregate）或排序聚合（Sort-Key Aggregation）。在最坏情况下，若数据量大且无有效索引，排序的时间复杂度为 $O(N \log N)$；若为哈希实现，则期望时间复杂度为 $O(N)$。

### 2. 空间复杂度：$O(U)$
* **推导**：
  * **额外辅助空间**：$O(U)$（其中 $U$ 为去重后的 `(teacher_id, subject_id)` 组合数或最终输出的 `teacher_id` 数量）。CTE（公共表达式）在部分数据库实现中可能会物化（Materialize）中间结果集，消耗临时存储空间。
  * **输出空间**：$O(T)$（$T$ 为最终不同教师的数量）。

### 3. 最优性判断
* **是否已达理论最优？** **否，当前代码存在冗余。**
* **分析与更优解**：
  * 当前代码使用了 CTE 并通过 `SELECT *` 配合 `GROUP BY teacher_id, subject_id` 先做了一次全表去重，再外层 `GROUP BY teacher_id` 计数，这导致了不必要的二次分组开销。
  * **更优解**：直接在聚合函数中使用 `DISTINCT` 关键字，单次扫描即可完成：
    ```sql
    SELECT 
        teacher_id, 
        COUNT(DISTINCT subject_id) AS cnt
    FROM Teacher
    GROUP BY teacher_id;
    ```
    这样不仅省去了 CTE 的语法开销，还能让查询优化器更好地选择索引和优化执行计划。

### 4. 工程与常数项体检
* **可读性与规范**：使用了 CTE，对于复杂的嵌套查询来说可读性好，但本题逻辑简单，反而显得臃肿。
* **反模式警告**：`SELECT *` 在工程实践中是强烈不推荐的防呆设计（Anti-pattern），它会阻止优化器使用某些覆盖索引（Covering Index），且当表结构发生变更时容易引发隐式 Bug。
* **边界处理**：SQL 本身对 `NULL` 值有标准处理规范（`GROUP BY` 会将 `NULL` 归为一组，`COUNT(DISTINCT)` 会自动忽略 `NULL`），当前代码符合 SQL 标准。

### 5. 30秒面试口述话术
> “这道题的目标是统计每位老师教授的独特科目数。原代码通过 CTE 配合两次 `GROUP BY` 实现了去重和计数，时间复杂度取决于聚合操作（$O(N \log N)$ 或 $O(N)$）。
> 但从工程和性能角度来看，这种写法不是最优的，原因在于使用了 `SELECT *` 且存在冗余的分组。更优雅且常数项更小的做法是直接在主查询中使用 `COUNT(DISTINCT subject_id)` 并按 `teacher_id` 分组，这样只需一次全表扫描和单次聚合即可完成。”
