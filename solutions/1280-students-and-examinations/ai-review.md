<!-- ai-review-meta: source-sha256:448dea5ad2089b0b -->
你好！我是面试官。让我们一起来审阅这段针对 LeetCode 1280 题《学生们参加过的各门考试次数》的 SQL 解决方案。

以下是我的结构化评估报告：

---

### 1. 时间复杂度
* **Big-O**：$O(S \times Sub + E \log E)$ 或更优（取决于索引与具体数据库引擎实现）
* **一句话推导**：通过 `CROSS JOIN` 生成所有学生与科目的笛卡尔积（规模为 $|Students| \times |Subjects|$），再与考试表 `Examinations` 进行 `LEFT JOIN` 并 `GROUP BY`，主要开销在于笛卡尔积的生成及后续的排序/聚合。

### 2. 空间复杂度
* **Big-O**：
  * **额外辅助空间**：$O(S \times Sub)$ 用于存放笛卡尔积及 `GROUP BY` 的中间哈希/排序表。
  * **输出空间**：$O(S \times Sub)$，因为题目要求列出每个学生对每门学科的统计结果（包含没有参加的考试，即补零行）。

### 3. 最优性判断
* **是否已达理论最优**：**是**。
* **解析**：本题的核心难点在于处理“补零”逻辑——即学生未参加过的考试也需要展示出场次为 `0`。因此，必须通过 `CROSS JOIN`（或等价的 `LEFT JOIN` 配合辅助数字表）构造出“全量笛卡尔积”作为基底。在关系型数据库中，这是解决此类网格统计问题标准的、理论最优的 SQL 范式。

### 4. 工程与常数项体检
* **连接条件防漏**：`LEFT JOIN` 的 `ON` 条件同时限定了 `student_id` 和 `subject_name`，书写规范，避免了笛卡尔积放大后的错误匹配。
* **索引建议（常数项优化）**：
  * `Examinations` 表建议在 `(student_id, subject_name)` 上建立联合索引，以加速 `LEFT JOIN` 的匹配效率。
* **极端边界**：
  * 若 `Students` 或 `Subjects` 表为空，`CROSS JOIN` 会正确返回空集，符合预期。
  * 使用 `COUNT(e.subject_name)` 而非 `COUNT(*)` 是正确的，能够精准避开 `LEFT JOIN` 产生 `NULL` 行时的计数污染（`COUNT(*)` 会把 `NULL` 算作 1 行，而 `COUNT(列名)` 会自动忽略 `NULL`）。

---

### 5. 30秒面试口述话术

> “这道题的核心痛点在于‘补全零’。因为要求出每个学生参加每门学科的考试次数，包含没考过的科目，所以我们不能直接从 `Examinations` 表出发。
> 
> 我的解法是：首先通过 `CROSS JOIN` 将 `Students` 和 `Subjects` 做全连接，生成所有可能的‘学生-科目’组合作为底表；然后 `LEFT JOIN` 考试表 `Examinations`，并通过 `GROUP BY student_id` 和 `subject_name` 进行聚合；最后利用 `COUNT(e.subject_name)` 正确统计并过滤掉空值。
> 
> 时间复杂度主要由笛卡尔积的规模决定，为 $O(S \times Sub)$，这是该类全量统计问题的标准最优解法。”
