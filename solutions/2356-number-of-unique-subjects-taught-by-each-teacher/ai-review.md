<!-- ai-review-meta: source-sha256:8fb85176b766b1d6 -->
你好！我是你的算法面试官。针对你提交的 SQL 查询代码（使用 `COUNT(DISTINCT subject_id)` 统计每个教师教授的不同科目数量），我们从以下五个维度进行专业评审：

### 1. 时间复杂度
* **复杂度**：$\mathcal{O}(N \log N)$ 或 $\mathcal{O}(N)$（取决于底层存储与索引）
* **推导**：数据库需要对整张表按照 `teacher_id` 进行分组（`GROUP BY`），并在分组内对 `subject_id` 进行去重统计。如果使用排序聚合（Sort-Based Aggregation），主导耗时为 $\mathcal{O}(N \log N)$；如果使用哈希聚合（Hash Aggregation），平均时间复杂度可达 $\mathcal{O}(N)$。

### 2. 空间复杂度
* **额外辅助空间**：$\mathcal{O}(K)$，其中 $K$ 为不同的 `teacher_id` 数量（即输出行数）。
* **输出空间**：$\mathcal{O}(K)$（存储最终结果集）。
* **推导**：在执行 `GROUP BY` 和 `DISTINCT` 时，数据库引擎需要在内存（或溢出到磁盘的临时表）中维护哈希表或排序缓冲区，其空间消耗正比于分组数量 $K$。

### 3. 最优性判断
* **是否最优**：**是**。
* **原因**：统计“每个分组中的唯一元素个数”是典型的聚合场景。关系型数据库处理此类查询的标准且最优范式就是 `GROUP BY` 配合聚合函数 `COUNT(DISTINCT ...)`。

### 4. 工程与常数项体检
* **索引优化建议**：为了显著降低常数项开销，建议在表 `Teacher` 上建立复合索引 `(teacher_id, subject_id)`。这样数据库可以直接利用索引的有序性或联合扫描完成分组与去重，避免昂贵的全表排序或内存哈希构建。
* **边界与类型安全**：
  * `teacher_id` 和 `subject_id` 即使存在 `NULL` 值，SQL 标准的 `COUNT(DISTINCT)` 也会自动将其过滤，符合语义预期。
  * 当数据量极大时，`COUNT(DISTINCT)` 可能会消耗较多内存，但对于常规业务场景，该写法完全符合工程规范。

### 5. 30秒面试口述话术
> “这道题考察的是基础的分组聚合与去重统计。解法非常直接：以 `teacher_id` 进行 `GROUP BY`，并利用 `COUNT(DISTINCT subject_id)` 计算不重复的科目数。时间复杂度主要取决于分组和去重的开销，通常为 $\mathcal{O}(N \log N)$，空间复杂度为 $\mathcal{O}(K)$ 对应输出和分组开销。在工程上，如果数据量很大，可以通过在 `(teacher_id, subject_id` 上建立复合索引来进一步优化常数项性能。”
