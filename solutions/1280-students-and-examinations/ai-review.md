<!-- ai-review-meta: source-sha256:1a36c917792bfdb7 -->
你好！我是你的算法面试官。针对你提交的 SQL 题解（LeetCode 1280. Students and Examinations），我们来进行一次专业的代码评审（Code Review）。

---

### 1. 时间复杂度
* **Big-O**：$O(S \times Sub + E \log E)$ （其中 $S$ 为学生数，$Sub$ 为科目数，$E$ 为考试记录数）
* **一句话推导**：`Examinations` 表的预聚合需要 $O(E \log E)$（或哈希聚合 $O(E)$），生成笛卡尔积基表耗时 $O(S \times Sub)$，最后的 Join 与排序在此基础上进行。

### 2. 空间复杂度
* **Big-O**：
  * **额外辅助空间**：$O(S \times Sub + U)$ （$U$ 为子查询中去重后的学生-科目考试记录数，用于存放中间临时表与哈希表）。
  * **输出空间**：$O(S \times Sub)$（取决于最终结果集大小）。

### 3. 最优性判断
* **已达理论最优**。
* **理由**：题目要求输出“每个学生参加每一门学科”的完整笛卡尔积视图，因此底座大小必然是 $S \times Sub$。该解法采用“先聚合再关联（Pre-aggregation）”的优化策略，避免了直接对原始明细表进行大笛卡尔积 `LEFT JOIN` 导致的行数爆炸和严重的 Fan-out（膨胀）问题，是关系型数据库处理此类统计问题的标准最优范式。

### 4. 工程与常数项体检
* **连接键匹配**：连接条件 `e.student_id = s.student_id AND e.subject_name = s.subject_name` 复合索引命中良好。
* **空值处理**：使用了 `COALESCE(e.attended_exams, 0)`，完美闭环了未参加考试科目的 `NULL` 转 `0` 边界。
* **代码可读性**：注释清晰解释了“先聚合再关联”的设计动机（防 Fan-out、降内存开销），具备极高的工程维护价值。

### 5. 30秒面试口述话术
> “这道题的核心难点在于**补全零值行（Missing Data）**。如果直接拿全量学生表 `CROSS JOIN` 科目表去 `LEFT JOIN` 原始考试明细表，由于明细表存在大量重复数据，会导致中间结果集发生 **Fan-out（笛卡尔放大）**，极大地拖慢 `GROUP BY` 的性能。
>
> 因此，我采用了**先聚合再关联（Pre-aggregate before Join）**的优化策略：先在子查询中对 `Examinations` 表按学生和科目进行 `COUNT(*)` 压扁，再与学生-科目基表进行 `LEFT JOIN`。这样既保证了逻辑上不漏掉任何一个‘0次考试’的死角，又将参与大表关联的数据量降低了几个数量级，时间与空间开销达到最优。”
