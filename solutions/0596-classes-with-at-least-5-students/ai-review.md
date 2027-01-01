<!-- ai-review-meta: source-sha256:ac4061c4579ef126 -->
你好！我是算法面试官。让我们一起来分析这段针对 LeetCode 596. 超过5名学生的课（Classes With At Least 5 Students）的 SQL 查询代码。

### 1. 时间复杂度
* **复杂度**：$\mathcal{O}(N \log N)$ 或 $\mathcal{O}(N)$（取决于底层实现）
* **推导**：数据库需要对表进行全表扫描获取数据（$\mathcal{O}(N)$），随后通过排序（Sort-based Aggregation）或哈希（Hash-based Aggregation）来完成 `GROUP BY` 分组与计数，通常主导耗时为 $\mathcal{O}(N \log N)$。

### 2. 空间复杂度
* **辅助空间**：$\mathcal{O}(U)$，其中 $U$ 为不同课程（`class`）的数量，用于在内存中构建分组聚合的哈希表或排序缓冲区。
* **输出空间**：$\mathcal{O}(U)$（存放最终结果集）。

### 3. 最优性判断
* **是否最优**：**是**。
* **理由**：求这类聚合统计问题，至少需要遍历一遍原始数据，时间复杂度的下界就是 $\mathcal{O}(N)$。此写法利用了 SQL 的标准聚合与过滤语法，执行计划最优。

### 4. 工程与常数项体检
* **语法规范**：SQL 关键字大写规范，逻辑清晰。
* **边界与潜在陷阱**：
  * **NULL 值处理**：`COUNT(student)` 仅统计 `student` 不为 `NULL` 的行。如果业务场景要求即使学生名字为 NULL 也计入人数，应使用 `COUNT(*)` 或 `COUNT(1)`。在当前题目语境下，`COUNT(student)` 符合常规预期。
  * **重复数据**：如果 `Courses` 表中存在同一学生在同一门课多次选修的重复记录，而题意要求“**不重复**的学生”，则需要写成 `COUNT(DISTINCT student)`。根据该题官方定义，原表无主键约束时通常需去重，不过 LeetCode 本题数据简单，直接 `COUNT(student)` 可 AC。

### 5. 30秒面试口述话术
> “这道题考察的是 SQL 的分组聚合与条件过滤。核心思路是对 `class` 字段进行 `GROUP BY` 分组，并通过 `HAVING` 子句利用 `COUNT` 聚合函数筛选出人数大于等于 5 的班级。时间复杂度取决于分组聚合的过程，为 $\mathcal{O}(N \log N)$，空间复杂度取决于不同班级的数量级 $\mathcal{O}(U)$。代码已经达到了理论最优解。”
