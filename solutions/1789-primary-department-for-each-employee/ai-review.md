<!-- ai-review-meta: source-sha256:8ae7686bcc0bdbe2 -->
你好！我是算法面试官。针对你提交的 SQL 解决方案（利用 `UNION` 合并“明确标记为主部门的记录”与“只有一个部门的员工记录”），我们来进行专业的代码评审：

### 1. 时间复杂度
* **复杂度**：$\mathcal{O}(N \log N)$（取决于底层 SQL 引擎的排序/去重实现）
* **推导**：查询包含两次对 `Employee` 表的扫描与过滤，中间通过 `UNION` 操作进行集合合并与去重，同时 `GROUP BY ... HAVING COUNT()` 需要进行分组聚合。整体开销由排序或哈希聚合主导。

### 2. 空间复杂度
* **复杂度**：$\mathcal{O}(N)$（额外辅助空间与输出空间）
* **推导**：在执行 `UNION` 去重和 `GROUP BY` 聚合时，数据库引擎需要额外的内存或磁盘临时表来存储中间结果集及最终输出。

### 3. 最优性判断
* **是否已达理论最优**：**否**。
* **更优解思路**：当前解法使用了 `UNION` 和 `GROUP BY`，触发了两次表扫描和去重开销。更优的做法是利用 **窗口函数（Window Function）** 或 **条件聚合/左连接**，做到单次扫描（Single Pass）。
  * *推荐的 Window Function 解法*：
    ```sql
    SELECT employee_id, department_id
    FROM (
        SELECT *, 
               COUNT(employee_id) OVER(PARTITION BY employee_id) as dept_count
        FROM Employee
    ) t
    WHERE primary_flag = 'Y' OR dept_count = 1;
    ```
    这样可以将时间复杂度稳定在 $\mathcal{O}(N)$ 级别，且逻辑更为直观。

### 4. 工程与常数项体检
* **可读性与维护性**：逻辑分为了两部分（显式 Primary 和单部门隐式 Primary），业务意图表达清晰，但略显冗余。
* **潜在风险**：当数据量极、大时，`UNION` 会隐式执行去重排序，带来不必要的 CPU 消耗（虽然题目场景下 `employee_id` 和 `department_id` 组合通常唯一，但仍有常数项浪费）。
* **边界条件**：正确处理了“多部门但未显式指定 `primary_flag = 'Y'`”的脏数据或边界情况（会被自动过滤）。

### 5. 30秒面试口述话术
> “这道题我的核心思路是分治与合流：第一部分直接筛选出 `primary_flag = 'Y'` 的显式主部门记录；第二部分通过 `GROUP BY` 找出只有一个部门的员工（他们隐式拥有主部门）。最后用 `UNION` 将两部分结果合并。虽然逻辑清晰，但在工程上它需要两次扫描和去重，常数项较高。如果追求极致性能，使用 `COUNT() OVER (PARTITION BY employee_id)` 窗口函数做单次扫描会是更优的选择。”
